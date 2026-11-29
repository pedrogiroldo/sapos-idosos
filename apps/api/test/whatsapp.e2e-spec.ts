import { createHmac } from 'node:crypto';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { LIMITE_TEXTO } from '@sapos/regras';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { CLASSIFICADOR_IA } from '../src/verificacao/classificador-ia.js';
import { ENVIADOR_WHATSAPP } from '../src/whatsapp/enviador-whatsapp.js';
import { RESPOSTA_COMO_USAR, RESPOSTA_MUITO_LONGA } from '../src/whatsapp/formatar.js';

const CASO_BASE =
  'Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã.';
const CHAVE = 'chave-hmac-teste';
const REMETENTE = '5511900000099@c.us';

function evento(payload: Record<string, unknown>, event = 'message') {
  return { event, session: 'default', payload: { from: REMETENTE, fromMe: false, ...payload } };
}

describe('POST /whatsapp/webhook (e2e)', () => {
  let app: INestApplication<App>;
  const enviar = vi.fn().mockResolvedValue(undefined);
  const classificar = vi.fn().mockResolvedValue({ veredito: 'sem_certeza', frase: 'Pergunte para a família.', motivos: [] });

  beforeAll(async () => {
    process.env.WAHA_HMAC_KEY = CHAVE;
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENVIADOR_WHATSAPP)
      .useValue({ enviar })
      .overrideProvider(CLASSIFICADOR_IA)
      .useValue({ classificar })
      .compile();
    app = modulo.createNestApplication({ rawBody: true });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => vi.clearAllMocks());

  function mandar(corpo: object, assinatura?: string) {
    const json = JSON.stringify(corpo);
    return request(app.getHttpServer())
      .post('/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Hmac', assinatura ?? createHmac('sha512', CHAVE).update(json).digest('hex'))
      .send(json);
  }

  const semEnvio = async () => {
    await new Promise((r) => setTimeout(r, 50));
    expect(enviar).not.toHaveBeenCalled();
  };

  it('assinatura inválida dá 403 e não envia nada', async () => {
    await mandar(evento({ body: CASO_BASE }), 'f'.repeat(128)).expect(403);
    await semEnvio();
  });

  it('caso-base: responde 200 e depois manda o veredito', async () => {
    await mandar(evento({ body: CASO_BASE })).expect(200);
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    const [para, texto] = enviar.mock.calls[0];
    expect(para).toBe(REMETENTE);
    expect(texto.startsWith('Pare. É golpe.')).toBe(true);
  });

  it.each(['join palavra-teste', 'oi', ''])('"%s" recebe as instruções, sem chamar a IA', async (body) => {
    await mandar(evento({ body })).expect(200);
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledWith(REMETENTE, RESPOSTA_COMO_USAR));
    expect(classificar).not.toHaveBeenCalled();
  });

  it('mensagem sem texto (foto) recebe a instrução de uso', async () => {
    await mandar(evento({ hasMedia: true })).expect(200);
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledWith(REMETENTE, RESPOSTA_COMO_USAR));
  });

  it('mensagem gigante recebe o aviso de tamanho', async () => {
    await mandar(evento({ body: 'a'.repeat(LIMITE_TEXTO + 1) })).expect(200);
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledWith(REMETENTE, RESPOSTA_MUITO_LONGA));
    expect(classificar).not.toHaveBeenCalled();
  });

  it.each([
    ['mensagem do próprio número', evento({ body: CASO_BASE, fromMe: true })],
    ['grupo', evento({ body: CASO_BASE, from: '1203630000@g.us' })],
    ['status', evento({ body: CASO_BASE, from: 'status@broadcast' })],
    ['canal', evento({ body: CASO_BASE, from: '1203630000@newsletter' })],
    ['outro evento', evento({ body: CASO_BASE }, 'message.ack')],
  ])('ignora %s', async (_nome, corpo) => {
    await mandar(corpo).expect(200);
    await semEnvio();
  });

  it('corpo assinado sem payload dá 200 e não envia nada', async () => {
    await mandar({ event: 'message' }).expect(200);
    await semEnvio();
  });
});
