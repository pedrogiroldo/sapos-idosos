import type { ResultadoVerificacao } from '@sapos/regras';

import { analisarMensagens, reiniciarLimiteIa, type Acoes } from '../src/analisarMensagens';

const CASO_BASE =
  'Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã.';
const CONVERSA = 'hash-da-conversa';

const respostaJson = (corpo: unknown) =>
  Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(corpo) } as Response);

const GOLPE_IA: ResultadoVerificacao = {
  veredito: 'golpe',
  tipo: 'outro',
  frase: 'Não responda e peça para alguém da família olhar com você.',
  motivos: ['Pressa para você não pensar'],
  origem: 'ia',
};
const SEM_CERTEZA_IA: ResultadoVerificacao = {
  veredito: 'sem_certeza',
  frase: 'Pergunte para a família.',
  motivos: [],
  origem: 'ia',
};

let relogio = 0;
let esperas: number[] = [];
function acoes(
  fetch?: jest.Mock,
  bloqueou = true,
): Acoes & { bloquear: jest.Mock; registrar: jest.Mock } {
  return {
    bloquear: jest.fn(() => bloqueou),
    registrar: jest.fn(),
    agora: () => relogio,
    // Esperar adianta o relógio de mentira (sem timers de verdade).
    esperar: async (ms: number) => {
      esperas.push(ms);
      relogio += ms;
    },
    fetch,
  };
}
// `chaves`: identidade de cada mensagem do contexto (texto + horário da bolha), vinda do leitor.
const chave = (t: string) => `21:00|${t}`;
const novas = (...m: string[]) => ({ novas: [m[m.length - 1]], contexto: m, chaves: m.map(chave), conversa: CONVERSA });

beforeEach(() => {
  esperas = [];
  process.env.EXPO_PUBLIC_API_URL = 'https://api.teste';
  relogio = 1_000_000;
  reiniciarLimiteIa();
});

test('sem sinal nas novas: não chama fetch nem bloqueia', async () => {
  const fetch = jest.fn();
  const a = acoes(fetch);
  await analisarMensagens(novas('Bom dia, mãe!'), a);
  expect(fetch).not.toHaveBeenCalled();
  expect(a.bloquear).not.toHaveBeenCalled();
});

// Golpe só bloqueia: o idoso não recebe notificação (decisão do João, 30/11).
test('golpe das regras: bloqueia, sem fetch e sem notificação', async () => {
  const fetch = jest.fn();
  const a = acoes(fetch);
  await analisarMensagens(novas(CASO_BASE), a);
  expect(fetch).not.toHaveBeenCalled();
  // A conversa vai junto: depois de liberar, ela tem 5 min de carência no bloqueio.
  expect(a.bloquear).toHaveBeenCalledWith(
    expect.objectContaining({ veredito: 'golpe', origem: 'regras' }),
    [chave(CASO_BASE)],
    CONVERSA,
  );
});

test('golpe dividido em duas mensagens: bloqueia', async () => {
  const a = acoes(jest.fn());
  await analisarMensagens(
    novas('Oi mãe, troquei de número. Salva esse.', 'Consegue fazer um Pix de R$ 1.800 pra mim?'),
    a,
  );
  // O contexto que causou o bloqueio vai junto: o leitor marca essas mensagens como tratadas.
  expect(a.bloquear).toHaveBeenCalledWith(
    expect.anything(),
    ['Oi mãe, troquei de número. Salva esse.', 'Consegue fazer um Pix de R$ 1.800 pra mim?'].map(chave),
    CONVERSA,
  );
});

test('dúvida: o corpo do fetch só tem as mensagens com sinal, mascaradas', async () => {
  const fetch = jest.fn(() => respostaJson(SEM_CERTEZA_IA));
  await analisarMensagens(novas('Bom dia', 'Tudo certo por aí?', 'É urgente, me liga no 11 98888-7777'), acoes(fetch));
  expect(fetch).toHaveBeenCalledTimes(1);
  const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  const texto = JSON.parse(String(init.body)).texto as string;
  expect(texto).toContain('urgente');
  expect(texto).not.toContain('Bom dia');
  expect(texto).not.toContain('Tudo certo');
  expect(texto).not.toContain('98888');
});

// A IA entende gírias e jeitos de falar que o dicionário não cobre: golpe dela também bloqueia
// (pedido do João, 29/11). Ela só é chamada quando a mensagem já passou pelo portão de sinais.
test('golpe da IA: bloqueia', async () => {
  const a = acoes(jest.fn(() => respostaJson(GOLPE_IA)));
  await analisarMensagens(novas('É urgente, responde logo'), a);
  expect(a.bloquear).toHaveBeenCalledWith(GOLPE_IA, [chave('É urgente, responde logo')], CONVERSA);
});

