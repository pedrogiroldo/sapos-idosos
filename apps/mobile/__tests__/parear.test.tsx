import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { BackHandler } from 'react-native';

import Parear from '../app/parear';
import { definirCodigoDestravar, regra } from '../modules/protecao-android';
import { api, SemInternet } from '../src/api/cliente';
import { marcarPareado } from '../src/modo';

let mockParams: Record<string, string> = {};
const mockRecomecar = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../src/recomecar', () => ({ useRecomecar: () => mockRecomecar }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() }, useLocalSearchParams: () => mockParams }));
jest.mock('../modules/protecao-android', () => ({ regra: jest.fn(() => 'bloquear'), definirCodigoDestravar: jest.fn() }));
jest.mock('../src/modo', () => ({ marcarPareado: jest.fn(async () => undefined) }));
jest.mock('../src/api/cliente', () => {
  class SemInternet extends Error {}
  class ErroApi extends Error {}
  return { api: jest.fn(), SemInternet, ErroApi };
});

const m = (f: unknown) => f as jest.Mock;
const daqui = (min: number) => new Date(Date.now() + min * 60_000).toISOString();

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  jest.useFakeTimers({ advanceTimers: true });
});
afterEach(() => jest.useRealTimers());

function apiResponde(atual: { pareado: boolean; totalResponsaveis: number; destravar?: { sal: string; hash: string } | null }) {
  m(api).mockImplementation(async (caminho: string) => {
    if (caminho === '/pareamentos') return { codigo: '482915', expiraEm: daqui(10) };
    if (caminho === '/pareamentos/atual') return atual;
    throw new Error(caminho);
  });
}

describe('código no celular do idoso', () => {
  it('pede o código com a regra do celular e mostra em dois grupos', async () => {
    apiResponde({ pareado: false, totalResponsaveis: 0 });
    await render(<Parear />);
    expect(await screen.findByText('482 915')).toBeTruthy();
    expect(api).toHaveBeenCalledWith('/pareamentos', { metodo: 'POST', corpo: { regra: 'bloquear' } });
    expect(regra).toHaveBeenCalled();
  });

  it('quando a família digita, avisa sem mostrar o apelido e volta ao início', async () => {
    apiResponde({ pareado: true, totalResponsaveis: 1 });
    await render(<Parear />);
    await screen.findByText('482 915');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3_000);
    });
    expect(await screen.findByText('Pronto! Sua família já acompanha você.')).toBeTruthy();
    expect(screen.queryByText(/Mãe/)).toBeNull();
    expect(marcarPareado).toHaveBeenCalled();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3_000);
    });
    expect(router.replace).toHaveBeenCalledWith('/inicio');
  });

  it('guarda o código de destravar antes de marcar como pareado', async () => {
    apiResponde({ pareado: true, totalResponsaveis: 1, destravar: { sal: 's', hash: 'h' } });
    await render(<Parear />);
    await screen.findByText('482 915');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3_000);
    });
    expect(definirCodigoDestravar).toHaveBeenCalledWith('s', 'h');
    expect(m(definirCodigoDestravar).mock.invocationCallOrder[0]).toBeLessThan(
      m(marcarPareado).mock.invocationCallOrder[0],
    );
  });

  it('pede outro código 10 minutos depois de receber, mesmo com o relógio do celular adiantado', async () => {
    let pedidos = 0;
    m(api).mockImplementation(async (caminho: string) => {
      if (caminho === '/pareamentos') {
        pedidos += 1;
        // O servidor diz "vale até daqui a 10 min" no relógio dele; o do celular está 1 h adiantado.
        return { codigo: pedidos === 1 ? '111111' : '222222', expiraEm: daqui(10 - 60) };
      }
      return { pareado: false, totalResponsaveis: 0 };
    });
    await render(<Parear />);
    await screen.findByText('111 111');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(9_000);
    });
    expect(screen.getByText('111 111')).toBeTruthy();
    expect(pedidos).toBe(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10 * 60_000);
    });
    expect(await screen.findByText('222 222')).toBeTruthy();
  });

  it('na primeira vez (veio da escolha do modo), dá para voltar e escolher de novo', async () => {
    mockParams = { primeira: '1' };
    apiResponde({ pareado: false, totalResponsaveis: 0 });
    await render(<Parear />);
    await screen.findByText('482 915');
    await fireEvent.press(screen.getByText('Voltar'));
    expect(mockRecomecar).toHaveBeenCalledWith('modo');
  });

  it('o botão voltar do Android também volta à escolha do modo na primeira vez', async () => {
    mockParams = { primeira: '1' };
    const assinar = jest.spyOn(BackHandler, 'addEventListener');
    apiResponde({ pareado: false, totalResponsaveis: 0 });
    await render(<Parear />);
    await screen.findByText('482 915');
    const aoVoltar = assinar.mock.calls.at(-1)?.[1] as () => boolean;
    expect(aoVoltar()).toBe(true);
    expect(mockRecomecar).toHaveBeenCalledWith('modo');
  });

  it('aberto pela demonstração (não é a primeira vez), não mostra o "Voltar" para a escolha do modo', async () => {
    apiResponde({ pareado: false, totalResponsaveis: 0 });
    await render(<Parear />);
    await screen.findByText('482 915');
    expect(screen.queryByText('Voltar')).toBeNull();
  });

  it('não oferece "Fazer isso depois": o pareamento é obrigatório', async () => {
    apiResponde({ pareado: false, totalResponsaveis: 0 });
    await render(<Parear />);
    await screen.findByText('482 915');
    expect(screen.queryByText('Fazer isso depois')).toBeNull();
  });

  it('sem internet, avisa e deixa tentar de novo, pedindo outro código', async () => {
    m(api).mockRejectedValueOnce(new SemInternet());
    await render(<Parear />);
    expect(await screen.findByText('Sem internet agora. Ligue a internet para continuar.')).toBeTruthy();
    expect(screen.queryByText('Fazer isso depois')).toBeNull();
    apiResponde({ pareado: false, totalResponsaveis: 0 });
    await fireEvent.press(screen.getByText('Tentar de novo'));
    expect(await screen.findByText('482 915')).toBeTruthy();
    expect(api).toHaveBeenCalledTimes(2);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('em outra falha, pede para tentar de novo', async () => {
    m(api).mockRejectedValue(new Error('falhou'));
    await render(<Parear />);
    expect(await screen.findByText('Não deu certo agora. Toque em Tentar de novo.')).toBeTruthy();
    expect(screen.getByText('Tentar de novo')).toBeTruthy();
  });
});
