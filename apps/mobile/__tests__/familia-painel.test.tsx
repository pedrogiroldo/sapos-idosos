import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { Acompanhado } from '@sapos/contratos';
import { router } from 'expo-router';

import Painel from '../app/familia/index';
import { ErroApi, SemInternet } from '../src/api/cliente';
import { listarAcompanhados } from '../src/familia/api';
import { escolherModo } from '../src/modo';

const mockRedirect = jest.fn();
const mockRecomecar = jest.fn();
jest.mock('../src/recomecar', () => ({ useRecomecar: () => mockRecomecar }));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));
jest.mock('../src/api/cliente', () => require('./familia-mocks').mockCliente());
jest.mock('../src/familia/api', () => ({ listarAcompanhados: jest.fn() }));
jest.mock('../src/modo', () => ({ escolherModo: jest.fn(async () => undefined) }));

const m = (f: unknown) => f as jest.Mock;
const agora = new Date('2026-11-29T13:30:00Z');
const tudo = { telaInicial: true, triagem: true, avisar: true, encerrar: true };
const mae: Acompanhado = {
  idosoId: 'i1',
  apelido: 'Mãe',
  vistoEm: new Date(agora.getTime() - 5 * 60_000).toISOString(),
  estado: tudo,
  regraAtual: 'avisar',
  golpesHoje: 1,
};
const pai: Acompanhado = { ...mae, idosoId: 'i2', apelido: 'Pai', estado: { ...tudo, avisar: false }, golpesHoje: 0 };

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: agora, advanceTimers: true });
});
afterEach(() => jest.useRealTimers());

describe('painel do responsável', () => {
  it('sem internet antes de chegar qualquer coisa, não finge que há dados de antes', async () => {
    m(listarAcompanhados).mockRejectedValue(new SemInternet());
    await render(<Painel />);
    expect(await screen.findByText('Sem internet. Tentando de novo.')).toBeTruthy();
    expect(screen.queryByText(/Mostrando o que veio/)).toBeNull();
  });

  it('erro da API não deixa a tela em branco e dá para tentar de novo', async () => {
    m(listarAcompanhados).mockRejectedValueOnce(new ErroApi(500, 'Não deu certo agora. Tente de novo.')).mockResolvedValue([mae]);
    await render(<Painel />);
    expect(await screen.findByText('Não deu para carregar agora.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Tentar de novo'));
    expect(await screen.findByText('Mãe')).toBeTruthy();
    expect(screen.queryByText('Não deu para carregar agora.')).toBeNull();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('sem ninguém acompanhado, vai parear', async () => {
    m(listarAcompanhados).mockResolvedValue([]);
    await render(<Painel />);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    // Declarativo: router.replace num efeito roda antes de o roteador estar pronto.
    expect(mockRedirect).toHaveBeenCalledWith('/familia/parear');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('"Acompanhar outra pessoa" abre o código dizendo de onde veio', async () => {
    m(listarAcompanhados).mockResolvedValue([mae]);
    await render(<Painel />);
    await fireEvent.press(await screen.findByText('Acompanhar outra pessoa'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/familia/parear', params: { outra: '1' } });
  });

  it('mostra cada pessoa com apelido, estado e golpes do dia', async () => {
    m(listarAcompanhados).mockResolvedValue([mae, pai]);
    await render(<Painel />);
    expect(await screen.findByText('Mãe')).toBeTruthy();
    expect(screen.getByText('Pai')).toBeTruthy();
    expect(screen.getByText('Protegido')).toBeTruthy();
    expect(screen.getByText('Aviso de golpe desligado')).toBeTruthy();
    expect(screen.getByText('1 tentativa de golpe hoje')).toBeTruthy();
    expect(screen.getAllByText('Visto há 5 min')).toHaveLength(2);
  });

  it('tocar numa pessoa abre o celular dela', async () => {
    m(listarAcompanhados).mockResolvedValue([mae]);
    await render(<Painel />);
    await fireEvent.press(await screen.findByText('Mãe'));
    expect(router.push).toHaveBeenCalledWith('/familia/i1');
  });

  it('sem internet depois de carregar, mantém as pessoas e avisa', async () => {
    m(listarAcompanhados).mockResolvedValueOnce([mae]).mockRejectedValue(new SemInternet());
    await render(<Painel />);
    await screen.findByText('Mãe');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(screen.getByText('Mãe')).toBeTruthy();
    expect(screen.getByText(/^Sem internet\. Mostrando o que veio às \d\d:\d\d\.$/)).toBeTruthy();
  });

  it('dá para usar este celular como o da pessoa protegida', async () => {
    m(listarAcompanhados).mockResolvedValue([mae]);
    await render(<Painel />);
    await fireEvent.press(await screen.findByText('Usar este celular como o da pessoa protegida'));
    expect(escolherModo).not.toHaveBeenCalled();
    expect(screen.getByText(/parar de acompanhar todas as pessoas/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Trocar'));
    expect(escolherModo).toHaveBeenCalledWith('idoso');
    expect(mockRecomecar).toHaveBeenCalledWith('parear-idoso');
  });
});
