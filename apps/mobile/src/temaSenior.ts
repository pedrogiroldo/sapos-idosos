// Tema do Launcher Sênior, gerado à mão a partir do tokens.json do design system.
// Atenção: fnAlarmes, lanternaAcesa e desabilitado ainda não são tokens do design system.

const REGULAR = 'AtkinsonHyperlegible-Regular';
const BOLD = 'AtkinsonHyperlegible-Bold';

// Mapa nome -> arquivo, usado pelo useFonts.
export const FONTES: Record<string, number> = {
  [REGULAR]: require('../assets/fonts/AtkinsonHyperlegible-Regular.ttf'),
  [BOLD]: require('../assets/fonts/AtkinsonHyperlegible-Bold.ttf'),
};

export const senior = {
  cor: {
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
    fnAlarmes: '#6B5300',
    lanternaAcesa: '#FFD84D',
    sos: '#C1121F',
    desabilitado: '#8A857C',
  },
  texto: {
    clock: { fontFamily: BOLD, fontSize: 72, lineHeight: 72, fontWeight: '700' },
    display: { fontFamily: BOLD, fontSize: 44, lineHeight: 48.4, fontWeight: '700' },
    title: { fontFamily: BOLD, fontSize: 34, lineHeight: 39.1, fontWeight: '700' },
    action: { fontFamily: BOLD, fontSize: 30, lineHeight: 34.5, fontWeight: '700' },
    label: { fontFamily: BOLD, fontSize: 26, lineHeight: 31.2, fontWeight: '700' },
    body: { fontFamily: REGULAR, fontSize: 24, lineHeight: 31.2, fontWeight: '400' },
    caption: { fontFamily: REGULAR, fontSize: 18, lineHeight: 25.2, fontWeight: '400' },
  },
  espaco: { 2: 8, 3: 14, 4: 20, 5: 24 },
  raio: { md: 16, lg: 22, full: 999 },
  tamanho: { alvoMin: 72, alvoPrincipal: 96, bloco: 124, avatar: 76 },
} as const;
