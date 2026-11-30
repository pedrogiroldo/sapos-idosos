import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import Contatos from '../app/contatos';
import * as nativo from '../modules/protecao-android';
import { assinarConfig } from '../src/avisoConfig';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useFocusEffect: (efeito: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => efeito(), [efeito]);
  },
}));
jest.mock('../modules/protecao-android', () => ({ contatos: jest.fn() }));
jest.mock('../src/avisoConfig', () => ({ assinarConfig: jest.fn(() => jest.fn()) }));

const mock = (f: unknown) => f as jest.Mock;
const ana = { id: '1', nome: 'Ana', numero: '+5511987654321', relacao: 'Filha' };
const carlos = { id: '2', nome: 'Carlos', numero: '+5511912345678', relacao: 'Filho' };

beforeEach(() => {
  jest.clearAllMocks();
  mock(nativo.contatos).mockReturnValue([ana, carlos]);
});

describe('tela de contatos', () => {
  it('mostra título, contatos e Discar um número', async () => {
    await render(<Contatos />);
    expect(screen.getByText('Ligar para')).toBeTruthy();
    expect(screen.getByText('Ana')).toBeTruthy();
    expect(screen.getByText('Filha')).toBeTruthy();
    expect(screen.getByText('Discar um número')).toBeTruthy();
  });

  it('tocar no cartão liga para o contato', async () => {
    await render(<Contatos />);
    await fireEvent.press(screen.getByRole('button', { name: 'Ligar para Ana' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ligar',
      params: { numero: '+5511987654321' },
    });
  });

  it('Discar um número abre /discar', async () => {
    await render(<Contatos />);
    await fireEvent.press(screen.getByText('Discar um número'));
    expect(router.push).toHaveBeenCalledWith('/discar');
  });

  it('lista vazia mostra o aviso', async () => {
    mock(nativo.contatos).mockReturnValue([]);
    await render(<Contatos />);
    expect(screen.getByText('Ainda não tem ninguém aqui')).toBeTruthy();
    expect(screen.getByText('Peça para alguém da família colocar os contatos.')).toBeTruthy();
  });

  it('módulo que lança mostra a lista vazia', async () => {
    mock(nativo.contatos).mockImplementation(() => {
      throw new Error('falhou');
    });
    await render(<Contatos />);
    expect(screen.getByText('Ainda não tem ninguém aqui')).toBeTruthy();
  });

  it('contato sem relação (undefined ou null) mostra só o nome', async () => {
    mock(nativo.contatos).mockReturnValue([
      { id: '3', nome: 'Rosa', numero: '+5511900000022' },
      { id: '4', nome: 'Pedro', numero: '+5511900000023', relacao: null },
    ]);
    await render(<Contatos />);
    expect(screen.getByText('Rosa')).toBeTruthy();
    expect(screen.getByText('Pedro')).toBeTruthy();
    expect(screen.queryByText('null')).toBeNull();
  });
});

describe('contatos vindos da família', () => {
  it('a lista troca na hora quando chega uma configuração nova, sem reabrir a tela', async () => {
    let aoMudar: () => void = () => undefined;
    mock(assinarConfig).mockImplementation((f) => {
      aoMudar = f;
      return jest.fn();
    });
    await render(<Contatos />);
    expect(screen.queryByText('Rosa')).toBeNull();
    mock(nativo.contatos).mockReturnValue([ana, { id: '3', nome: 'Rosa', numero: '+5511900000022' }]);
    await act(async () => aoMudar());
    expect(screen.getByText('Rosa')).toBeTruthy();
  });
});
