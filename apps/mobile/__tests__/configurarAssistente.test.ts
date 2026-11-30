import { definirAssistente, temPapelDiscador, testarConferencia } from '../modules/protecao-android';
import { pedir } from '../src/api';
import * as assistente from '../src/assistente';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { configurarAssistente, devolverConfigAssistente } from '../src/configurarAssistente';

jest.mock('../modules/protecao-android', () => ({
  definirAssistente: jest.fn(),
  temPapelDiscador: jest.fn(),
  testarConferencia: jest.fn(),
}));
jest.mock('../src/api', () => ({ pedir: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mock = (f: unknown) => f as jest.Mock;
const CONFIG = { telefone: '+5511900000001', tratamento: 'dona Maria', ativa: true, numeroAssistente: '+5511900000099', contaDeTeste: true };

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('modo', 'idoso');
  mock(temPapelDiscador).mockReturnValue(true);
  mock(pedir).mockImplementation(async (metodo: string, caminho: string) =>
    metodo === 'GET' ? CONFIG : caminho === '/chamadas/teste' ? { id: 'teste-1' } : {},
  );
  mock(testarConferencia).mockResolvedValue(true);
});

it('sem o papel de discador: "falta_discador" e nenhuma chamada à API', async () => {
  mock(temPapelDiscador).mockReturnValue(false);
  expect(await configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria' })).toBe('falta_discador');
  expect(pedir).not.toHaveBeenCalled();
});

it('sucesso: envia a configuração ligada e avisa o nativo com o número da assistente', async () => {
  const lembrar = jest.spyOn(assistente, 'lembrarConfig');
  expect(await configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria' })).toBe('ligada');
  expect(pedir).toHaveBeenNthCalledWith(1, 'PUT', '/chamadas/config', {
    telefone: '+5511900000001',
    tratamento: 'dona Maria',
    ativa: true,
  });
  expect(pedir).toHaveBeenNthCalledWith(2, 'GET', '/chamadas/config');
  expect(pedir).toHaveBeenNthCalledWith(3, 'POST', '/chamadas/teste');
  expect(testarConferencia).toHaveBeenCalled();
  expect(pedir).toHaveBeenNthCalledWith(4, 'POST', '/chamadas/teste/teste-1/resultado', { passou: true });
  expect(lembrar).toHaveBeenCalledWith({ numeroAssistente: '+5511900000099', contaDeTeste: true, modoLigar: false, numeroDiscagem: null });
  expect(definirAssistente).toHaveBeenCalledWith({ ligada: true, numeroAssistente: '+5511900000099', contaDeTeste: true, modoLigar: false, numeroDiscagem: null });
});

it('telefone digitado com máscara vira E.164 brasileiro', async () => {
  await configurarAssistente({ telefone: '(11) 90000-0001', tratamento: 'dona Maria' });
  expect(pedir).toHaveBeenNthCalledWith(1, 'PUT', '/chamadas/config', expect.objectContaining({ telefone: '+5511900000001' }));
});

it('PUT falha: "falhou" e a assistente fica desligada', async () => {
  mock(pedir).mockResolvedValue(null);
  expect(await configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria' })).toBe('falhou');
  expect(definirAssistente).toHaveBeenCalledWith(expect.objectContaining({ ligada: false }));
});

it('GET falha: "falhou" e a assistente fica desligada', async () => {
  mock(pedir).mockImplementation(async (metodo: string) => (metodo === 'GET' ? null : {}));
  expect(await configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria' })).toBe('falhou');
  expect(definirAssistente).toHaveBeenCalledWith(expect.objectContaining({ ligada: false }));
});

it('config fora do formato: "falhou"', async () => {
  mock(pedir).mockImplementation(async (metodo: string) => (metodo === 'GET' ? { numeroAssistente: 5 } : {}));
  expect(await configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria' })).toBe('falhou');
});

it('API sem número da assistente: "falhou" e desligada', async () => {
  mock(pedir).mockImplementation(async (metodo: string) => (metodo === 'GET' ? { ...CONFIG, numeroAssistente: null } : {}));
  expect(await configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria' })).toBe('falhou');
  expect(definirAssistente).toHaveBeenCalledWith(expect.objectContaining({ ligada: false }));
  expect(definirAssistente).not.toHaveBeenCalledWith(expect.objectContaining({ ligada: true }));
});

it('número da assistente vazio: "falhou"', async () => {
  mock(pedir).mockImplementation(async (metodo: string) => (metodo === 'GET' ? { ...CONFIG, numeroAssistente: '' } : {}));
  expect(await configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria' })).toBe('falhou');
});

it('telefone vazio: "falhou" sem chamar a API', async () => {
  expect(await configurarAssistente({ telefone: '  ', tratamento: 'dona Maria' })).toBe('falhou');
  expect(pedir).not.toHaveBeenCalled();
});

describe('teste de conferência da instalação', () => {
  const ligar = () => configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria' });

  it('o nativo conhece o número da assistente antes do teste, ainda desligada', async () => {
    mock(testarConferencia).mockImplementation(async () => {
      expect(definirAssistente).toHaveBeenLastCalledWith({ ligada: false, numeroAssistente: '+5511900000099', contaDeTeste: true, modoLigar: false, numeroDiscagem: null });
      return true;
    });
    expect(await ligar()).toBe('ligada');
  });

  it('o chip não junta: "chip_nao_permite", desligada, e a API fica sabendo', async () => {
    mock(testarConferencia).mockResolvedValue(false);
    expect(await ligar()).toBe('chip_nao_permite');
    expect(pedir).toHaveBeenCalledWith('POST', '/chamadas/teste/teste-1/resultado', { passou: false });
    expect(definirAssistente).toHaveBeenLastCalledWith({ ligada: false, numeroAssistente: '+5511900000099', contaDeTeste: true, modoLigar: false, numeroDiscagem: null });
    expect(definirAssistente).not.toHaveBeenCalledWith(expect.objectContaining({ ligada: true }));
  });

  it('avisa quando o teste começa (a tela mostra "Testando…")', async () => {
    const aoTestar = jest.fn();
    mock(testarConferencia).mockImplementation(async () => {
      expect(aoTestar).toHaveBeenCalledTimes(1);
      return true;
    });
    await configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria', aoTestar });
    expect(aoTestar).toHaveBeenCalledTimes(1);
  });

  it('juntou: "ligada"', async () => {
    expect(await ligar()).toBe('ligada');
    expect(definirAssistente).toHaveBeenLastCalledWith({ ligada: true, numeroAssistente: '+5511900000099', contaDeTeste: true, modoLigar: false, numeroDiscagem: null });
  });

  it('POST /chamadas/teste falha: "falhou", desligada e sem teste', async () => {
    mock(pedir).mockImplementation(async (metodo: string, caminho: string) =>
      metodo === 'GET' ? CONFIG : caminho === '/chamadas/teste' ? null : {},
    );
    expect(await ligar()).toBe('falhou');
    expect(testarConferencia).not.toHaveBeenCalled();
    expect(definirAssistente).not.toHaveBeenCalledWith(expect.objectContaining({ ligada: true }));
  });

  it('POST /chamadas/teste sem id: "falhou"', async () => {
    mock(pedir).mockImplementation(async (metodo: string, caminho: string) =>
      metodo === 'GET' ? CONFIG : caminho === '/chamadas/teste' ? {} : {},
    );
    expect(await ligar()).toBe('falhou');
    expect(testarConferencia).not.toHaveBeenCalled();
  });

  it('o teste nativo lança erro (falha nossa, não do chip): "falhou" e desligada', async () => {
    mock(testarConferencia).mockRejectedValue(new Error('módulo'));
    expect(await ligar()).toBe('falhou');
    expect(definirAssistente).toHaveBeenLastCalledWith(expect.objectContaining({ ligada: false }));
    expect(definirAssistente).not.toHaveBeenCalledWith(expect.objectContaining({ ligada: true }));
  });

  it.each([
    ['rejeita', () => Promise.reject(new Error('rede'))],
    ['devolve null', () => Promise.resolve(null)],
  ])('o POST do resultado %s: não muda o desfecho', async (_, falha) => {
    for (const passou of [true, false]) {
      jest.clearAllMocks();
      mock(temPapelDiscador).mockReturnValue(true);
      mock(testarConferencia).mockResolvedValue(passou);
      mock(pedir).mockImplementation(async (metodo: string, caminho: string) => {
        if (caminho.endsWith('/resultado')) return falha();
        return metodo === 'GET' ? CONFIG : caminho === '/chamadas/teste' ? { id: 'teste-1' } : {};
      });
      expect(await ligar()).toBe(passou ? 'ligada' : 'chip_nao_permite');
    }
  });
});

describe('modo ligar (o celular liga para a assistente)', () => {
  const LIGAR = { ...CONFIG, modo: 'ligar', numeroDiscagem: '0015550000099' };
  const ligar = () => configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria' });

  beforeEach(() => {
    mock(pedir).mockImplementation(async (metodo: string) => (metodo === 'GET' ? LIGAR : {}));
  });

  it('pula o auto-teste de conferência e liga a assistente com o modo e o número a discar', async () => {
    const aoTestar = jest.fn();
    expect(await configurarAssistente({ telefone: '+5511900000001', tratamento: 'dona Maria', aoTestar })).toBe('ligada');
    expect(pedir).not.toHaveBeenCalledWith('POST', '/chamadas/teste');
    expect(testarConferencia).not.toHaveBeenCalled();
    expect(aoTestar).not.toHaveBeenCalled();
    expect(definirAssistente).toHaveBeenLastCalledWith({
      ligada: true,
      numeroAssistente: '+5511900000099',
      contaDeTeste: true,
      modoLigar: true,
      numeroDiscagem: '0015550000099',
    });
  });

  it('lembra o modo para o painel ligar e desligar sem perdê-lo', async () => {
    const lembrar = jest.spyOn(assistente, 'lembrarConfig');
    await ligar();
    expect(lembrar).toHaveBeenCalledWith(expect.objectContaining({ modoLigar: true, numeroDiscagem: '0015550000099' }));
  });

  it('sem numeroDiscagem: null (o nativo disca o número da assistente)', async () => {
    mock(pedir).mockImplementation(async (metodo: string) => (metodo === 'GET' ? { ...CONFIG, modo: 'ligar' } : {}));
    expect(await ligar()).toBe('ligada');
    expect(definirAssistente).toHaveBeenLastCalledWith(expect.objectContaining({ modoLigar: true, numeroDiscagem: null }));
  });

  it('modo "receber" ou ausente: o teste de conferência continua', async () => {
    for (const modo of ['receber', undefined]) {
      jest.clearAllMocks();
      mock(temPapelDiscador).mockReturnValue(true);
      mock(testarConferencia).mockResolvedValue(true);
      mock(pedir).mockImplementation(async (metodo: string, caminho: string) =>
        metodo === 'GET' ? { ...CONFIG, modo } : caminho === '/chamadas/teste' ? { id: 'teste-1' } : {},
      );
      expect(await ligar()).toBe('ligada');
      expect(testarConferencia).toHaveBeenCalled();
      expect(definirAssistente).toHaveBeenLastCalledWith(expect.objectContaining({ ligada: true, modoLigar: false }));
    }
  });
});

describe('sessão renovada: a configuração volta para a API', () => {
  const ENVIADA = { telefone: '+5511900000001', tratamento: 'dona Maria', ativa: true };
  const configurar = () => configurarAssistente({ telefone: '(11) 90000-0001', tratamento: ' dona Maria ' });
  // O que src/api/cliente.ts faz num 401: a sessão nova não tem a config.
  const renovarSessao = () => AsyncStorage.removeItem('assistente_na_api');

  it('na mesma sessão não pede nada à API', async () => {
    await configurar();
    mock(pedir).mockClear();
    await devolverConfigAssistente();
    expect(pedir).not.toHaveBeenCalled();
  });

  it('depois da renovação manda de novo o que foi configurado, uma vez só', async () => {
    await configurar();
    await renovarSessao();
    mock(pedir).mockClear();
    await devolverConfigAssistente();
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(pedir).toHaveBeenCalledWith('PUT', '/chamadas/config', ENVIADA);
    await devolverConfigAssistente();
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('sem internet na hora tenta de novo na próxima', async () => {
    await configurar();
    await renovarSessao();
    mock(pedir).mockReset().mockResolvedValueOnce(null).mockResolvedValueOnce({});
    await devolverConfigAssistente();
    await devolverConfigAssistente();
    await devolverConfigAssistente();
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it('nunca configurada: não pede nada', async () => {
    await devolverConfigAssistente();
    expect(pedir).not.toHaveBeenCalled();
  });

  it('a API recusou a configuração: não guarda nada para devolver', async () => {
    mock(pedir).mockResolvedValue(null);
    await configurar();
    await renovarSessao();
    mock(pedir).mockClear();
    await devolverConfigAssistente();
    expect(pedir).not.toHaveBeenCalled();
  });

  it('celular virou da família: não manda (a API recusaria com 403)', async () => {
    await configurar();
    await renovarSessao();
    await AsyncStorage.setItem('modo', 'responsavel');
    mock(pedir).mockClear();
    await devolverConfigAssistente();
    expect(pedir).not.toHaveBeenCalled();
  });
});