test('sem certeza da IA: não bloqueia', async () => {
  const a = acoes(jest.fn(() => respostaJson(SEM_CERTEZA_IA)));
  await analisarMensagens(novas('É urgente, responde logo'), a);
  expect(a.bloquear).not.toHaveBeenCalled();
});

test('parece seguro da IA: não bloqueia', async () => {
  const a = acoes(
    jest.fn(() => respostaJson({ veredito: 'parece_seguro', frase: 'Parece comum.', motivos: [], origem: 'ia' })),
  );
  await analisarMensagens(novas('É urgente, responde logo'), a);
  expect(a.bloquear).not.toHaveBeenCalled();
});

// Antes a mensagem que chegava dentro dos 10 s era descartada para sempre (code review, 30/11):
// agora espera a vez e vai para a IA.
test('mensagem que chega 5 s depois espera a vez e vai para a IA', async () => {
  const fetch = jest.fn(() => respostaJson(SEM_CERTEZA_IA));
  await analisarMensagens(novas('É urgente, responde logo'), acoes(fetch));
  relogio += 5_000;
  await analisarMensagens(novas('Responde, é urgente!'), acoes(fetch));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(esperas).toEqual([5_000]);
});

test('fila de mais de 15 s na IA: a mensagem fica só com as regras', async () => {
  const fetch = jest.fn(() => respostaJson(SEM_CERTEZA_IA));
  // Três análises ao mesmo tempo reservam 0 s, 10 s e 20 s: a terceira passa do teto de 15 s.
  const agora = relogio;
  await Promise.all([
    analisarMensagens(novas('É urgente, responde logo'), { ...acoes(fetch), agora: () => agora, esperar: async () => undefined }),
    analisarMensagens(novas('Responde, é urgente!'), { ...acoes(fetch), agora: () => agora, esperar: async () => undefined }),
    analisarMensagens(novas('Urgente, me responde agora'), { ...acoes(fetch), agora: () => agora, esperar: async () => undefined }),
  ]);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('falha de rede: resolve sem lançar', async () => {
  const a = acoes(jest.fn(() => Promise.reject(new Error('sem rede'))));
  await expect(analisarMensagens(novas('É urgente, responde logo'), a)).resolves.toBeUndefined();
});

test('falha de uma ação nativa: resolve sem lançar', async () => {
  const a = acoes(jest.fn());
  a.bloquear.mockImplementation(() => {
    throw new Error('módulo nativo indisponível');
  });
  await expect(analisarMensagens(novas(CASO_BASE), a)).resolves.toBeUndefined();
});

describe('evento para a família', () => {
  test('golpe que pausou os apps: registra mensagem_bloqueada só com o tipo e a hora', async () => {
    const a = acoes(jest.fn());
    await analisarMensagens(novas(CASO_BASE), a);
    expect(a.registrar).toHaveBeenCalledTimes(1);
    const evento = a.registrar.mock.calls[0][0];
    expect(evento).toEqual({
      id: expect.any(String),
      tipo: 'mensagem_bloqueada',
      ocorridoEm: new Date(relogio).toISOString(),
      dados: { tipoGolpe: expect.any(String) },
    });
    // Nada da conversa vai para a família.
    expect(JSON.stringify(evento)).not.toContain(CONVERSA);
    expect(JSON.stringify(evento)).not.toContain('Pix');
  });

  test('golpe sem bloqueio (sem código do responsável ou na carência): registra mensagem_avisada', async () => {
    const a = acoes(jest.fn(), false);
    await analisarMensagens(novas(CASO_BASE), a);
    expect(a.registrar).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'mensagem_avisada' }));
  });

  test('golpe da IA sem tipo: vai como "outro"', async () => {
    const a = acoes(jest.fn(() => respostaJson({ ...GOLPE_IA, tipo: undefined })));
    await analisarMensagens(novas('Bom dia', 'É urgente, me liga no 11 98888-7777'), a);
    expect(a.registrar).toHaveBeenCalledWith(expect.objectContaining({ dados: { tipoGolpe: 'outro' } }));
  });

  test('sem golpe: não registra nada', async () => {
    const a = acoes(jest.fn(() => respostaJson(SEM_CERTEZA_IA)));
    await analisarMensagens(novas('É urgente, me liga no 11 98888-7777'), a);
    expect(a.registrar).not.toHaveBeenCalled();
  });
});
