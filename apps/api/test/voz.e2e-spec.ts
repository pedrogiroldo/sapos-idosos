import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import twilio from 'twilio';
import WebSocket from 'ws';

import { AppModule } from '../src/app.module.js';
import { ChamadasService } from '../src/chamadas/chamadas.service.js';
import { TELEFONIA } from '../src/chamadas/tipos.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { type Atendente, ATENDENTE, type RespostaAtendente } from '../src/voz/atendente.js';
import { VOZ_TEMPOS } from '../src/voz/voz.gateway.js';
import { criarDispositivo, doTeste, limparChamadas } from './apoio-chamadas.js';

const TOKEN = 'token-de-teste';
const URL_PUBLICA = 'https://api.exemplo.test';
const APRESENTACAO =
  'Oi, aqui é a assistente virtual da dona Maria. Eu sou um programa de computador e atendo as ligações dela. Quem fala e o que deseja?';
const BARRAR = 'Não posso passar esta ligação. Se for importante, fale com a família dela.';

type Mensagem = { type: string; token?: string; last?: boolean };

// Cliente de teste: guarda as mensagens que chegam e deixa esperar a próxima.
function abrir(url: string) {
  const ws = new WebSocket(url);
  const recebidas: Mensagem[] = [];
  const esperando: ((m: Mensagem) => void)[] = [];
  ws.on('message', (dado) => {
    const m = JSON.parse((dado as Buffer).toString()) as Mensagem;
    const quem = esperando.shift();
    if (quem) quem(m);
    else recebidas.push(m);
  });
  const fechou = new Promise<void>((resolve) => ws.on('close', () => resolve()));
  return {
    ws,
    fechou,
    aberto: new Promise<void>((resolve, reject) => {
      ws.on('open', () => resolve());
      ws.on('error', reject);
    }),
    proxima: () =>
      new Promise<Mensagem>((resolve, reject) => {
        const pronta = recebidas.shift();
        if (pronta) return resolve(pronta);
        const t = setTimeout(() => reject(new Error('Nenhuma mensagem chegou.')), 3000);
        esperando.push((m) => {
          clearTimeout(t);
          resolve(m);
        });
      }),
    enviar: (m: object) => ws.send(JSON.stringify(m)),
  };
}

