import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ConfigIdoso, DetalheAcompanhado } from '@sapos/contratos';
import { router } from 'expo-router';

import Ligacoes from '../app/familia/[idosoId]/ligacoes';
import { SemInternet } from '../src/api/cliente';
import { detalhe, gravarConfig, lerConfig } from '../src/familia/api';
import { normalizarNumero } from '../src/familia/edicao';
import { cores } from '../src/temaFamilia';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() },
  useLocalSearchParams: () => ({ idosoId: 'idoso-1' }),
}));
jest.mock('../src/api/cliente', () => require('./familia-mocks').mockCliente());
jest.mock('../src/familia/api', () => ({ detalhe: jest.fn(), lerConfig: jest.fn(), gravarConfig: jest.fn() }));

const m = (f: unknown) => f as jest.Mock;
const config: ConfigIdoso = {
  versao: 3,
  regraLigacoes: 'avisar',
  numerosExtras: ['+5511900000011'],
  funcoes: ['ligar', 'mensagens'],
  contatos: [],
};
const dados: DetalheAcompanhado = {
  idosoId: 'idoso-1',
  apelido: 'Mãe',
  vistoEm: '2026-11-29T13:25:00.000Z',
  estado: { telaInicial: true, triagem: true, avisar: true, encerrar: true },
  regraAtual: 'avisar',
  golpesHoje: 0,
  versaoBase: 0,
  eventosHoje: [],
  codigoDestravar: '0427',
};

beforeEach(() => {
  jest.clearAllMocks();
  m(lerConfig).mockResolvedValue(config);
  m(detalhe).mockResolvedValue(dados);
  m(gravarConfig).mockImplementation(async (_id, c) => ({ ...c, versao: 4 }));
});

describe('normalizarNumero (mesmos casos do NumeroTest.kt)', () => {
  it.each([
    ['+5511987654321', '+5511987654321'],
    ['11987654321', '+5511987654321'],
    ['(11) 98765-4321', '+5511987654321'],
    ['011987654321', '+5511987654321'],
    ['01511987654321', '+5511987654321'],
    ['1133334444', '+551133334444'],
    ['', null],
    ['12345', null],
  ])('%s → %s', (bruto, esperado) => {
    expect(normalizarNumero(bruto)).toBe(esperado);
  });
});

describe('ajuste das ligações suspeitas', () => {
  it('o exemplo do campo de número é legível', async () => {
    await render(<Ligacoes />);
    expect((await screen.findByLabelText('Número para barrar')).props.placeholderTextColor).toBe(cores.inkMuted);
  });

  it('"Barrar sem tocar" manda bloquear e mantém o resto', async () => {
    await render(<Ligacoes />);
    await fireEvent.press(await screen.findByText('Barrar sem tocar'));
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    expect(gravarConfig).toHaveBeenCalledWith('idoso-1', {
      regraLigacoes: 'bloquear',
      numerosExtras: ['+5511900000011'],
      funcoes: ['ligar', 'mensagens'],
      contatos: [],
    });
    expect(router.back).toHaveBeenCalled();
  });

  it('sem mudança não manda', async () => {
    await render(<Ligacoes />);
    await fireEvent.press(await screen.findByText('Mandar para o celular'));
    expect(gravarConfig).not.toHaveBeenCalled();
  });

  it('adiciona número formatado e recusa número inválido', async () => {
    await render(<Ligacoes />);
    const campo = await screen.findByLabelText('Número para barrar');
    await fireEvent.changeText(campo, '123');
    await fireEvent.press(screen.getByText('Barrar'));
    expect(screen.getByText('Número inválido. Use DDD + número.')).toBeTruthy();
    await fireEvent.changeText(campo, '(11) 90000-0020');
    await fireEvent.press(screen.getByText('Barrar'));
    expect(screen.queryByText('Número inválido. Use DDD + número.')).toBeNull();
    expect(screen.getByText('(11) 90000-0020')).toBeTruthy();
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    expect(m(gravarConfig).mock.calls[0][1].numerosExtras).toEqual(['+5511900000011', '+5511900000020']);
  });

  it('número repetido não entra duas vezes', async () => {
    await render(<Ligacoes />);
    await fireEvent.changeText(await screen.findByLabelText('Número para barrar'), '11900000011');
    await fireEvent.press(screen.getByText('Barrar'));
    expect(screen.getAllByText('(11) 90000-0011')).toHaveLength(1);
  });

  it('"Tirar" remove o número', async () => {
    await render(<Ligacoes />);
    await fireEvent.press(await screen.findByLabelText('Tirar (11) 90000-0011'));
    expect(screen.queryByText('(11) 90000-0011')).toBeNull();
  });

  it('avisa quando a regra ainda não chegou ao celular', async () => {
    m(lerConfig).mockResolvedValue({ ...config, regraLigacoes: 'bloquear' });
    await render(<Ligacoes />);
    expect(await screen.findByText('Ainda não chegou ao celular.')).toBeTruthy();
  });

  it('sem internet, não deixa mandar', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    m(lerConfig).mockResolvedValueOnce(config).mockRejectedValue(new SemInternet());
    await render(<Ligacoes />);
    await fireEvent.press(await screen.findByText('Barrar sem tocar'));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    await fireEvent.press(screen.getByText('Mandar para o celular'));
    expect(gravarConfig).not.toHaveBeenCalled();
    jest.useRealTimers();
  });
});
