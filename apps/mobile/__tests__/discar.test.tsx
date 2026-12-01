import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import Discar from '../app/discar';
import * as nativo from '../modules/protecao-android';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useFocusEffect: (efeito: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => efeito(), [efeito]);
  },
}));
jest.mock('../modules/protecao-android', () => ({ contatos: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const ana = { id: '1', nome: 'Ana', numero: '+5511987654321', relacao: null };

beforeEach(() => {
  jest.clearAllMocks();
  mock(nativo.contatos).mockReturnValue([ana]);
  mock(useLocalSearchParams).mockReturnValue({});
});

async function digitar(digitos: string) {
  for (const d of digitos) {
    await fireEvent.press(screen.getByRole('button', { name: d }));
  }
}

describe('teclado de discar', () => {
  it('número, teclado e Ligar ficam no meio da altura, não colados em cima', async () => {
    await render(<Discar />);
    const estilo = StyleSheet.flatten(screen.getByTestId('discar-conteudo').props.style);
    expect(estilo).toMatchObject({ flex: 1, justifyContent: 'center' });
  });

  it('começa com "Digite o número" e Apagar desabilitado', async () => {
    await render(<Discar />);
    expect(screen.getByText('Digite o número')).toBeTruthy();
    const apagar = screen.getByRole('button', { name: 'Apagar' });
    expect(apagar.props.accessibilityState?.disabled).toBe(true);
  });

  it('formata o número e mostra o contato achado', async () => {
    await render(<Discar />);
    await digitar('11987654321');
    expect(screen.getByText('(11) 98765-4321')).toBeTruthy();
    expect(screen.getByText('É a Ana')).toBeTruthy();
  });

  it('teclas têm dígito no rótulo e mostram as letras', async () => {
    await render(<Discar />);
    for (const t of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '#']) {
      expect(screen.getByRole('button', { name: t })).toBeTruthy();
    }
    expect(screen.getByText('ABC')).toBeTruthy();
    expect(screen.getByText('WXYZ')).toBeTruthy();
  });

  it('Apagar tira o último dígito', async () => {
    await render(<Discar />);
    await digitar('123');
    await fireEvent.press(screen.getByRole('button', { name: 'Apagar' }));
    expect(screen.getByText('12')).toBeTruthy();
  });

  it('não aceita mais de 15 caracteres', async () => {
    await render(<Discar />);
    await digitar('1234567890123456789');
    expect(screen.getByText('123456789012345')).toBeTruthy();
  });

  it('Ligar fica desabilitado com 19 e leva à confirmação com 190', async () => {
    await render(<Discar />);
    await digitar('19');
    const ligar = screen.getByRole('button', { name: 'Ligar' });
    expect(ligar.props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(ligar);
    expect(router.push).not.toHaveBeenCalled();
    await digitar('0');
    await fireEvent.press(screen.getByRole('button', { name: 'Ligar' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/ligar', params: { numero: '190' } });
  });

  it('mostra o texto Ligar e tocar nele navega com 3 ou mais caracteres', async () => {
    await render(<Discar />);
    await digitar('190');
    await fireEvent.press(screen.getByText('Ligar'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/ligar', params: { numero: '190' } });
  });

  it('código com * e # liga como veio e não mostra contato', async () => {
    await render(<Discar />);
    await digitar('*144#');
    expect(screen.queryByText(/^É a /)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Ligar' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/ligar', params: { numero: '*144#' } });
  });

  it('abre com o número vindo de DIAL (?numero=)', async () => {
    mock(useLocalSearchParams).mockReturnValue({ numero: '11987654321' });
    await render(<Discar />);
    expect(screen.getByText('(11) 98765-4321')).toBeTruthy();
  });

  it('número de DIAL ignora caracteres inválidos', async () => {
    mock(useLocalSearchParams).mockReturnValue({ numero: 'ab11987654321xyz' });
    await render(<Discar />);
    expect(screen.getByText('(11) 98765-4321')).toBeTruthy();
  });

  it('número de DIAL limita a 15', async () => {
    mock(useLocalSearchParams).mockReturnValue({ numero: '111111111111111999' });
    await render(<Discar />);
    expect(screen.getByText('111111111111111')).toBeTruthy();
  });
});
