import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import WifiResultado from '../app/wifi-resultado';
import * as nativo from '../modules/protecao-android';

let aoMudarRede: (e: { isConnected: boolean | null; type: string }) => void = () => undefined;
const mockCancelar = jest.fn();
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn((f) => {
    aoMudarRede = f;
    return mockCancelar;
  }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../modules/protecao-android', () => ({ salvarRede: jest.fn(), redeAtual: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const botao = (nome: string) => screen.getByRole('button', { name: nome });

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mock(useLocalSearchParams).mockReturnValue({ nome: 'Casa da Ana', senha: 'casadaana2024' });
  mock(nativo.salvarRede).mockResolvedValue('salva');
  mock(nativo.redeAtual).mockReturnValue(null);
});
afterEach(() => jest.useRealTimers());

describe('4d · resultado', () => {
  it('conectando e depois pronto', async () => {
    await render(<WifiResultado />);
    expect(screen.getByText('Conectando…')).toBeTruthy();
    expect(nativo.salvarRede).toHaveBeenCalledWith('Casa da Ana', 'casadaana2024');
    mock(nativo.redeAtual).mockReturnValue('Casa da Ana');
    await act(async () => aoMudarRede({ isConnected: true, type: 'wifi' }));
    expect(screen.getByText('Pronto!')).toBeTruthy();
    expect(screen.getByText('O celular está na internet Casa da Ana. Da próxima vez ele entra sozinho.')).toBeTruthy();
    await fireEvent.press(botao('Voltar para o início'));
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it('salva mas sem trocar dá não deu certo', async () => {
    await render(<WifiResultado />);
    await act(async () => aoMudarRede({ isConnected: true, type: 'cellular' }));
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    expect(screen.getByText('Não deu certo')).toBeTruthy();
  });

  it('wifi em outra rede não conta', async () => {
    mock(nativo.redeAtual).mockReturnValue('Vizinho 12');
    await render(<WifiResultado />);
    await act(async () => aoMudarRede({ isConnected: true, type: 'wifi' }));
    expect(screen.queryByText('Pronto!')).toBeNull();
  });

  it('Android que esconde o nome da rede: Wi-Fi ligado logo depois de salvar conta como pronto', async () => {
    await render(<WifiResultado />);
    mock(nativo.redeAtual).mockReturnValue(null);
    await act(async () => aoMudarRede({ isConnected: true, type: 'wifi' }));
    expect(screen.getByText('Pronto!')).toBeTruthy();
  });

  it('falhou mostra as duas saídas', async () => {
    mock(nativo.salvarRede).mockResolvedValue('falhou');
    await render(<WifiResultado />);
    expect(await screen.findByText('Não deu certo')).toBeTruthy();
    expect(
      screen.getByText('A senha pode estar errada. Confira letra por letra, inclusive as maiúsculas.'),
    ).toBeTruthy();
    await fireEvent.press(botao('Digitar a senha de novo'));
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/wifi-senha', params: { nome: 'Casa da Ana' } });
    await fireEvent.press(botao('Escolher outra internet'));
    expect(router.dismissTo).toHaveBeenCalledWith('/wifi');
  });

  it('cancelada volta sem mensagem', async () => {
    mock(nativo.salvarRede).mockResolvedValue('cancelada');
    await render(<WifiResultado />);
    await act(async () => undefined);
    expect(router.back).toHaveBeenCalled();
    expect(screen.queryByText('Não deu certo')).toBeNull();
  });

  it('rede aberta manda senha nula', async () => {
    mock(useLocalSearchParams).mockReturnValue({ nome: 'Praça Central', senha: '' });
    await render(<WifiResultado />);
    expect(nativo.salvarRede).toHaveBeenCalledWith('Praça Central', null);
  });

  it('ao sair, solta o ouvinte da rede', async () => {
    const tela = await render(<WifiResultado />);
    await act(async () => undefined);
    await tela.unmount();
    expect(mockCancelar).toHaveBeenCalled();
  });
});
