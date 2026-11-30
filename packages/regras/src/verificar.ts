import { extrairSinais } from './sinais';
import type { ResultadoVerificacao, Sinal, SinalId, TipoGolpe } from './tipos';

export type ResultadoRegras =
  | { veredito: 'golpe'; tipo: TipoGolpe; frase: string; motivos: string[]; sinais: Sinal[] }
  | { veredito: 'duvida'; sinais: Sinal[] };

export const FRASE_SEM_CERTEZA = 'Não deu para ter certeza. Pergunte para a família antes de fazer qualquer coisa.';

const FRASES: Record<TipoGolpe, string> = {
  falso_parente: 'Não faça o Pix. Ligue para o seu filho no número de sempre e pergunte se foi ele.',
  falso_banco: 'Não clique no link. Se ficou preocupado, ligue para o banco pelo número que está atrás do seu cartão.',
  falso_inss: 'Não clique no link. O INSS não pede isso por mensagem. Peça para alguém da família olhar com você.',
  codigo_verificacao: 'Não mande o código para ninguém. Quem pede o código quer entrar na sua conta.',
  pix_urgente: 'Não faça o Pix e não clique no link. Peça para alguém da família olhar com você.',
  link_falso: 'Não clique no link e apague a mensagem.',
  outro: 'Não responda e peça para alguém da família olhar com você.',
};

type Combinacao = { tipo: TipoGolpe; motivo: string; exige: (SinalId | SinalId[])[] };

// Vence a primeira que bater. Um item em lista vale se qualquer um dos sinais estiver presente.
const COMBINACOES: Combinacao[] = [
  { tipo: 'link_falso', motivo: 'Link de golpe conhecido', exige: ['dominio_golpe'] },
  { tipo: 'falso_parente', motivo: 'Número novo pedindo dinheiro', exige: ['troca_numero', 'pedido_dinheiro'] },
  { tipo: 'codigo_verificacao', motivo: 'Pede um código que chegou para você', exige: ['codigo', 'pedido_envio'] },
  { tipo: 'pix_urgente', motivo: 'Link escondido pedindo Pix', exige: ['encurtador', 'pedido_dinheiro'] },
  { tipo: 'falso_inss', motivo: 'Diz ser do INSS e manda link', exige: ['autoridade_inss', ['link', 'dominio_parecido']] },
  { tipo: 'falso_banco', motivo: 'Diz ser do banco e manda link', exige: ['autoridade_banco', ['link', 'dominio_parecido']] },
  // Coletânea 29/11 (Febraban, MJ, Serasa): golpes comuns que antes só a IA pegava.
  {
    tipo: 'outro',
    motivo: 'Cobra taxa para liberar encomenda',
    exige: ['entrega_taxa', ['link', 'pedido_dinheiro', 'dominio_parecido', 'encurtador']],
  },
  {
    tipo: 'outro',
    motivo: 'Promete dinheiro fácil',
    exige: ['emprego_falso', ['link', 'pedido_dinheiro', 'pedido_envio', 'encurtador']],
  },
  { tipo: 'outro', motivo: 'Pede foto íntima', exige: ['pedido_intimo'] },
  { tipo: 'pix_urgente', motivo: 'Ameaça e pede dinheiro', exige: ['ameaca', 'pedido_dinheiro'] },
  { tipo: 'link_falso', motivo: 'Promete prêmio e manda link', exige: ['premio', ['link', 'dominio_parecido', 'encurtador']] },
  { tipo: 'falso_banco', motivo: 'Diz ser do banco e pede código', exige: ['autoridade_banco', 'codigo'] },
];

const MAX_MOTIVOS = 3;

// Nunca devolve "seguro": ou é golpe com certeza, ou fica em dúvida.
export function verificarDeterministico(texto: string): ResultadoRegras {
  const sinais = extrairSinais(texto);
  const presentes = new Set(sinais.map((s) => s.id));
  const tem = (item: SinalId | SinalId[]) =>
    Array.isArray(item) ? item.some((id) => presentes.has(id)) : presentes.has(item);

  const combinacao = COMBINACOES.find((c) => c.exige.every(tem));
  if (!combinacao) return { veredito: 'duvida', sinais };

  const usados = new Set(combinacao.exige.flat());
  const demais = sinais.filter((s) => !usados.has(s.id) && s.id !== 'instrucao_ia').map((s) => s.motivo);
  return {
    veredito: 'golpe',
    tipo: combinacao.tipo,
    frase: FRASES[combinacao.tipo],
    motivos: [combinacao.motivo, ...demais].slice(0, MAX_MOTIVOS),
    sinais,
  };
}

export function comoResultado(r: Extract<ResultadoRegras, { veredito: 'golpe' }>): ResultadoVerificacao {
  return { veredito: 'golpe', tipo: r.tipo, frase: r.frase, motivos: r.motivos, origem: 'regras' };
}
