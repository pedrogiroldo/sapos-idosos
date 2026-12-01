import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import Bloqueio from '../app/bloqueio';
import { useEstadoCelular } from '../src/estadoCelular';
import { reiniciarLanterna } from '../src/lanterna';
import * as nativo from '../modules/protecao-android';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  useFocusEffect: (efeito: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => efeito(), [efeito]);
  },
}));
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn() }));
jest.mock('../modules/protecao-android', () => ({
  abrirApp: jest.fn(),
  lanternaDisponivel: jest.fn(),
  definirLanterna: jest.fn(),
  nivelSinal: jest.fn(),
  estadoBloqueio: jest.fn(),
  perdidaDeContato: jest.fn(),
  temMensagemWhatsapp: jest.fn(),
}));
jest.mock('../src/estadoCelular', () => ({ BATERIA_FRACA: 15, useEstadoCelular: jest.fn() }));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));

const mock = (f: unknown) => f as jest.Mock;
const LIVRE = { bloqueado: false, motivo: null, frase: null };

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarLanterna();
  jest.useFakeTimers({ now: new Date(2026, 10, 30, 10, 29), advanceTimers: true });
  mock(nativo.lanternaDisponivel).mockReturnValue(true);
  mock(nativo.definirLanterna).mockReturnValue(true);
  mock(nativo.abrirApp).mockReturnValue(true);
  mock(nativo.estadoBloqueio).mockReturnValue(LIVRE);
  mock(nativo.perdidaDeContato).mockReturnValue(null);
  mock(nativo.temMensagemWhatsapp).mockReturnValue(false);
  mock(useEstadoCelular).mockReturnValue({ bateria: 82, carregando: false, internet: 'wifi', sinal: 3 });
});

afterEach(() => jest.useRealTimers());

it('mostra hora, data e Abrir', async () => {
  await render(<Bloqueio />);
  expect(screen.getByText('10:29')).toBeTruthy();
  expect(screen.getByText('Segunda-feira, 30 de novembro')).toBeTruthy();
  expect(screen.getByText('Abrir')).toBeTruthy();
});

it('Abrir vai para o início', async () => {
  await render(<Bloqueio />);
  await fireEvent.press(screen.getByText('Abrir'));
  expect(router.dismissTo).toHaveBeenCalledWith('/inicio');
});

it('mostra a perdida e liga de volta', async () => {
  mock(nativo.perdidaDeContato).mockReturnValue({ nome: 'Ana', numero: '11987654321', quantidade: 1 });
  await render(<Bloqueio />);
  expect(screen.getByText('Ana ligou')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Ligar de volta para Ana'));
  expect(router.dismissTo).toHaveBeenCalledWith('/inicio');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/ligar', params: { numero: '11987654321' } });
  expect(mock(router.dismissTo).mock.invocationCallOrder[0]).toBeLessThan(mock(router.push).mock.invocationCallOrder[0]);
});

it('mostra Há mensagens no WhatsApp', async () => {
  mock(nativo.temMensagemWhatsapp).mockReturnValue(true);
  await render(<Bloqueio />);
  expect(screen.getByText('Há mensagens no WhatsApp')).toBeTruthy();
  expect(screen.getByText('Toque para abrir')).toBeTruthy();
});

it('cartão do WhatsApp troca para o início antes de abrir', async () => {
  mock(nativo.temMensagemWhatsapp).mockReturnValue(true);
  await render(<Bloqueio />);
  await fireEvent.press(screen.getByText('Há mensagens no WhatsApp'));
  await waitFor(() => expect(nativo.abrirApp).toHaveBeenCalledWith('com.whatsapp'));
  expect(router.dismissTo).toHaveBeenCalledWith('/inicio');
  expect(mock(router.dismissTo).mock.invocationCallOrder[0]).toBeLessThan(mock(nativo.abrirApp).mock.invocationCallOrder[0]);
});

it('esconde o WhatsApp com mensagens bloqueadas', async () => {
  mock(nativo.temMensagemWhatsapp).mockReturnValue(true);
  mock(nativo.estadoBloqueio).mockReturnValue({ bloqueado: true, motivo: 'golpe', frase: 'Golpe' });
  await render(<Bloqueio />);
  expect(screen.queryByText('Há mensagens no WhatsApp')).toBeNull();
});

it('sem avisos mostra Nenhum aviso novo', async () => {
  await render(<Bloqueio />);
  expect(screen.getByText('Nenhum aviso novo')).toBeTruthy();
});

it('nativo falhando não prende', async () => {
  mock(nativo.temMensagemWhatsapp).mockImplementation(() => {
    throw new Error('sem nativo');
  });
  mock(nativo.perdidaDeContato).mockImplementation(() => {
    throw new Error('sem nativo');
  });
  await render(<Bloqueio />);
  expect(screen.getByText('Nenhum aviso novo')).toBeTruthy();
  await fireEvent.press(screen.getByText('Abrir'));
  expect(router.dismissTo).toHaveBeenCalledWith('/inicio');
});

it('a lanterna alterna', async () => {
  await render(<Bloqueio />);
  await fireEvent.press(screen.getByText('Lanterna'));
  expect(nativo.definirLanterna).toHaveBeenCalledWith(true);
});

it('internet não abre nada', async () => {
  await render(<Bloqueio />);
  expect(screen.queryByRole('button', { name: /Internet/ })).toBeNull();
});
