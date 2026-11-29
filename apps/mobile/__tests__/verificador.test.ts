import { LIMITE_TEXTO, type ResultadoVerificacao } from '@sapos/regras';

import { SEM_CERTEZA, verificar } from '../src/verificador';

const CASO_BASE =
  'Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã.';
const DUVIDA_COM_CPF = 'Oi, aqui é a Ana. Meu cpf é 123.456.789-09, me liga';

const RESPOSTA_IA: ResultadoVerificacao = {
  veredito: 'parece_seguro',
  frase: 'Parece uma mensagem comum de alguém conhecido.',
  motivos: ['Não pede dinheiro nem código'],
  origem: 'ia',
};

const respostaJson = (corpo: unknown) =>
  Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(corpo) } as Response);

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = 'https://api.teste';
});

test('golpe pelas regras não chama a API', async () => {
  const fetch = jest.fn();
  const r = await verificar(CASO_BASE, { fetch });
  expect(r.veredito).toBe('golpe');
  expect(r.origem).toBe('regras');
  expect(fetch).not.toHaveBeenCalled();
});

test('dúvida chama a API com o texto mascarado', async () => {
  const fetch = jest.fn(() => respostaJson(RESPOSTA_IA));
  const r = await verificar(DUVIDA_COM_CPF, { fetch });
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe('https://api.teste/verificacoes');
  expect(init.method).toBe('POST');
  expect(String(init.body)).not.toContain('123.456.789-09');
  expect(JSON.parse(String(init.body)).texto).toContain('***');
  expect(r).toEqual(RESPOSTA_IA);
});

test('barra no fim da URL da API não quebra o endereço', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'https://api.teste/';
  const fetch = jest.fn(() => respostaJson(RESPOSTA_IA));
  await verificar(DUVIDA_COM_CPF, { fetch });
  expect((fetch.mock.calls[0] as unknown as [string])[0]).toBe('https://api.teste/verificacoes');
});

test('erro de rede vira SEM_CERTEZA', async () => {
  const fetch = jest.fn(() => Promise.reject(new Error('sem internet')));
  expect(await verificar(DUVIDA_COM_CPF, { fetch })).toEqual(SEM_CERTEZA);
});

test('resposta HTTP de erro vira SEM_CERTEZA', async () => {
  const fetch = jest.fn(() => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) } as Response));
  expect(await verificar(DUVIDA_COM_CPF, { fetch })).toEqual(SEM_CERTEZA);
});

test('resposta fora do schema vira SEM_CERTEZA', async () => {
  const fetch = jest.fn(() => respostaJson({ veredito: 'é seguro' }));
  expect(await verificar(DUVIDA_COM_CPF, { fetch })).toEqual(SEM_CERTEZA);
});

test('tempo esgotado vira SEM_CERTEZA', async () => {
  const fetch = jest.fn(() => new Promise<Response>(() => undefined));
  expect(await verificar(DUVIDA_COM_CPF, { fetch, tempoMaximoMs: 50 })).toEqual(SEM_CERTEZA);
});

test('texto acima do limite não vai para a API', async () => {
  const fetch = jest.fn();
  const r = await verificar('a'.repeat(LIMITE_TEXTO + 1), { fetch });
  expect(r).toEqual(SEM_CERTEZA);
  expect(fetch).not.toHaveBeenCalled();
});

test('sem URL da API vira SEM_CERTEZA', async () => {
  delete process.env.EXPO_PUBLIC_API_URL;
  const fetch = jest.fn();
  expect(await verificar(DUVIDA_COM_CPF, { fetch })).toEqual(SEM_CERTEZA);
  expect(fetch).not.toHaveBeenCalled();
});
