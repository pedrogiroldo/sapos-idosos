import { renderHook } from '@testing-library/react-native';

import { useRecomecar } from '../src/recomecar';

const mockReset = jest.fn();
jest.mock('expo-router', () => ({ useNavigationContainerRef: () => ({ reset: mockReset }) }));

// Trocar de modo começa uma pilha nova: nada do modo anterior fica embaixo para o "Voltar" achar
// (ex.: a tela inicial do idoso aparecendo ao voltar do detalhe no modo responsável).
describe('useRecomecar', () => {
  it.each([
    ['familia', { name: 'familia' }],
    ['modo', { name: 'modo' }],
    ['parear-idoso', { name: 'parear', params: { primeira: '1' } }],
  ] as const)('%s vira a única tela da pilha', async (destino, rota) => {
    const { result } = await renderHook(() => useRecomecar());
    result.current(destino);
    expect(mockReset).toHaveBeenCalledWith({ index: 0, routes: [rota] });
  });
});
