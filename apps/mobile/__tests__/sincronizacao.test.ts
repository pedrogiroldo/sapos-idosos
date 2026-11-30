import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import type { ConfigIdoso } from '@sapos/contratos';

import * as nativo from '../modules/protecao-android';
import { api, SemInternet } from '../src/api/cliente';
import { gravarConfigLocal, lerConfigLocal } from '../src/configLocal';
import { marcarPareado } from '../src/modo';
import { sincronizar, useSincronizacaoIdoso } from '../src/sincronizacao';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../src/api/cliente', () => {
  class SemInternet extends Error {}
  return { api: jest.fn(), SemInternet };
});
jest.mock('../src/estadoPermissoes', () => ({
  estadoPermissoes: jest.fn(async () => ({ telaInicial: true, triagem: true, avisar: true, encerrar: false })),
}));
jest.mock('../modules/protecao-android', () => ({
  eventosPendentes: jest.fn(),
  confirmarEventos: jest.fn(),
  gravarExtras: jest.fn(),
  definirRegra: jest.fn(),
  regra: jest.fn(),
  versaoBase: jest.fn(),
  definirCodigoDestravar: jest.fn(),
  gravarContatos: jest.fn(() => true),
}));

const m = (f: unknown) => f as jest.Mock;
const evento = {
  id: 'e1',
  tipo: 'ligacao_avisada' as const,
  ocorridoEm: '2026-11-29T13:12:00.000Z',
  dados: { tipoGolpe: 'falso_banco' as const },
};
const config2: ConfigIdoso = {
  versao: 2,
  regraLigacoes: 'bloquear',
  numerosExtras: ['+5511900000020'],
  funcoes: ['ligar'],
  contatos: [],
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('modo', 'idoso');
  m(nativo.eventosPendentes).mockReturnValue([evento]);
  m(nativo.regra).mockReturnValue('avisar');
  m(nativo.versaoBase).mockReturnValue(3);
  m(api).mockResolvedValue({ eventosRecebidos: ['e1'], config: null });
});

describe('sincronizar', () => {
  it('sem pareamento não chama a API', async () => {
    await expect(sincronizar()).resolves.toBe('nao_pareado');
    expect(api).not.toHaveBeenCalled();
  });

  it('no modo responsável não chama a API', async () => {
    await marcarPareado();
    await AsyncStorage.setItem('modo', 'responsavel');
    await expect(sincronizar()).resolves.toBe('nao_pareado');
    expect(api).not.toHaveBeenCalled();
  });

  it('manda estado, regra, versões e eventos, e confirma os recebidos', async () => {
    await marcarPareado();
    await expect(sincronizar()).resolves.toBe('ok');
    expect(api).toHaveBeenCalledWith('/sincronizar', {
      metodo: 'POST',
      corpo: {
        estado: { telaInicial: true, triagem: true, avisar: true, encerrar: false },
        regraAtual: 'avisar',
        versaoBase: 3,
        versaoConfig: 0,
        eventos: [evento],
      },
    });
    expect(nativo.confirmarEventos).toHaveBeenCalledWith(['e1']);
  });

  it('manda a versão da configuração guardada', async () => {
    await marcarPareado();
    await gravarConfigLocal(config2);
    await sincronizar();
    expect(m(api).mock.calls[0][1].corpo.versaoConfig).toBe(2);
  });

  // Os contatos que a família cadastra precisam ir para a lista que a tela do idoso lê (nativo).
  it('grava os contatos da família na lista do celular, traduzindo os campos', async () => {
    await marcarPareado();
    const comContatos: ConfigIdoso = {
      ...config2,
      contatos: [
        { id: 'c1', nome: 'Ana', parentesco: 'Filha', telefone: '+5511987654321', cor: 'ligar', ajuda: true },
        { id: 'c2', nome: 'Rosa', parentesco: '', telefone: '+5511900000022', cor: 'fotos', ajuda: false },
      ],
    };
    m(api).mockResolvedValue({ eventosRecebidos: [], config: comContatos });
    await sincronizar();
    expect(nativo.gravarContatos).toHaveBeenCalledWith([
      { id: 'c1', nome: 'Ana', numero: '+5511987654321', relacao: 'Filha' },
      { id: 'c2', nome: 'Rosa', numero: '+5511900000022' },
    ]);
  });

  it('lista vazia da família limpa os contatos do celular', async () => {
    await marcarPareado();
    m(api).mockResolvedValue({ eventosRecebidos: [], config: config2 });
    await sincronizar();
    expect(nativo.gravarContatos).toHaveBeenCalledWith([]);
  });

  it('aplica a configuração nova', async () => {
    await marcarPareado();
    m(api).mockResolvedValue({ eventosRecebidos: [], config: config2 });
    await sincronizar();
    expect(nativo.definirRegra).toHaveBeenCalledWith('bloquear');
    expect(nativo.gravarExtras).toHaveBeenCalledWith(['+5511900000020']);
    await expect(lerConfigLocal()).resolves.toEqual(config2);
  });

  it('evento inválido não trava a fila: vai só o válido e o inválido é descartado', async () => {
    await marcarPareado();
    const invalido = { id: 'ruim', tipo: 'ligacao_avisada', ocorridoEm: 'ontem', dados: { tipoGolpe: 'inventado' } };
    m(nativo.eventosPendentes).mockReturnValue([evento, invalido]);
    await expect(sincronizar()).resolves.toBe('ok');
    expect(m(api).mock.calls[0][1].corpo.eventos).toEqual([evento]);
    expect(nativo.confirmarEventos).toHaveBeenCalledWith(['ruim']);
    expect(nativo.confirmarEventos).toHaveBeenCalledWith(['e1']);
  });

  it('falha de rede não confirma eventos nem mexe na regra', async () => {
    await marcarPareado();
    m(api).mockRejectedValue(new SemInternet());
    await expect(sincronizar()).resolves.toBe('falhou');
    expect(nativo.confirmarEventos).not.toHaveBeenCalled();
    expect(nativo.definirRegra).not.toHaveBeenCalled();
  });

  it('duas chamadas ao mesmo tempo fazem um envio só', async () => {
    await marcarPareado();
    await Promise.all([sincronizar(), sincronizar()]);
    expect(api).toHaveBeenCalledTimes(1);
  });
});

