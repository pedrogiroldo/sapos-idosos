import type { Evento } from '@sapos/contratos';
import {
  comoResultado,
  extrairSinais,
  mascarar,
  verificarDeterministico,
  type ResultadoVerificacao,
} from '@sapos/regras';

import { verificar } from './verificador';

// O que o serviço de leitura do WhatsApp manda: as mensagens novas, as últimas recebidas
// visíveis (terminando na mais nova) e um hash da conversa (nunca o nome).
// `chaves`: identidade de cada mensagem do contexto (texto + horário da bolha); voltam no bloqueio
// para o leitor marcar essas mensagens como tratadas.
export type Pedido = { novas: string[]; contexto: string[]; chaves: string[]; conversa: string };

export type Acoes = {
  /** true quando pausou os apps; false sem código do responsável ou na carência depois de liberar. */
  bloquear(r: ResultadoVerificacao, chaves: string[], conversa: string): boolean;
  /** Põe o evento na fila que vai para a família na próxima sincronização. */
  registrar(evento: Evento): void;
  agora(): number;
  /** Espera `ms` (nos testes, sem timers de verdade). */
  esperar?(ms: number): Promise<void>;
  fetch?: typeof fetch;
};

// No máximo uma chamada à IA a cada 10 s. Quem chega antes espera a vez (antes era descartado e a
// mensagem nunca era analisada); a espera vai até 15 s, para caber nos 30 s da tarefa em segundo plano.
const INTERVALO_IA_MS = 10_000;
const ESPERA_MAXIMA_MS = 15_000;
let ultimaIa = Number.NEGATIVE_INFINITY;

export const reiniciarLimiteIa = (): void => {
  ultimaIa = Number.NEGATIVE_INFINITY;
};

const esperarDeVerdade = (ms: number) => new Promise<void>((pronto) => setTimeout(pronto, ms));

/** Reserva o próximo horário livre da IA; devolve quanto esperar, ou null se a fila passa do teto. */
function reservarIa(agora: number): number | null {
  const horario = Math.max(agora, ultimaIa + INTERVALO_IA_MS);
  if (horario - agora > ESPERA_MAXIMA_MS) return null;
  ultimaIa = horario;
  return horario - agora;
}

const temSinal = (texto: string) => extrairSinais(texto).length > 0;

// Golpe achado: pausa os apps (se der) e conta para a família só o tipo e a hora.
// O idoso não recebe notificação: a reação é o bloqueio (decisão do João, 30/11).
function agirNoGolpe(resultado: ResultadoVerificacao, p: Pedido, acoes: Acoes) {
  const bloqueou = acoes.bloquear(resultado, p.chaves, p.conversa);
  const agora = acoes.agora();
  acoes.registrar({
    id: `msg-${agora.toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    tipo: bloqueou ? 'mensagem_bloqueada' : 'mensagem_avisada',
    ocorridoEm: new Date(agora).toISOString(),
    dados: { tipoGolpe: resultado.tipo ?? 'outro' },
  });
}

// Nunca rejeita: roda em segundo plano, e qualquer falha termina em silêncio.
export async function analisarMensagens(p: Pedido, acoes: Acoes): Promise<void> {
  try {
    // Portão: se nenhuma mensagem nova tem sinal, nada sai do aparelho.
    if (!p.novas.map(mascarar).some(temSinal)) return;

    const contexto = p.contexto.map(mascarar);
    // Regras no aparelho sobre o contexto inteiro: pega o golpe dividido em várias mensagens.
    const regras = verificarDeterministico(contexto.join('\n'));
    if (regras.veredito === 'golpe') {
      agirNoGolpe(comoResultado(regras), p, acoes);
      return;
    }

    const espera = reservarIa(acoes.agora());
    if (espera === null) return;
    if (espera > 0) await (acoes.esperar ?? esperarDeVerdade)(espera);
    // Para a IA vão só as mensagens do contexto que têm sinal (já mascaradas).
    const resultado = await verificar(contexto.filter(temSinal).join('\n'), { fetch: acoes.fetch });
    // Golpe da IA também bloqueia: ela entende gírias e jeitos de falar fora do dicionário.
    if (resultado.veredito === 'golpe') agirNoGolpe(resultado, p, acoes);
  } catch {
    // segue em silêncio
  }
}
