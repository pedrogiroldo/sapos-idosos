// src/api.ts é a ponte da assistente (issue #4) com a sessão do modo responsável (issue #5):
// uma identidade só por celular, a do Better Auth.
import { definirConexao } from '../modules/protecao-android';
import { dispositivo, pedir, reiniciarApi } from '../src/api';
import { aoMudarToken, api, ErroApi, SemInternet, tokenDaSessao } from '../src/api/cliente';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('../modules/protecao-android', () => ({ definirConexao: jest.fn() }));
jest.mock('../src/api/cliente', () => {
  const real = jest.requireActual('../src/api/cliente');
  return { ...real, api: jest.fn(), tokenDaSessao: jest.fn(), aoMudarToken: jest.fn() };
});

const mock = (f: unknown) => f as jest.Mock;
// Guardado antes do clearAllMocks: a ponte se inscreve ao carregar.
const aoTrocarToken = mock(aoMudarToken).mock.calls[0]?.[0] as ((token: string) => void) | undefined;

beforeEach(() => {
  jest.clearAllMocks();
  reiniciarApi();
  process.env.EXPO_PUBLIC_API_URL = 'https://api.teste/';
  mock(tokenDaSessao).mockResolvedValue('token-1');
});

describe('dispositivo', () => {
  it('devolve a URL e o token da sessão e avisa o nativo', async () => {
    expect(await dispositivo()).toEqual({ url: 'https://api.teste', chave: 'token-1' });
    expect(definirConexao).toHaveBeenCalledWith('https://api.teste', 'token-1');
  });

  it('token que não mudou não avisa o nativo de novo', async () => {
    await dispositivo();
    await dispositivo();
    expect(definirConexao).toHaveBeenCalledTimes(1);
  });

  it('token renovado avisa o nativo de novo', async () => {
    await dispositivo();
    mock(tokenDaSessao).mockResolvedValue('token-2');
    await dispositivo();
    expect(definirConexao).toHaveBeenLastCalledWith('https://api.teste', 'token-2');
  });

  it('sem URL da API devolve null', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    expect(await dispositivo()).toBeNull();
    expect(tokenDaSessao).not.toHaveBeenCalled();
  });

  it('sem rede devolve null e tenta de novo depois', async () => {
    mock(tokenDaSessao).mockRejectedValueOnce(new SemInternet());
    expect(await dispositivo()).toBeNull();
    expect(await dispositivo()).toEqual({ url: 'https://api.teste', chave: 'token-1' });
  });
});

describe('token renovado', () => {
  it('chega ao nativo na hora, sem esperar um pedido da assistente', () => {
    expect(aoTrocarToken).toBeInstanceOf(Function);
    aoTrocarToken!('token-renovado');
    expect(definirConexao).toHaveBeenCalledWith('https://api.teste', 'token-renovado');
  });
});

describe('pedir', () => {
  it('passa método, caminho e corpo para a porta da API e devolve a resposta', async () => {
    mock(api).mockResolvedValue({ ok: 1 });
    expect(await pedir('PUT', '/chamadas/config', { ativa: true })).toEqual({ ok: 1 });
    expect(api).toHaveBeenCalledWith('/chamadas/config', { metodo: 'PUT', corpo: { ativa: true } });
  });

  it('depois do pedido, avisa o nativo com o token atual (pode ter sido renovado no 401)', async () => {
    mock(api).mockResolvedValue({});
    mock(tokenDaSessao).mockResolvedValue('token-novo');
    await pedir('GET', '/chamadas/config');
    expect(definirConexao).toHaveBeenCalledWith('https://api.teste', 'token-novo');
  });

  it('sucesso sem corpo (PUT /chamadas/config) devolve {}, não null: null é só para erro', async () => {
    mock(api).mockResolvedValue(undefined);
    expect(await pedir('PUT', '/chamadas/config', { ativa: true })).toEqual({});
  });

  it('erro da API devolve null', async () => {
    mock(api).mockRejectedValue(new ErroApi(403, 'Isso é feito no outro celular.'));
    expect(await pedir('GET', '/chamadas/config')).toBeNull();
  });

  it('erro de rede devolve null', async () => {
    mock(api).mockRejectedValue(new SemInternet());
    expect(await pedir('GET', '/numeros-denunciados?desde=0')).toBeNull();
  });

  it('sem URL da API devolve null sem chamar', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    expect(await pedir('GET', '/chamadas/config')).toBeNull();
    expect(api).not.toHaveBeenCalled();
  });

  it('estoura o tempo em 5 s', async () => {
    jest.useFakeTimers();
    try {
      mock(api).mockImplementation(() => new Promise(() => undefined));
      const p = pedir('GET', '/numeros-denunciados?desde=0');
      await jest.advanceTimersByTimeAsync(5001);
      expect(await p).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
