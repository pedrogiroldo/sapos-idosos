// Textos e estados do modo responsável. Funções puras: recebem `agora` para serem testáveis.
import type { Acompanhado, EstadoProtecao, Evento, TipoGolpe } from '@sapos/contratos';

import { descreverTipo } from '../textos';

const FUSO = 'America/Sao_Paulo';
const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
const SEM_SINAL_APOS = 2 * HORA;

export function tempoDesde(iso: string | null, agora: Date): string {
  if (!iso) return 'Ainda não deu sinal';
  const passou = Math.max(0, agora.getTime() - Date.parse(iso));
  if (passou < MINUTO) return 'Visto agora há pouco';
  if (passou < HORA) return `Visto há ${Math.floor(passou / MINUTO)} min`;
  if (passou < DIA) return `Visto há ${Math.floor(passou / HORA)} h`;
  const dias = Math.floor(passou / DIA);
  return `Visto há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

export type EstadoPainel = 'nunca_visto' | 'sem_sinal' | 'aviso_desligado' | 'protegida';

export function estadoPainel(a: Acompanhado, agora: Date): EstadoPainel {
  if (!a.vistoEm || !a.estado) return 'nunca_visto';
  if (agora.getTime() - Date.parse(a.vistoEm) > SEM_SINAL_APOS) return 'sem_sinal';
  // A leitura do WhatsApp também é aviso de golpe. `false` só: versões antigas não mandam o campo.
  if (!a.estado.triagem || !a.estado.avisar || a.estado.leitorWhatsapp === false) return 'aviso_desligado';
  return 'protegida';
}

export const rotuloEstado: Record<EstadoPainel, string> = {
  nunca_visto: 'Ainda não deu sinal',
  sem_sinal: 'Celular sem sinal',
  aviso_desligado: 'Aviso de golpe desligado',
  protegida: 'Protegido',
};

const TEXTO_PROTECAO: Record<keyof EstadoProtecao, string> = {
  telaInicial: 'Tela inicial simples',
  triagem: 'Aviso de golpe nas ligações',
  avisar: 'Aviso na tela quando o telefone toca',
  leitorWhatsapp: 'Aviso de golpe no WhatsApp',
  responsavel: 'Código para liberar o WhatsApp',
  encerrar: 'Desligar golpista com um toque',
};
// Mesma ordem dos passos no celular da pessoa (src/estadoPermissoes.ts).
const ORDEM_PROTECAO: (keyof EstadoProtecao)[] = [
  'telaInicial',
  'triagem',
  'avisar',
  'leitorWhatsapp',
  'responsavel',
  'encerrar',
];

export const DICA_PENDENCIA = 'No celular da pessoa, a faixa “Falta ativar a proteção” leva direto ao pedido.';

export function itensProtecao(estado: EstadoProtecao) {
  // Passo que o celular não mandou (versão sem a leitura de mensagens) não aparece.
  return ORDEM_PROTECAO.filter((chave) => estado[chave] !== undefined).map((chave) => ({
    chave,
    texto: TEXTO_PROTECAO[chave],
    ligado: estado[chave] === true,
  }));
}

export function pendencias(estado: EstadoProtecao): { chave: keyof EstadoProtecao; texto: string }[] {
  return itensProtecao(estado)
    .filter((i) => !i.ligado)
    .map(({ chave, texto }) => ({ chave, texto }));
}

export function golpesHojeTexto(n: number): string | null {
  if (n <= 0) return null;
  // Avisadas e barradas juntas: "barrado" seria falso com a regra "Avisar".
  return n === 1 ? '1 tentativa de golpe hoje' : `${n} tentativas de golpe hoje`;
}

export type Tom = 'atencao' | 'protegido' | 'neutro' | 'ajuda';
export type ItemEvento = {
  id: string;
  ocorridoEm: string;
  titulo: string;
  detalhe: string;
  hora: string;
  tom: Tom;
  icone: 'ligacao' | 'mensagem' | 'ajuda';
};

export const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: FUSO });

const tipo = (t: TipoGolpe | undefined) => descreverTipo(t ?? 'outro');

/** Um item por evento, mais novo primeiro como veio; a resposta ao alerta entra na ligação avisada. */
export function descreverEventos(eventos: Evento[]): ItemEvento[] {
  const respostas = new Map<string, 'nao_atender' | 'atender'>();
  for (const e of eventos) if (e.tipo === 'alerta_respondido') respostas.set(e.dados.eventoId, e.dados.resposta);

  const itens: ItemEvento[] = [];
  for (const e of eventos) {
    const base = { id: e.id, ocorridoEm: e.ocorridoEm, hora: hora(e.ocorridoEm) };
    switch (e.tipo) {
      case 'ligacao_avisada': {
        const r = respostas.get(e.id);
        const sufixo = r === 'nao_atender' ? ' · não atendeu' : r === 'atender' ? ' · atendeu mesmo assim' : '';
        itens.push({ ...base, titulo: 'Ligação de golpe avisada', detalhe: tipo(e.dados.tipoGolpe) + sufixo, tom: 'atencao', icone: 'ligacao' });
        break;
      }
      case 'ligacao_bloqueada':
        itens.push({ ...base, titulo: 'Ligação de golpe barrada', detalhe: `${tipo(e.dados.tipoGolpe)} · nem tocou`, tom: 'atencao', icone: 'ligacao' });
        break;
      case 'mensagem_bloqueada':
        itens.push({
          ...base,
          titulo: 'Mensagem de golpe pausou o WhatsApp',
          detalhe: `${tipo(e.dados.tipoGolpe)} · WhatsApp, Facebook e SMS pausados até liberar`,
          tom: 'atencao',
          icone: 'mensagem',
        });
        break;
      // O idoso não recebe notificação: este evento é o golpe que o celular NÃO pausou (logo depois
      // de liberar, na carência de 5 min, ou sem código de destravar). A família precisa saber.
      case 'mensagem_avisada':
        itens.push({
          ...base,
          titulo: 'Mensagem de golpe sem bloqueio',
          detalhe: `${tipo(e.dados.tipoGolpe)} · o celular não pausou os apps (logo depois de liberar ou sem código)`,
          tom: 'atencao',
          icone: 'mensagem',
        });
        break;
      case 'mensagem_conferida':
        if (e.dados.veredito === 'golpe') {
          itens.push({ ...base, titulo: 'Mensagem de golpe', detalhe: tipo(e.dados.tipoGolpe), tom: 'atencao', icone: 'mensagem' });
        } else if (e.dados.veredito === 'parece_seguro') {
          itens.push({ ...base, titulo: 'Mensagem conferida', detalhe: 'Parece seguro', tom: 'protegido', icone: 'mensagem' });
        } else {
          itens.push({ ...base, titulo: 'Mensagem conferida', detalhe: 'Não deu para ter certeza', tom: 'neutro', icone: 'mensagem' });
        }
        break;
      case 'pedido_ajuda':
        itens.push({ ...base, titulo: 'Pediu ajuda', detalhe: 'Ligou para um contato de ajuda', tom: 'ajuda', icone: 'ajuda' });
        break;
      case 'alerta_respondido':
        break;
    }
  }
  return itens;
}

const chaveDia = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export function dataPorExtenso(d: Date): string {
  const texto = d
    .toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: FUSO })
    .replace('-feira', '');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function agruparPorDia<T extends { ocorridoEm: string }>(itens: T[], agora: Date): { dia: string; itens: T[] }[] {
  const hoje = chaveDia(agora);
  const ontem = chaveDia(new Date(agora.getTime() - DIA));
  const grupos: { chave: string; dia: string; itens: T[] }[] = [];
  for (const item of itens) {
    const d = new Date(item.ocorridoEm);
    const chave = chaveDia(d);
    let grupo = grupos.find((g) => g.chave === chave);
    if (!grupo) {
      const dia = chave === hoje ? 'Hoje' : chave === ontem ? 'Ontem' : dataPorExtenso(d);
      grupo = { chave, dia, itens: [] };
      grupos.push(grupo);
    }
    grupo.itens.push(item);
  }
  return grupos.map(({ dia, itens: lista }) => ({ dia, itens: lista }));
}
