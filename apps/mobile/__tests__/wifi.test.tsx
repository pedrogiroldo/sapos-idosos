import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import Wifi from '../app/wifi';
import WifiConfirmar from '../app/wifi-confirmar';
import WifiSenha from '../app/wifi-senha';
import * as nativo from '../modules/protecao-android';
import { pedirPermissaoWifi } from '../src/permissaoWifi';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock('../modules/protecao-android', () => ({
  procurarRedes: jest.fn(),
  explicouSalvarRede: jest.fn(),
  marcarExplicouSalvarRede: jest.fn(),
}));
jest.mock('../src/permissaoWifi', () => ({ pedirPermissaoWifi: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const botao = (nome: string) => screen.getByRole('button', { name: nome });
const redes = [
  { nome: 'Vizinho 12', nivel: 2, comSenha: true, atual: false },
  { nome: 'Casa da Ana', nivel: 3, comSenha: true, atual: true },
  { nome: 'Praça Central', nivel: 1, comSenha: false, atual: false },
];

beforeEach(() => {
  jest.clearAllMocks();
  mock(useLocalSearchParams).mockReturnValue({});
  mock(pedirPermissaoWifi).mockResolvedValue(true);
  mock(nativo.procurarRedes).mockResolvedValue(redes);
  mock(nativo.explicouSalvarRede).mockReturnValue(false);
});

describe('4a · escolha a internet', () => {
  it('procura e mostra as redes, com a atual primeiro', async () => {
    let liberar: (r: unknown) => void = () => undefined;
    mock(nativo.procurarRedes).mockReturnValue(new Promise((r) => (liberar = r)));
    await render(<Wifi />);
    expect(screen.getByText('Procurando internet por perto…')).toBeTruthy();
    await act(async () => liberar(redes));
    expect(screen.getByText('Escolha a internet')).toBeTruthy();
    expect(screen.getByText('Sinal forte · Ligado nesta')).toBeTruthy();
    expect(screen.getByText('Sinal médio · Com senha')).toBeTruthy();
    expect(screen.getByText('Sinal fraco · Sem senha')).toBeTruthy();
    const nomes = screen.getAllByTestId('nome-rede').map((n) => n.props.children);
    expect(nomes).toEqual(['Casa da Ana', 'Vizinho 12', 'Praça Central']);
  });

  it('nenhuma rede', async () => {
    mock(nativo.procurarRedes).mockResolvedValue([]);
    await render(<Wifi />);
    expect(await screen.findByText('Não achamos nenhuma internet')).toBeTruthy();
  });

  it('sem permissão ou falha pede ajuda da família', async () => {
    mock(pedirPermissaoWifi).mockResolvedValue(false);
    await render(<Wifi />);
    expect(await screen.findByText('Peça para alguém da família ligar a localização deste celular')).toBeTruthy();
    expect(nativo.procurarRedes).not.toHaveBeenCalled();
  });

  it('procurarRedes que rejeita também pede ajuda', async () => {
    mock(nativo.procurarRedes).mockRejectedValue(new Error('SEM_PERMISSAO'));
    await render(<Wifi />);
    expect(await screen.findByText('Peça para alguém da família ligar a localização deste celular')).toBeTruthy();
  });

  it('Procurar de novo procura outra vez', async () => {
    await render(<Wifi />);
    await screen.findByText('Casa da Ana');
    await fireEvent.press(botao('Procurar de novo'));
    expect(nativo.procurarRedes).toHaveBeenCalledTimes(2);
  });

  it('rede com senha abre a senha', async () => {
    await render(<Wifi />);
    await fireEvent.press(await screen.findByText('Vizinho 12'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/wifi-senha', params: { nome: 'Vizinho 12' } });
  });

  it('rede sem senha pula a senha', async () => {
    await render(<Wifi />);
    await fireEvent.press(await screen.findByText('Praça Central'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/wifi-confirmar',
      params: { nome: 'Praça Central', senha: '' },
    });
  });
});

describe('4b · senha da internet', () => {
  beforeEach(() => mock(useLocalSearchParams).mockReturnValue({ nome: 'Casa da Ana' }));

  it('Conectar só com 8 caracteres ou mais', async () => {
    await render(<WifiSenha />);
    expect(screen.getByText('Senha da internet')).toBeTruthy();
    expect(screen.getByText('Casa da Ana')).toBeTruthy();
    const campo = screen.getByLabelText('A senha costuma estar numa etiqueta no aparelho da internet.');
    await fireEvent.changeText(campo, '1234567');
    expect(botao('Conectar').props.accessibilityState?.disabled).toBe(true);
    await fireEvent.changeText(campo, '12345678');
    expect(botao('Conectar').props.accessibilityState?.disabled).toBe(false);
  });

  it('Mostrar a senha troca para Esconder', async () => {
    await render(<WifiSenha />);
    const campo = screen.getByLabelText('A senha costuma estar numa etiqueta no aparelho da internet.');
    expect(campo.props.secureTextEntry).toBe(true);
    await fireEvent.press(botao('Mostrar a senha'));
    expect(campo.props.secureTextEntry).toBe(false);
    expect(botao('Esconder a senha')).toBeTruthy();
  });

  it('primeira vez passa pela explicação', async () => {
    await render(<WifiSenha />);
    await fireEvent.changeText(
      screen.getByLabelText('A senha costuma estar numa etiqueta no aparelho da internet.'),
      'casadaana2024',
    );
    await fireEvent.press(botao('Conectar'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/wifi-confirmar',
      params: { nome: 'Casa da Ana', senha: 'casadaana2024' },
    });
  });

  it('já explicado vai direto ao resultado', async () => {
    mock(nativo.explicouSalvarRede).mockReturnValue(true);
    await render(<WifiSenha />);
    await fireEvent.changeText(
      screen.getByLabelText('A senha costuma estar numa etiqueta no aparelho da internet.'),
      'casadaana2024',
    );
    await fireEvent.press(botao('Conectar'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/wifi-resultado',
      params: { nome: 'Casa da Ana', senha: 'casadaana2024' },
    });
  });
});

describe('4c · falta só um toque', () => {
  it('Entendi marca e segue', async () => {
    mock(useLocalSearchParams).mockReturnValue({ nome: 'Casa da Ana', senha: 'x' });
    await render(<WifiConfirmar />);
    expect(screen.getByText('Falta só um toque')).toBeTruthy();
    await fireEvent.press(botao('Entendi'));
    expect(nativo.marcarExplicouSalvarRede).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/wifi-resultado',
      params: { nome: 'Casa da Ana', senha: 'x' },
    });
  });
});
