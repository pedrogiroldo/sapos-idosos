import { definirAssistente, temPapelDiscador } from '../modules/protecao-android';
import { pedir } from '../src/api';
import * as assistente from '../src/assistente';
import { configurarAssistente } from '../src/configurarAssistente';

jest.mock('../modules/protecao-android', () => ({ definirAssistente: jest.fn(), temPapelDiscador: jest.fn() }));
jest.mock('../src/api', () => ({ pedir: jest.fn() }));

const mock = (f: unknown) => f as jest.Mock;
const CONFIG = { telefone: '+5511900000001', tratamento: 'dona Maria', ativa: true, numeroAssistente: '+5511900000099', contaDeTeste: true };

beforeEach(() => {
  jest.clearAllMocks();
  mock(temPapelDiscador).mockReturnValue(true);
  mock(pedir).mockImplementation(async (metodo: string) => (metodo === 'GET' ? CONFIG : {}));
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
  expect(lembrar).toHaveBeenCalledWith({ numeroAssistente: '+5511900000099', contaDeTeste: true });
  expect(definirAssistente).toHaveBeenCalledWith({ ligada: true, numeroAssistente: '+5511900000099', contaDeTeste: true });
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
