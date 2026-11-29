import { renderHook } from '@testing-library/react-native';

import { useRecomecar } from '../src/recomecar';

// O roteador de pilha de verdade do expo-router (não exportado pelo pacote; caminho do build).
const { StackRouter } = jest.requireActual('../../../node_modules/expo-router/build/react-navigation/routers');

// Forma real do estado no aparelho: a raiz do expo-router só conhece __root; as telas do app
// ficam na pilha de dentro (aqui, o painel do responsável em cima da escolha de modo).
const mockRaiz = {
  type: 'stack',
  key: 'navigator:root',
  index: 0,
  stale: false,
  routeKeySeq: 1,
  routeNames: ['__root', '+not-found', '_sitemap'],
  routes: [
    {
      key: '__root-1',
      name: '__root',
      state: {
        type: 'stack',
        key: 'stack-app',
        index: 1,
        stale: false,
        routeKeySeq: 2,
        routeNames: ['index', 'modo', 'familia', 'parear', 'inicio', 'demo'],
        routes: [
          { key: 'modo-1', name: 'modo' },
          { key: 'familia-2', name: 'familia', state: { type: 'stack', key: 'stack-familia', index: 0, routes: [] } },
        ],
      },
    },
  ],
};
const PILHA = mockRaiz.routes[0].state;

const mockDispatch = jest.fn();
jest.mock('expo-router', () => ({
  useNavigationContainerRef: () => ({ dispatch: mockDispatch, getRootState: () => mockRaiz }),
}));

// Trocar de modo começa uma pilha nova: nada do modo anterior fica embaixo para o "Voltar" achar
// (ex.: a tela inicial do idoso aparecendo ao voltar do detalhe no modo responsável).
describe('useRecomecar', () => {
  beforeEach(() => mockDispatch.mockClear());

  it.each([
    ['familia', 'familia', undefined],
    ['modo', 'modo', undefined],
    ['parear-idoso', 'parear', { primeira: '1' }],
  ] as const)('%s vira a única tela da pilha do app, e essa pilha aceita o RESET', async (destino, nome, params) => {
    const { result } = await renderHook(() => useRecomecar());
    result.current(destino);
    const acao = mockDispatch.mock.calls[0][0];
    // Endereçado à pilha das telas: a raiz (só __root) e o RESET parcial eram ignorados no aparelho.
    expect(acao).toMatchObject({ type: 'RESET', target: 'stack-app' });
    const depois = StackRouter({}).getStateForAction(PILHA as never, acao as never, {
      routeParamList: {},
      routeGetIdList: {},
    } as never);
    expect(depois).not.toBe('UNHANDLED');
    const { state } = depois as { state: { key: string; routes: { name: string; params?: object }[] } };
    expect(state.routes).toHaveLength(1);
    expect(state.routes[0]).toMatchObject({ name: nome, ...(params ? { params } : {}) });
    expect(state.key).toBe('stack-app');
  });
});
