import { gravarBase, versaoBase } from '../modules/protecao-android';
import { pedir } from '../src/api';
import { devolverConfigAssistente } from '../src/configurarAssistente';
import { sincronizarBase, sincronizarComIntervalo } from '../src/sincronizarBase';

jest.mock('../modules/protecao-android', () => ({ gravarBase: jest.fn(), versaoBase: jest.fn() }));
jest.mock('../src/api', () => ({ pedir: jest.fn(), dispositivo: jest.fn() }));
jest.mock('../src/configurarAssistente', () => ({ devolverConfigAssistente: jest.fn(async () => undefined) }));

const mock = (f: unknown) => f as jest.Mock;
const NUMEROS = [{ numero: '+5511900000001', tipo: 'falso_banco' }];

beforeEach(() => {
  jest.clearAllMocks();
  mock(versaoBase).mockReturnValue(3);
});

describe('sincronizarBase', () => {
  it('pede a versão que o aparelho já tem', async () => {
    mock(pedir).mockResolvedValue({ versao: 3, numeros: [] });
    await sincronizarBase();
    expect(pedir).toHaveBeenCalledWith('GET', '/numeros-denunciados?desde=3');
  });

  it('versão nova: grava a lista e devolve "atualizada"', async () => {
    mock(pedir).mockResolvedValue({ versao: 4, numeros: NUMEROS });
    expect(await sincronizarBase()).toBe('atualizada');
    expect(gravarBase).toHaveBeenCalledWith(NUMEROS, 4);
  });

  it('versão nova com lista vazia: grava mesmo assim', async () => {
    mock(pedir).mockResolvedValue({ versao: 5, numeros: [] });
    expect(await sincronizarBase()).toBe('atualizada');
    expect(gravarBase).toHaveBeenCalledWith([], 5);
  });

  it('mesma versão: "igual" e não grava', async () => {
    mock(pedir).mockResolvedValue({ versao: 3, numeros: [] });
    expect(await sincronizarBase()).toBe('igual');
    expect(gravarBase).not.toHaveBeenCalled();
  });

  it('tipo inventado: "falhou" e não grava', async () => {
    mock(pedir).mockResolvedValue({ versao: 4, numeros: [{ numero: '+5511900000002', tipo: 'inventado' }] });
    expect(await sincronizarBase()).toBe('falhou');
    expect(gravarBase).not.toHaveBeenCalled();
  });

  it('sem resposta da API: "falhou"', async () => {
    mock(pedir).mockResolvedValue(null);
    expect(await sincronizarBase()).toBe('falhou');
    expect(gravarBase).not.toHaveBeenCalled();
  });

  it('erro ao gravar na base nativa: "falhou", sem estourar', async () => {
    mock(pedir).mockResolvedValue({ versao: 4, numeros: NUMEROS });
    mock(gravarBase).mockImplementationOnce(() => {
      throw new Error('disco cheio');
    });
    expect(await sincronizarBase()).toBe('falhou');
  });
});

describe('sincronizarComIntervalo', () => {
  const HORA = 60 * 60 * 1000;

  it('sincroniza no máximo uma vez por hora', async () => {
    mock(pedir).mockResolvedValue({ versao: 3, numeros: [] });
    const t0 = 10_000_000_000;
    await sincronizarComIntervalo(t0);
    await sincronizarComIntervalo(t0 + HORA - 1);
    expect(pedir).toHaveBeenCalledTimes(1);
    await sincronizarComIntervalo(t0 + HORA);
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it('depois de uma falha tenta de novo na próxima volta', async () => {
    mock(pedir).mockResolvedValue(null);
    const t0 = 20_000_000_000;
    await sincronizarComIntervalo(t0);
    await sincronizarComIntervalo(t0 + 1000);
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it('confere a configuração da assistente a cada volta, mesmo dentro da hora, e depois da base', async () => {
    const ordem: string[] = [];
    mock(pedir).mockImplementation(async () => (ordem.push('base'), { versao: 3, numeros: [] }));
    mock(devolverConfigAssistente).mockImplementation(async () => void ordem.push('assistente'));
    const t0 = 30_000_000_000;
    await sincronizarComIntervalo(t0);
    await sincronizarComIntervalo(t0 + 1000);
    expect(ordem).toEqual(['base', 'assistente', 'assistente']);
  });
});