async function ate<T>(ler: () => Promise<T>, quer: (v: T) => boolean): Promise<T> {
  for (let i = 0; i < 60; i++) {
    const v = await ler();
    if (quer(v)) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('A condição não chegou a valer.');
}

describe('voz (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let urlWs: string;
  let a: { id: string; chave: string };
  let respostas: RespostaAtendente[];
  const aoAbrir: ReturnType<typeof abrir>[] = [];
  const atendente: Atendente = {
    responder: async () => respostas.shift() ?? { decisao: 'sem_certeza' },
  };

  const com = () => ({ Authorization: `Bearer ${a.chave}` });
  const assinar = (caminho: string, corpo: Record<string, string> = {}) =>
    twilio.getExpectedTwilioSignature(TOKEN, `${URL_PUBLICA}${caminho}`, corpo);
  const ver = async (id: string) =>
    (await request(app.getHttpServer()).get(`/chamadas/${id}`).set(com()).expect(200)).body as {
      estado: string;
      decisao?: string;
      frase?: string;
    };
  async function nova(): Promise<string> {
    await request(app.getHttpServer())
      .put('/chamadas/config')
      .set(com())
      .send({ telefone: '(11) 90000-0001', tratamento: 'dona Maria', ativa: true })
      .expect(200);
    return (await request(app.getHttpServer()).post('/chamadas').set(com()).send({}).expect(201)).body.id as string;
  }
  async function conectar(id: string) {
    const cliente = abrir(urlWs);
    aoAbrir.push(cliente);
    await cliente.aberto;
    cliente.enviar({ type: 'setup', callSid: 'CA_FALSO_1', customParameters: { chamada: id } });
    await ate(() => ver(id), (c) => c.estado === 'conectada');
    return cliente;
  }
  const mesclar = (id: string) => request(app.getHttpServer()).post(`/chamadas/${id}/mesclada`).set(com()).expect(204);

  beforeAll(async () => {
    process.env.ASSISTENTE_ENTRADA = 'receber';
    process.env.TWILIO_AUTH_TOKEN = TOKEN;
    process.env.URL_PUBLICA = URL_PUBLICA;
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TELEFONIA)
      .useValue({ ligar: async () => ({ sid: 'CA_FALSO_1' }), desligar: async () => undefined })
      .overrideProvider(ATENDENTE)
      .useValue(atendente)
      .overrideProvider(VOZ_TEMPOS)
      .useValue({ limiteMs: 600, esperaFimMs: 80 })
      .compile();
    app = modulo.createNestApplication<INestApplication<App>>();
    await app.listen(0);
    urlWs = `ws://127.0.0.1:${((app.getHttpServer() as unknown as Server).address() as AddressInfo).port}/voz/ws`;
    prisma = app.get(PrismaService);
    await limparChamadas(prisma);
    a = await criarDispositivo(app);
  });

  afterAll(async () => {
    await limparChamadas(prisma);
    await app.close();
  });

  beforeEach(async () => {
    respostas = [];
    await prisma.eventoChamada.deleteMany({ where: doTeste() });
    await prisma.chamadaAssistida.deleteMany({ where: doTeste() });
    await prisma.configChamadas.deleteMany({ where: doTeste() });
  });

  // Deixa o servidor terminar de tratar o fechamento antes de o próximo teste apagar as tabelas.
  afterEach(async () => {
    const abertos = aoAbrir.splice(0);
    for (const c of abertos) c.ws.terminate();
    await Promise.all(abertos.map((c) => c.fechou));
    await new Promise((r) => setTimeout(r, 100));
  });

  describe('POST /voz/twiml-teste', () => {
    it('sem assinatura dá 403', async () => {
      await request(app.getHttpServer()).post('/voz/twiml-teste').type('form').send({}).expect(403);
    });

    it('com assinatura válida só diz a frase e espera, sem ConversationRelay', async () => {
      const r = await request(app.getHttpServer())
        .post('/voz/twiml-teste')
        .set('X-Twilio-Signature', assinar('/voz/twiml-teste'))
        .type('form')
        .send({})
        .expect(200);
      expect(r.headers['content-type']).toMatch(/text\/xml/);
      expect(r.text).toContain('<Say language="pt-BR">Teste da assistente.</Say><Pause length="20"/>');
      expect(r.text).not.toContain('ConversationRelay');
    });
  });

  describe('POST /voz/twiml', () => {
    it('sem assinatura dá 403', async () => {
      await request(app.getHttpServer()).post('/voz/twiml?chamada=x').type('form').send({}).expect(403);
    });

    it('com assinatura inválida dá 403', async () => {
      await request(app.getHttpServer())
        .post('/voz/twiml?chamada=x')
        .set('X-Twilio-Signature', 'invalida')
        .type('form')
        .send({})
        .expect(403);
    });

    it('com assinatura válida liga a chamada ao ConversationRelay', async () => {
      const id = await nova();
      const caminho = `/voz/twiml?chamada=${id}`;
      const corpo = { CallSid: 'CA_FALSO_1' };
      const r = await request(app.getHttpServer())
        .post(caminho)
        .set('X-Twilio-Signature', assinar(caminho, corpo))
        .type('form')
        .send(corpo)
        .expect(200);
      expect(r.headers['content-type']).toMatch(/text\/xml/);
      expect(r.text).toContain('<ConversationRelay');
      expect(r.text).toContain('language="pt-BR"');
      expect(r.text).toContain('url="wss://api.exemplo.test/voz/ws"');
      expect(r.text).toContain(`<Parameter name="chamada" value="${id}"`);
      expect(r.text).toContain(`action="${URL_PUBLICA}/voz/fim"`);
      expect(r.text).not.toContain('welcomeGreeting');
    });

    it('voz e provedores vêm do ambiente, só quando definidos', async () => {
      const antes = { ...process.env };
      try {
        const id = await nova();
        const caminho = `/voz/twiml?chamada=${id}`;
        const corpo = { CallSid: 'CA_FALSO_VOZ' };
        const pedir = () =>
          request(app.getHttpServer())
            .post(caminho)
            .set('X-Twilio-Signature', assinar(caminho, corpo))
            .type('form')
            .send(corpo)
            .expect(200);
        delete process.env.VOZ_TTS_PROVIDER;
        delete process.env.VOZ_TTS_VOICE;
        delete process.env.VOZ_STT_PROVIDER;
        const sem = await pedir();
        expect(sem.text).not.toContain('ttsProvider');
        expect(sem.text).not.toContain('voice=');
        expect(sem.text).not.toContain('transcriptionProvider');
        process.env.VOZ_TTS_PROVIDER = 'Google';
        process.env.VOZ_TTS_VOICE = 'pt-BR-Chirp3-HD-Aoede';
        process.env.VOZ_STT_PROVIDER = 'Deepgram';
        const com = await pedir();
        expect(com.text).toContain('ttsProvider="Google"');
        expect(com.text).toContain('voice="pt-BR-Chirp3-HD-Aoede"');
        expect(com.text).toContain('transcriptionProvider="Deepgram"');
      } finally {
        for (const k of ['VOZ_TTS_PROVIDER', 'VOZ_TTS_VOICE', 'VOZ_STT_PROVIDER']) {
          if (antes[k] === undefined) delete process.env[k];
          else process.env[k] = antes[k];
        }
      }
    });

    it('chamada inexistente desliga', async () => {
      const caminho = '/voz/twiml?chamada=nao-existe';
      const r = await request(app.getHttpServer())
        .post(caminho)
        .set('X-Twilio-Signature', assinar(caminho))
        .type('form')
        .send({})
        .expect(200);
      expect(r.text).toContain('<Hangup/>');
      expect(r.text).not.toContain('ConversationRelay');
    });
  });

  describe('POST /voz/entrada (o celular do idoso ligou para a assistente)', () => {
    // A operadora entrega o From como +55DDNNNNNNNNN; a config é '(11) 90000-0001'.
    const FROM = '+5511900000001';
    const entrar = (corpo: Record<string, string>) =>
      request(app.getHttpServer())
        .post('/voz/entrada')
        .set('X-Twilio-Signature', assinar('/voz/entrada', corpo))
        .type('form')
        .send(corpo);
    beforeEach(() => {
      process.env.ASSISTENTE_ENTRADA = 'ligar';
    });
    afterEach(() => {
      process.env.ASSISTENTE_ENTRADA = 'receber';
    });

    it('sem assinatura ou com assinatura inválida dá 403', async () => {
      await request(app.getHttpServer()).post('/voz/entrada').type('form').send({ From: FROM }).expect(403);
      await request(app.getHttpServer())
        .post('/voz/entrada')
        .set('X-Twilio-Signature', 'invalida')
        .type('form')
        .send({ From: FROM })
        .expect(403);
    });

    it('From casa com a config e há chamada pedida: o mesmo TwiML do ConversationRelay e grava o CallSid', async () => {
      const id = await nova();
      const r = await entrar({ From: FROM, CallSid: 'CA_ENTRADA_1' }).expect(200);
      expect(r.headers['content-type']).toMatch(/text\/xml/);
      expect(r.text).toContain('<ConversationRelay');
      expect(r.text).toContain('url="wss://api.exemplo.test/voz/ws"');
      expect(r.text).toContain(`<Parameter name="chamada" value="${id}"`);
      expect(r.text).toContain(`action="${URL_PUBLICA}/voz/fim"`);
      const chamada = await prisma.chamadaAssistida.findUniqueOrThrow({ where: { id } });
      expect(chamada.sidTwilio).toBe('CA_ENTRADA_1');
    });

    it('From sem o 9 extra e sem +55 também casa', async () => {
      const id = await nova();
      const r = await entrar({ From: '1100000001', CallSid: 'CA_ENTRADA_2' }).expect(200);
      expect(r.text).toContain(`<Parameter name="chamada" value="${id}"`);
    });

    it('depois, o /voz/status encerra a chamada pelo CallSid da entrada', async () => {
      const id = await nova();
      await entrar({ From: FROM, CallSid: 'CA_ENTRADA_3' }).expect(200);
      const corpo = { CallSid: 'CA_ENTRADA_3', CallStatus: 'completed' };
      await request(app.getHttpServer())
        .post('/voz/status')
        .set('X-Twilio-Signature', assinar('/voz/status', corpo))
        .type('form')
        .send(corpo)
        .expect(204);
      expect((await ver(id)).estado).toBe('encerrada');
    });

    it('From que não é de nenhum idoso: diz que não há nada e desliga', async () => {
      await nova();
      const r = await entrar({ From: '+5511900000002', CallSid: 'CA_ENTRADA_4' }).expect(200);
      expect(r.text).toContain(
        '<Say language="pt-BR">Este número é da assistente de proteção. Não há nada para atender agora.</Say><Hangup/>',
      );
      expect(r.text).not.toContain('ConversationRelay');
    });

    it('sem chamada pedida: diz que não há nada e desliga', async () => {
      await request(app.getHttpServer())
        .put('/chamadas/config')
        .set(com())
        .send({ telefone: '(11) 90000-0001', tratamento: 'dona Maria', ativa: true })
        .expect(200);
      const r = await entrar({ From: FROM, CallSid: 'CA_ENTRADA_5' }).expect(200);
      expect(r.text).toContain('Não há nada para atender agora.');
      expect(r.text).toContain('<Hangup/>');
    });

    it('chamada pedida há mais de 60 s não vale', async () => {
      const id = await nova();
      await prisma.chamadaAssistida.update({ where: { id }, data: { criadaEm: new Date(Date.now() - 2 * 60_000) } });
      const r = await entrar({ From: FROM, CallSid: 'CA_ENTRADA_6' }).expect(200);
      expect(r.text).toContain('Não há nada para atender agora.');
      expect((await prisma.chamadaAssistida.findUniqueOrThrow({ where: { id } })).sidTwilio).toBeNull();
    });

    it('chamada que já não está "pedida" não vale', async () => {
      const id = await nova();
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com()).send({ resultado: 'desistiu' }).expect(204);
      const r = await entrar({ From: FROM, CallSid: 'CA_ENTRADA_7' }).expect(200);
      expect(r.text).toContain('Não há nada para atender agora.');
    });

    it('várias pedidas: vale a mais recente e as mais antigas expiram, sem eventos', async () => {
      const velha = await nova();
      await prisma.chamadaAssistida.update({ where: { id: velha }, data: { criadaEm: new Date(Date.now() - 30_000) } });
      const recente = await nova();
      const r = await entrar({ From: FROM, CallSid: 'CA_ENTRADA_8' }).expect(200);
      expect(r.text).toContain(`<Parameter name="chamada" value="${recente}"`);
      expect((await ver(recente)).estado).toBe('pedida');
      const antiga = await prisma.chamadaAssistida.findUniqueOrThrow({ where: { id: velha } });
      expect(antiga.estado).toBe('encerrada');
      expect(antiga.encerradaEm).not.toBeNull();
      expect(await prisma.eventoChamada.count({ where: { dispositivoId: a.id } })).toBe(0);
    });
  });

  describe('POST /voz/fim e /voz/status', () => {
    it('fim desliga', async () => {
      const r = await request(app.getHttpServer())
        .post('/voz/fim')
        .set('X-Twilio-Signature', assinar('/voz/fim'))
        .type('form')
        .send({})
        .expect(200);
      expect(r.text).toContain('<Hangup/>');
      await request(app.getHttpServer()).post('/voz/fim').type('form').send({}).expect(403);
    });

    it('status de ligação terminada encerra a chamada pelo sid', async () => {
      const id = await nova();
      const corpo = { CallSid: 'CA_FALSO_1', CallStatus: 'completed' };
      await request(app.getHttpServer()).post('/voz/status').type('form').send(corpo).expect(403);
      await request(app.getHttpServer())
        .post('/voz/status')
        .set('X-Twilio-Signature', assinar('/voz/status', corpo))
        .type('form')
        .send(corpo)
        .expect(204);
      expect((await ver(id)).estado).toBe('encerrada');
    });

    it('status "in-progress" não encerra', async () => {
      const id = await nova();
      const corpo = { CallSid: 'CA_FALSO_1', CallStatus: 'in-progress' };
      await request(app.getHttpServer())
        .post('/voz/status')
        .set('X-Twilio-Signature', assinar('/voz/status', corpo))
        .type('form')
        .send(corpo)
        .expect(204);
      expect((await ver(id)).estado).toBe('pedida');
    });
  });

  describe('WS /voz/ws', () => {
    it('setup com chamada válida marca a chamada como conectada', async () => {
      const id = await nova();
      await conectar(id);
      expect((await ver(id)).estado).toBe('conectada');
    });

    it('setup com chamada inexistente fecha a conexão', async () => {
      const cliente = abrir(urlWs);
      aoAbrir.push(cliente);
      await cliente.aberto;
      cliente.enviar({ type: 'setup', customParameters: { chamada: 'nao-existe' } });
      await cliente.fechou;
    });

    it('setup de chamada que já passou de "pedida" fecha a conexão', async () => {
      const id = await nova();
      await prisma.chamadaAssistida.update({ where: { id }, data: { estado: 'encerrada' } });
      const cliente = abrir(urlWs);
      aoAbrir.push(cliente);
      await cliente.aberto;
      cliente.enviar({ type: 'setup', customParameters: { chamada: id } });
      await cliente.fechou;
      expect((await ver(id)).estado).toBe('encerrada');
    });

    it('mesclada antes do setup: o setup é aceito e a apresentação sai', async () => {
      const id = await nova();
      await mesclar(id);
      const cliente = abrir(urlWs);
      aoAbrir.push(cliente);
      await cliente.aberto;
      cliente.enviar({ type: 'setup', customParameters: { chamada: id } });
      expect(await cliente.proxima()).toEqual({ type: 'text', token: APRESENTACAO, last: true });
      expect((await ver(id)).estado).toBe('conversando');
      respostas.push({ decisao: 'legitimo', frase: 'Ana quer falar.' });
      cliente.enviar({ type: 'prompt', voicePrompt: 'sou a Ana', last: true });
      expect((await cliente.proxima()).token).toBe('Um momento, vou chamar.');
    });

    it('mensagem que não é JSON é ignorada', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      cliente.ws.send('isto não é json');
      await mesclar(id);
      expect((await cliente.proxima()).token).toBe(APRESENTACAO);
    });

    it('depois de mesclada apresenta; golpe barra, decide e encerra a ligação', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      await mesclar(id);
      expect(await cliente.proxima()).toEqual({ type: 'text', token: APRESENTACAO, last: true });

      respostas.push({ decisao: 'golpe', frase: 'Pede o código do banco.' });
      cliente.enviar({ type: 'prompt', voicePrompt: 'preciso do seu código', lang: 'pt-BR', last: true });
      expect(await cliente.proxima()).toEqual({ type: 'text', token: BARRAR, last: true });
      const falouEm = Date.now();
      expect(await ate(() => ver(id), (c) => c.estado === 'decidida')).toEqual({
        estado: 'decidida',
        decisao: 'golpe',
        frase: 'Pede o código do banco.',
      });
      expect((await cliente.proxima()).type).toBe('end');
      expect(Date.now() - falouEm).toBeGreaterThanOrEqual(70);
    });

    it('golpe encerra a ligação mesmo se o banco falhar ao registrar a decisão', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      await mesclar(id);
      await cliente.proxima();
      const registrar = vi.spyOn(app.get(ChamadasService), 'registrarDecisao').mockRejectedValueOnce(new Error('banco fora'));
      const erro = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      respostas.push({ decisao: 'golpe', frase: 'Pede o código do banco.' });
      cliente.enviar({ type: 'prompt', voicePrompt: 'preciso do seu código', last: true });
      expect((await cliente.proxima()).token).toBe(BARRAR);
      expect((await cliente.proxima()).type).toBe('end');
      expect(erro).toHaveBeenCalledWith('Não registrou a decisão: Error');
      registrar.mockRestore();
      erro.mockRestore();
    });

    it('prompt parcial (last: false) é ignorado', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      await mesclar(id);
      await cliente.proxima();
      respostas.push({ decisao: 'legitimo', frase: 'Ana quer falar.' });
      cliente.enviar({ type: 'prompt', voicePrompt: 'al', last: false });
      cliente.enviar({ type: 'prompt', voicePrompt: 'alô', last: true });
      expect(await cliente.proxima()).toEqual({ type: 'text', token: 'Um momento, vou chamar.', last: true });
    });

    it('legítimo: pede um momento e registra a decisão; o resultado "atendeu" encerra', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      await mesclar(id);
      await cliente.proxima();
      respostas.push({ decisao: 'legitimo', frase: 'Ana, da clínica, quer confirmar sua consulta.' });
      cliente.enviar({ type: 'prompt', voicePrompt: 'sou a Ana da clínica', last: true });
      expect((await cliente.proxima()).token).toBe('Um momento, vou chamar.');
      expect((await ate(() => ver(id), (c) => c.estado === 'decidida')).decisao).toBe('legitimo');
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com()).send({ resultado: 'atendeu' }).expect(204);
      expect((await cliente.proxima()).type).toBe('end');
    });

    it('resultado "recusou" avisa quem ligou e encerra', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      await mesclar(id);
      await cliente.proxima();
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com()).send({ resultado: 'recusou' }).expect(204);
      expect((await cliente.proxima()).token).toBe('Ela não pode atender agora. Tente mais tarde.');
      expect((await cliente.proxima()).type).toBe('end');
    });

    it('depois do limite da conversa decide "sem certeza"', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      await mesclar(id);
      await cliente.proxima();
      expect((await cliente.proxima()).token).toBe('Um momento, vou chamar.');
      const c = await ate(() => ver(id), (x) => x.estado === 'decidida');
      expect(c).toMatchObject({ decisao: 'sem_certeza', frase: 'Não deu para saber quem é.' });
    });

    it('mensagem "error" antes de decidir registra "sem certeza"', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      cliente.enviar({ type: 'error', description: 'falhou' });
      const c = await ate(() => ver(id), (x) => x.estado === 'decidida');
      expect(c.decisao).toBe('sem_certeza');
    });

    it('conexão fechada antes de decidir registra "sem certeza"', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      cliente.ws.close();
      const c = await ate(() => ver(id), (x) => x.estado === 'decidida');
      expect(c.decisao).toBe('sem_certeza');
    });

    it('conexão fechada depois de a chamada encerrar não reabre a chamada', async () => {
      const id = await nova();
      const cliente = await conectar(id);
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com()).send({ resultado: 'desistiu' }).expect(204);
      cliente.ws.close();
      await cliente.fechou;
      await new Promise((r) => setTimeout(r, 150));
      expect((await ver(id)).estado).toBe('encerrada');
    });
  });
});
