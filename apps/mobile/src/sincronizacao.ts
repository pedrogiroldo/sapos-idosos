// O celular do idoso manda estado e eventos e recebe a configuração (abordagem A da spec).
import { esquemaEvento, type ConfigIdoso, type CorpoSincronizar, type Destravar, type Evento, type RespostaSincronizar } from '@sapos/contratos';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import {
  confirmarEventos,
  definirCodigoDestravar,
  definirRegra,
  eventosPendentes,
  gravarContatos,
  gravarExtras,
  regra,
  type Contato as ContatoDoCelular,
  versaoBase,
} from '../modules/protecao-android';
import { api } from './api/cliente';
import { gravarConfigLocal, lerConfigLocal } from './configLocal';
import { estadoPermissoes } from './estadoPermissoes';
import { lerModo, lerPareado } from './modo';

// Com o idoso olhando o celular, a mudança do responsável aparece em até 10 s.
// Em segundo plano o ritmo volta a 60 s (o Android já segura o app com a tela apagada).
const INTERVALO_NA_FRENTE_MS = 10_000;
const INTERVALO_MS = 60_000;

export type ResultadoSincronizacao = 'ok' | 'nao_pareado' | 'falhou';

/** Um evento que a API recusaria travaria a fila para sempre: descarta e segue com os válidos. */
function eventosValidos(): Evento[] {
  const validos: Evento[] = [];
  const invalidos: string[] = [];
  for (const e of eventosPendentes() as unknown[]) {
    const lido = esquemaEvento.safeParse(e);
    if (lido.success) validos.push(lido.data);
    else invalidos.push(String((e as { id?: unknown })?.id ?? ''));
  }
  if (invalidos.length) confirmarEventos(invalidos);
  return validos;
}

// A lista de contatos da família vira a lista que a tela do idoso lê (nativo). Os nomes dos campos
// são diferentes: telefone → numero, parentesco → relacao (sem parentesco, fica sem relação).
function paraContatosDoCelular(config: ConfigIdoso): ContatoDoCelular[] {
  return config.contatos.map((c) => ({
    id: c.id,
    nome: c.nome,
    numero: c.telefone,
    ...(c.parentesco ? { relacao: c.parentesco } : {}),
  }));
}

export async function aplicarConfig(config: ConfigIdoso): Promise<void> {
  definirRegra(config.regraLigacoes);
  gravarExtras(config.numerosExtras);
  // A família é a dona da lista: uma lista vazia limpa os contatos do celular.
  gravarContatos(paraContatosDoCelular(config));
  await gravarConfigLocal(config);
}

/** Guarda sal e hash do código de destravar. Sem eles (API antiga) mantém o que já está guardado; falha do nativo não derruba quem chama. */
export function guardarDestravar(d: Destravar | null | undefined): void {
  if (!d) return;
  try {
    definirCodigoDestravar(d.sal, d.hash);
  } catch {
    // o código guardado continua o anterior; a próxima sincronização tenta de novo
  }
}

async function sincronizarAgora(): Promise<ResultadoSincronizacao> {
  if ((await lerModo()) !== 'idoso' || !(await lerPareado())) return 'nao_pareado';
  try {
    const guardada = await lerConfigLocal();
    const corpo: CorpoSincronizar = {
      estado: await estadoPermissoes(),
      regraAtual: regra(),
      versaoBase: versaoBase(),
      versaoConfig: guardada?.versao ?? 0,
      eventos: eventosValidos(),
    };
    const resposta = await api<RespostaSincronizar>('/sincronizar', { metodo: 'POST', corpo });
    confirmarEventos(resposta.eventosRecebidos);
    // Primeiro o código: uma falha ao aplicar a configuração não pode deixar o celular sem ele.
    guardarDestravar(resposta.destravar);
    if (resposta.config) await aplicarConfig(resposta.config);
    return 'ok';
  } catch {
    return 'falhou';
  }
}

let emAndamento: Promise<ResultadoSincronizacao> | null = null;

/** Uma sincronização por vez: quem chama durante uma em andamento recebe o mesmo resultado. */
export function sincronizar(): Promise<ResultadoSincronizacao> {
  emAndamento ??= sincronizarAgora().finally(() => {
    emAndamento = null;
  });
  return emAndamento;
}

/** Sincroniza ao abrir, ao voltar para a frente e a cada 10 s (na frente) ou 60 s (em segundo plano). Nunca mostra nada ao idoso. */
export function useSincronizacaoIdoso(): void {
  useEffect(() => {
    let intervalo: ReturnType<typeof setInterval> | undefined;
    const ritmo = (estado: string | null | undefined) => {
      clearInterval(intervalo);
      intervalo = setInterval(sincronizar, estado === 'active' ? INTERVALO_NA_FRENTE_MS : INTERVALO_MS);
    };
    sincronizar();
    ritmo(AppState.currentState);
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') sincronizar();
      ritmo(s);
    });
    return () => {
      clearInterval(intervalo);
      assinatura.remove();
    };
  }, []);
}
