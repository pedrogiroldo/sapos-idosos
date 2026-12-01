// Tema do Launcher Sênior (docs/design/launcher-senior-tokens.json) na escala do modo responsável.
// Só tema claro. A Task 12 do plano acrescenta a fonte Atkinson Hyperlegible.
import type { TextStyle } from 'react-native';

export const cores = {
  surface: '#F7F4EE',
  surfaceRaised: '#FFFFFF',
  surfaceMuted: '#E3DED3',
  border: '#D9D3C7',
  ink: '#1A1A1A',
  inkMuted: '#4A463F',
  inkInverse: '#FFFFFF',
  fnLigar: '#1E7A46',
  fnMensagens: '#1F4FB8',
  fnVideo: '#0F6E74',
  fnFotos: '#6B3FA0',
  fnCamera: '#2B2B2B',
  sos: '#C1121F',
  sosSurface: '#FBEAEA',
  sosInk: '#8E0D17',
  sosRing: '#F2B8BC',
  callSurface: '#141414',
  callInkMuted: '#D6D6D6',
  // Ainda fora do design system (levar à #3): golpe e pendências, e o selo de protegido.
  atencao: '#8A5A00',
  atencaoFundo: '#FDF0D5',
  protegido: '#17603A',
  protegidoFundo: '#E3F1E8',
  ajudaFundo: '#E1E8F7',
} as const;

// Escala do responsável (texto 15–28 px).
export const texto = {
  legenda: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  corpo: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
  corpoForte: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  secao: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  destaque: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  titulo: { fontSize: 28, lineHeight: 32, fontWeight: '700' },
} satisfies Record<string, TextStyle>;

// Escala completa do Launcher Sênior, para as telas que o idoso vê (ex. o código de pareamento).
export const textoIdoso = {
  numero: { fontSize: 72, lineHeight: 76, fontWeight: '700' },
  titulo: { fontSize: 34, lineHeight: 39, fontWeight: '700' },
  acao: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  corpo: { fontSize: 24, lineHeight: 31, fontWeight: '400' },
  legenda: { fontSize: 18, lineHeight: 25, fontWeight: '400' },
} satisfies Record<string, TextStyle>;

export const alvo = { minimo: 48, secundario: 52, principal: 56, idoso: 72 } as const;
export const canto = { md: 16, lg: 22, total: 999 } as const;
export const espaco = { 1: 4, 2: 8, 3: 14, 4: 20, 5: 24 } as const;
