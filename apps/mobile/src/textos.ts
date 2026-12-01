import type { TipoGolpe } from '../modules/protecao-android';

const DESCRICOES: Record<TipoGolpe, string> = {
  falso_banco: 'Finge ser do banco',
  falso_parente: 'Finge ser alguém da família',
  falso_inss: 'Finge ser do INSS',
  pix_urgente: 'Pede Pix com pressa',
  codigo_verificacao: 'Pede um código que chegou para você',
  link_falso: 'Manda um link falso',
  outro: 'Esse número já foi denunciado',
};

export const ehTipoGolpe = (valor: unknown): valor is TipoGolpe =>
  typeof valor === 'string' && Object.hasOwn(DESCRICOES, valor);

export const descreverTipo = (tipo: TipoGolpe): string => DESCRICOES[tipo];

// Só formata número brasileiro: +55 DDD 9XXXX-XXXX (celular) ou DDD XXXX-XXXX (fixo).
export function formatarTelefone(e164: string): string {
  const celular = /^\+55(\d{2})(\d{5})(\d{4})$/.exec(e164);
  if (celular) return `(${celular[1]}) ${celular[2]}-${celular[3]}`;
  const fixo = /^\+55(\d{2})(\d{4})(\d{4})$/.exec(e164);
  if (fixo) return `(${fixo[1]}) ${fixo[2]}-${fixo[3]}`;
  return e164;
}

// Mesma regra de Numero.kt (módulo nativo): devolve E.164 (+55...) ou null.
export function normalizarNumero(bruto: string): string | null {
  let d = bruto.replace(/\D/g, '');
  if (d.startsWith('0')) {
    if (d.length === 13 || d.length === 14) d = d.slice(3); // 0 + operadora de 2 dígitos
    else if (d.length === 11 || d.length === 12) d = d.slice(1);
    else return null;
  }
  if (d.length >= 10 && d.length <= 11) return `+55${d}`;
  if (d.length >= 12 && d.length <= 13 && d.startsWith('55')) return `+${d}`;
  return null;
}

// 100, 180, 188 e 190–199: nunca ligam direto, sempre passam pelo discador.
export const ehEmergencia = (digitos: string): boolean => /^(100|180|188|19\d)$/.test(digitos);

// Formata o número brasileiro enquanto a pessoa digita; códigos com * ou # ficam como vieram.
export function formatarDigitando(digitos: string): string {
  if (/[*#]/.test(digitos)) return digitos;
  const celular = /^(\d{2})(\d{5})(\d{4})$/.exec(digitos);
  if (celular) return `(${celular[1]}) ${celular[2]}-${celular[3]}`;
  const fixo = /^(\d{2})(\d{4})(\d{4})$/.exec(digitos);
  if (fixo) return `(${fixo[1]}) ${fixo[2]}-${fixo[3]}`;
  return digitos;
}

export const podeLigar = (digitos: string): boolean => digitos.length >= 3;
// Número que aparece na tela de chamada: sem número, a pessoa lê "Número oculto".
export const formatarNumero = (numero: string | null): string =>
  numero === null ? 'Número oculto' : formatarTelefone(numero);

const ATENDIDAS = {
  golpe_barrado: 'A assistente não deixou passar',
  ligacao_aprovada: 'A assistente passou para você',
  desistiu: 'Desligou antes de dizer quem era',
} as const;

export const descreverAtendida = (tipo: keyof typeof ATENDIDAS): string => ATENDIDAS[tipo];
