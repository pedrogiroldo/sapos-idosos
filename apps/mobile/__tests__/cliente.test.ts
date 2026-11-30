import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { aoMudarToken, api, ErroApi, SemInternet } from '../src/api/cliente';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-secure-store', () => {
  const dados = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => dados.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void dados.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void dados.delete(k)),
    __dados: dados,
  };
});

type Resposta = { status: number; corpo?: unknown; token?: string };
const resposta = ({ status, corpo, token }: Resposta) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (n: string) => (n.toLowerCase() === 'set-auth-token' ? (token ?? null) : null) },
  // Como o fetch de verdade: corpo vazio faz json() estourar.
  json: async () => JSON.parse(corpo === undefined ? '' : JSON.stringify(corpo)),
  text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
});

const fetchMock = jest.fn();
const chamada = (i: number) => {
  const [url, init] = fetchMock.mock.calls[i];
  return { url: String(url), init: init as RequestInit & { headers: Record<string, string> } };
};
const dadosSeguros = (SecureStore as unknown as { __dados: Map<string, string> }).__dados;

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.teste';
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  dadosSeguros.clear();
  await AsyncStorage.clear();
});

describe('cliente da API', () => {
  it('sem sessão, entra anonimamente antes da chamada', async () => {
    fetchMock
      .mockResolvedValueOnce(resposta({ status: 200, corpo: {}, token: 'tok1' }))
      .mockResolvedValueOnce(resposta({ status: 200, corpo: { ok: true } }));
    await expect(api('/acompanhados')).resolves.toEqual({ ok: true });
    expect(chamada(0).url).toBe('http://api.teste/api/auth/sign-in/anonymous');
    expect(chamada(1).url).toBe('http://api.teste/acompanhados');
    expect(chamada(1).init.headers.Authorization).toBe('Bearer tok1');
  });

  it('manda o corpo como JSON', async () => {
    dadosSeguros.set('sessao_token', 'tok');
    fetchMock.mockResolvedValueOnce(resposta({ status: 201, corpo: { id: 'd1' } }));
    await api('/dispositivos', { metodo: 'POST', corpo: { papel: 'idoso' } });
    expect(chamada(0).init.method).toBe('POST');
    expect(JSON.parse(String(chamada(0).init.body))).toEqual({ papel: 'idoso' });
  });

  it('com 401, renova a sessão e repete uma vez', async () => {
    dadosSeguros.set('sessao_token', 'velho');
    fetchMock
      .mockResolvedValueOnce(resposta({ status: 401 }))
      .mockResolvedValueOnce(resposta({ status: 200, corpo: {}, token: 'novo' }))
      .mockResolvedValueOnce(resposta({ status: 200, corpo: [] }));
    await expect(api('/acompanhados')).resolves.toEqual([]);
    expect(chamada(2).init.headers.Authorization).toBe('Bearer novo');
  });

  it('quem ouve a troca de token recebe o novo quando a sessão é renovada', async () => {
    const ouvinte = jest.fn();
    aoMudarToken(ouvinte);
    try {
      dadosSeguros.set('sessao_token', 'velho');
      fetchMock
        .mockResolvedValueOnce(resposta({ status: 401 }))
        .mockResolvedValueOnce(resposta({ status: 200, corpo: {}, token: 'novo' }))
        .mockResolvedValueOnce(resposta({ status: 200, corpo: [] }));
      await api('/acompanhados');
      expect(ouvinte).toHaveBeenCalledTimes(1);
      expect(ouvinte).toHaveBeenCalledWith('novo');
    } finally {
      aoMudarToken(null);
    }
  });

  it('trocar de sessão apaga o pareamento e a configuração guardados (é outro celular para a API)', async () => {
    dadosSeguros.set('sessao_token', 'velho');
    await AsyncStorage.setItem('pareado', 'sim');
    await AsyncStorage.setItem('config_idoso', '{"versao":5}');
    await AsyncStorage.setItem('assistente_na_api', 'sim');
    await AsyncStorage.setItem('assistente_config', '{"telefone":"+5511900000001"}');
    fetchMock
      .mockResolvedValueOnce(resposta({ status: 401 }))
      .mockResolvedValueOnce(resposta({ status: 200, corpo: {}, token: 'novo' }))
      .mockResolvedValueOnce(resposta({ status: 200, corpo: [] }));
    await api('/acompanhados');
    await expect(AsyncStorage.getItem('pareado')).resolves.toBeNull();
    await expect(AsyncStorage.getItem('config_idoso')).resolves.toBeNull();
    // A API nova não tem a config da assistente; o app guarda o que mandou para devolver depois.
    await expect(AsyncStorage.getItem('assistente_na_api')).resolves.toBeNull();
    await expect(AsyncStorage.getItem('assistente_config')).resolves.not.toBeNull();
  });

  it('a primeira sessão não apaga nada', async () => {
    await AsyncStorage.setItem('modo', 'idoso');
    fetchMock
      .mockResolvedValueOnce(resposta({ status: 200, corpo: {}, token: 'tok1' }))
      .mockResolvedValueOnce(resposta({ status: 200, corpo: [] }));
    await api('/acompanhados');
    await expect(AsyncStorage.getItem('modo')).resolves.toBe('idoso');
  });

  it('401 de novo vira ErroApi 401', async () => {
    dadosSeguros.set('sessao_token', 'velho');
    fetchMock
      .mockResolvedValueOnce(resposta({ status: 401 }))
      .mockResolvedValueOnce(resposta({ status: 200, corpo: {}, token: 'novo' }))
      .mockResolvedValueOnce(resposta({ status: 401 }));
    await expect(api('/acompanhados')).rejects.toMatchObject({ status: 401 });
  });

  it('com 409 e modo idoso guardado, registra o dispositivo e repete', async () => {
    dadosSeguros.set('sessao_token', 'tok');
    await AsyncStorage.setItem('modo', 'idoso');
    fetchMock
      .mockResolvedValueOnce(resposta({ status: 409, corpo: { mensagem: 'Escolha o modo primeiro' } }))
      .mockResolvedValueOnce(resposta({ status: 201, corpo: { id: 'd1', papel: 'idoso' } }))
      .mockResolvedValueOnce(resposta({ status: 200, corpo: { codigo: '482915' } }));
    await expect(api('/pareamentos', { metodo: 'POST', corpo: { regra: 'avisar' } })).resolves.toEqual({
      codigo: '482915',
    });
    expect(chamada(1).url).toBe('http://api.teste/dispositivos');
    expect(JSON.parse(String(chamada(1).init.body))).toEqual({ papel: 'idoso' });
  });

  // A troca de modo avisa a API; se esse aviso falhou (sem internet), a API ficou com o papel antigo
  // e toda chamada voltava 403 para sempre (painel em branco). O app só chama rotas do próprio modo.
  it('com 403 e modo guardado, registra o papel do aparelho de novo e repete', async () => {
    dadosSeguros.set('sessao_token', 'tok');
    await AsyncStorage.setItem('modo', 'responsavel');
    fetchMock
      .mockResolvedValueOnce(resposta({ status: 403, corpo: { mensagem: 'Isso é feito no outro celular.' } }))
      .mockResolvedValueOnce(resposta({ status: 201, corpo: { id: 'd1', papel: 'responsavel' } }))
      .mockResolvedValueOnce(resposta({ status: 200, corpo: [] }));
    await expect(api('/acompanhados')).resolves.toEqual([]);
    expect(chamada(1).url).toBe('http://api.teste/dispositivos');
    expect(JSON.parse(String(chamada(1).init.body))).toEqual({ papel: 'responsavel' });
    expect(chamada(2).url).toBe('http://api.teste/acompanhados');
  });

  it('403 de novo depois de registrar vira erro, sem ficar em laço', async () => {
    dadosSeguros.set('sessao_token', 'tok');
    await AsyncStorage.setItem('modo', 'responsavel');
    const proibido = () => resposta({ status: 403, corpo: { mensagem: 'Isso é feito no outro celular.' } });
    fetchMock
      .mockResolvedValueOnce(proibido())
      .mockResolvedValueOnce(resposta({ status: 201, corpo: { id: 'd1', papel: 'responsavel' } }))
      .mockResolvedValueOnce(proibido());
    await expect(api('/acompanhados')).rejects.toMatchObject({ status: 403 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('erro do servidor traz a mensagem dele', async () => {
    dadosSeguros.set('sessao_token', 'tok');
    fetchMock.mockResolvedValueOnce(resposta({ status: 400, corpo: { mensagem: 'Código errado. Confira os 6 números.' } }));
    const erro: unknown = await api("/pareamentos/1/aceitar", { metodo: "POST", corpo: {} }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroApi);
    expect((erro as ErroApi).message).toBe('Código errado. Confira os 6 números.');
  });

  it('falha de rede vira SemInternet', async () => {
    dadosSeguros.set('sessao_token', 'tok');
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(api('/acompanhados')).rejects.toBeInstanceOf(SemInternet);
  });

  it('200 sem corpo devolve undefined (PUT /chamadas/config responde assim)', async () => {
    dadosSeguros.set('sessao_token', 'tok');
    fetchMock.mockResolvedValueOnce(resposta({ status: 200 }));
    await expect(api('/chamadas/config', { metodo: 'PUT', corpo: {} })).resolves.toBeUndefined();
  });

  it('204 devolve undefined', async () => {
    dadosSeguros.set('sessao_token', 'tok');
    fetchMock.mockResolvedValueOnce(resposta({ status: 204 }));
    await expect(api('/acompanhados/x', { metodo: 'DELETE' })).resolves.toBeUndefined();
  });

  it('barra no fim da URL da API não duplica', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'http://api.teste/';
    dadosSeguros.set('sessao_token', 'tok');
    fetchMock.mockResolvedValueOnce(resposta({ status: 200, corpo: [] }));
    await api('/acompanhados');
    expect(chamada(0).url).toBe('http://api.teste/acompanhados');
  });
});