describe('useSincronizacaoIdoso', () => {
  // A mudança do responsável (funções, contatos, regra) aparece em até 10 s enquanto o idoso olha o
  // celular; em segundo plano o ritmo volta a 60 s (o Android já segura o app com a tela apagada).
  let ouvinte: (estado: string) => void = () => undefined;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, f) => {
      ouvinte = f as typeof ouvinte;
      return { remove: jest.fn() };
    });
  });
  afterEach(() => jest.useRealTimers());

  const passar = (ms: number) => act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

  it('com o app na frente, sincroniza ao montar e a cada 10 s', async () => {
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    await marcarPareado();
    await renderHook(() => useSincronizacaoIdoso());
    await passar(0);
    expect(api).toHaveBeenCalledTimes(1);
    await passar(10_000);
    expect(api).toHaveBeenCalledTimes(2);
    await passar(10_000);
    expect(api).toHaveBeenCalledTimes(3);
  });

  it('em segundo plano, volta para a cada 60 s', async () => {
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    await marcarPareado();
    await renderHook(() => useSincronizacaoIdoso());
    await passar(0);
    await act(async () => ouvinte('background'));
    const antes = (api as jest.Mock).mock.calls.length;
    await passar(30_000);
    expect(api).toHaveBeenCalledTimes(antes);
    await passar(30_000);
    expect(api).toHaveBeenCalledTimes(antes + 1);
  });

  it('ao voltar para a frente, sincroniza na hora e volta aos 10 s', async () => {
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
    await marcarPareado();
    await renderHook(() => useSincronizacaoIdoso());
    await passar(0);
    const antes = (api as jest.Mock).mock.calls.length;
    await act(async () => ouvinte('active'));
    await passar(0);
    expect(api).toHaveBeenCalledTimes(antes + 1);
    await passar(10_000);
    expect(api).toHaveBeenCalledTimes(antes + 2);
  });
});

describe('código de destravar', () => {
  beforeEach(async () => {
    await marcarPareado();
  });

  it('guarda o sal e o hash que a API devolve', async () => {
    m(api).mockResolvedValue({ eventosRecebidos: [], config: null, destravar: { sal: 's', hash: 'h' } });
    await expect(sincronizar()).resolves.toBe('ok');
    expect(nativo.definirCodigoDestravar).toHaveBeenCalledWith('s', 'h');
  });

  it.each([[{ destravar: null }], [{}]])('não mexe no código guardado quando vem %j', async (extra) => {
    m(api).mockResolvedValue({ eventosRecebidos: [], config: null, ...extra });
    await expect(sincronizar()).resolves.toBe('ok');
    expect(nativo.definirCodigoDestravar).not.toHaveBeenCalled();
  });

  it('se o nativo falhar, a sincronização continua ok', async () => {
    m(nativo.definirCodigoDestravar).mockImplementationOnce(() => {
      throw new Error('nativo');
    });
    m(api).mockResolvedValue({ eventosRecebidos: [], config: null, destravar: { sal: 's', hash: 'h' } });
    await expect(sincronizar()).resolves.toBe('ok');
  });

  it('guarda o código mesmo se aplicar a configuração falhar', async () => {
    m(nativo.definirRegra).mockImplementationOnce(() => {
      throw new Error('nativo');
    });
    m(api).mockResolvedValue({ eventosRecebidos: [], config: config2, destravar: { sal: 's', hash: 'h' } });
    await expect(sincronizar()).resolves.toBe('falhou');
    expect(nativo.definirCodigoDestravar).toHaveBeenCalledWith('s', 'h');
  });
});
