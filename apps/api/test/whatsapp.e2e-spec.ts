import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { LIMITE_TEXTO } from '@sapos/regras';
import request from 'supertest';
import { App } from 'supertest/types.js';
import twilio from 'twilio';

import { AppModule } from '../src/app.module.js';
import { CLASSIFICADOR_IA } from '../src/verificacao/classificador-ia.js';
import { ENVIADOR_WHATSAPP } from '../src/whatsapp/enviador-whatsapp.js';
import { RESPOSTA_COMO_USAR, RESPOSTA_MUITO_LONGA } from '../src/whatsapp/formatar.js';

const CASO_BASE =
  'Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã.';
const TOKEN = 'token-de-teste';
const URL_WEBHOOK = 'https://api.teste/whatsapp/webhook';
const REMETENTE = 'whatsapp:+5511900000099';

describe('POST /whatsapp/webhook (e2e)', () => {
  let app: INestApplication<App>;
  const enviar = vi.fn().mockResolvedValue(undefined);
  const classificar = vi.fn().mockResolvedValue({ veredito: 'sem_certeza', frase: 'Pergunte para a família.', motivos: [] });

  beforeAll(async () => {
    process.env.TWILIO_AUTH_TOKEN = TOKEN;
    process.env.TWILIO_WEBHOOK_URL = URL_WEBHOOK;
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENVIADOR_WHATSAPP)
      .useValue({ enviar })
      .overrideProvider(CLASSIFICADOR_IA)
      .useValue({ classificar })
      .compile();
    app = modulo.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => vi.clearAllMocks());

  function mandar(corpo: Record<string, string>, assinatura = twilio.getExpectedTwilioSignature(TOKEN, URL_WEBHOOK, corpo)) {
    return request(app.getHttpServer())
      .post('/whatsapp/webhook')
      .set('X-Twilio-Signature', assinatura)
      .type('form')
      .send(corpo);
  }

  it('assinatura inválida dá 403 e não envia nada', async () => {
    await mandar({ From: REMETENTE, Body: CASO_BASE }, 'assinatura-falsa').expect(403);
    await new Promise((r) => setTimeout(r, 50));
    expect(enviar).not.toHaveBeenCalled();
  });

  it('caso-base: responde 200 e depois manda o veredito', async () => {
    await mandar({ From: REMETENTE, Body: CASO_BASE }).expect(200);
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    const [para, texto] = enviar.mock.calls[0];
    expect(para).toBe(REMETENTE);
    expect(texto.startsWith('Pare. É golpe.')).toBe(true);
  });

  it.each(['join palavra-teste', 'oi', ''])('"%s" recebe as instruções, sem chamar a IA', async (Body) => {
    await mandar({ From: REMETENTE, Body }).expect(200);
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledWith(REMETENTE, RESPOSTA_COMO_USAR));
    expect(classificar).not.toHaveBeenCalled();
  });

  it('mensagem gigante recebe o aviso de tamanho', async () => {
    await mandar({ From: REMETENTE, Body: 'a'.repeat(LIMITE_TEXTO + 1) }).expect(200);
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledWith(REMETENTE, RESPOSTA_MUITO_LONGA));
    expect(classificar).not.toHaveBeenCalled();
  });
});
