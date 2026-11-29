import * as SecureStore from 'expo-secure-store';

import { definirConexao } from '../modules/protecao-android';
import { dispositivo, pedir, reiniciarApi } from '../src/api';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
jest.mock('../modules/protecao-android', () => ({ definirConexao: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const resposta = (corpo: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(corpo) } as Response);
let fetchMock: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarApi();
  process.env.EXPO_PUBLIC_API_URL = 'https://api.teste/';
  fetchMock = jest.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  mock(SecureStore.getItemAsync).mockResolvedValue(null);
});

describe('dispositivo', () => {
  it('na primeira vez registra o aparelho, guarda a chave e avisa o nativo', async () => {
    fetchMock.mockReturnValue(resposta({ id: 'a1', chave: 'chave-secreta' }, 201));
    expect(await dispositivo()).toEqual({ url: 'https://api.teste', chave: 'chave-secreta' });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.teste/chamadas/dispositivos');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), 'chave-secreta');
    expect(definirConexao).toHaveBeenCalledWith('https://api.teste', 'chave-secreta');
  });

  it('com a chave guardada não registra de novo', async () => {
    mock(SecureStore.getItemAsync).mockResolvedValue('chave-guardada');
    expect(await dispositivo()).toEqual({ url: 'https://api.teste', chave: 'chave-guardada' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(definirConexao).toHaveBeenCalledWith('https://api.teste', 'chave-guardada');
  });

  it('chamadas ao mesmo tempo registram uma vez só', async () => {
    fetchMock.mockReturnValue(resposta({ id: 'a1', chave: 'k' }, 201));
    await Promise.all([dispositivo(), dispositivo()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sem URL da API devolve null', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    expect(await dispositivo()).toBeNull();
  });

  it('sem rede devolve null e tenta de novo depois', async () => {
    fetchMock.mockRejectedValueOnce(new Error('sem internet'));
    expect(await dispositivo()).toBeNull();
    fetchMock.mockReturnValue(resposta({ id: 'a1', chave: 'k' }, 201));
    expect(await dispositivo()).toEqual({ url: 'https://api.teste', chave: 'k' });
  });

  it('resposta fora do formato devolve null e não guarda nada', async () => {
    fetchMock.mockReturnValue(resposta({ id: 'a1' }, 201));
    expect(await dispositivo()).toBeNull();
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });
});

describe('pedir', () => {
  beforeEach(() => mock(SecureStore.getItemAsync).mockResolvedValue('chave-guardada'));

  it('rotas /chamadas levam a chave no Authorization', async () => {
    fetchMock.mockReturnValue(resposta({ ok: 1 }));
    expect(await pedir('PUT', '/chamadas/config', { telefone: 'x' })).toEqual({ ok: 1 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.teste/chamadas/config');
    expect(init.headers.authorization).toBe('Bearer chave-guardada');
    expect(init.body).toBe(JSON.stringify({ telefone: 'x' }));
  });

  it('a lista de números não leva chave', async () => {
    fetchMock.mockReturnValue(resposta({ versao: 1, numeros: [] }));
    await pedir('GET', '/numeros-denunciados?desde=0');
    expect(fetchMock.mock.calls[0][1].headers.authorization).toBeUndefined();
  });

  it.each([[404], [500]])('status %i devolve null', async (status) => {
    fetchMock.mockReturnValue(resposta({}, status));
    expect(await pedir('GET', '/chamadas/config')).toBeNull();
  });

  it('erro de rede devolve null', async () => {
    fetchMock.mockRejectedValue(new Error('sem internet'));
    expect(await pedir('GET', '/chamadas/config')).toBeNull();
  });

  it('sem chave de dispositivo, rota /chamadas devolve null sem chamar', async () => {
    mock(SecureStore.getItemAsync).mockResolvedValue(null);
    fetchMock.mockRejectedValue(new Error('sem internet'));
    expect(await pedir('GET', '/chamadas/config')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('estoura o tempo em 5 s', async () => {
    jest.useFakeTimers();
    try {
      fetchMock.mockImplementation(() => new Promise(() => undefined));
      const p = pedir('GET', '/numeros-denunciados?desde=0');
      await jest.advanceTimersByTimeAsync(5001);
      expect(await p).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
