import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { ATRASO_TESTE_MS, ChamadasService } from '../src/chamadas/chamadas.service.js';
import { TELEFONIA } from '../src/chamadas/tipos.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { novoDispositivo } from './ajuda.js';
import { criarDispositivo, doTeste, limparChamadas } from './apoio-chamadas.js';

const TELEFONE = '+5511900000001';
const ORIGEM = '+5511900000042';
const FRASE = 'Ana, da clínica, quer confirmar sua consulta.';

async function montarApp() {
  let n = 0;
  const ligar = vi.fn().mockImplementation(async () => ({ sid: `CA_FALSO_${++n}` }));
  const desligar = vi.fn().mockResolvedValue(undefined);
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(TELEFONIA)
    .useValue({ ligar, desligar })
    .overrideProvider(ATRASO_TESTE_MS)
    .useValue(0)
    .compile();
  const app = modulo.createNestApplication<INestApplication<App>>();
  await app.init();
  return { app, ligar, desligar };
}

describe('chamadas (e2e)', () => {
  let app: INestApplication<App>;
  let ligar: ReturnType<typeof vi.fn>;
  let servico: ChamadasService;
  let prisma: PrismaService;
  let a: { id: string; chave: string };
  let b: { id: string; chave: string };

  const com = (aparelho: { chave: string }) => ({ Authorization: `Bearer ${aparelho.chave}` });
  const configurar = (aparelho: { chave: string }, corpo = { telefone: '(11) 90000-0001', tratamento: 'Dona Maria', ativa: true }) =>
    request(app.getHttpServer()).put('/chamadas/config').set(com(aparelho)).send(corpo);
  const pedir = (aparelho: { chave: string }, corpo: object = { numeroOrigem: ORIGEM }) =>
    request(app.getHttpServer()).post('/chamadas').set(com(aparelho)).send(corpo);
  const eventos = async (aparelho: { chave: string }) =>
    (await request(app.getHttpServer()).get('/chamadas/eventos').set(com(aparelho)).expect(200)).body as {
      tipo: string;
      numeroOrigem: string | null;
      frase: string | null;
      criadoEm: string;
    }[];

  beforeAll(async () => {
    // O modo antigo (a Twilio liga para o idoso); o modo "ligar" tem o seu bloco.
    process.env.ASSISTENTE_ENTRADA = 'receber';
    // O teto por IP tem teste próprio (chamadas-limite-ip.e2e-spec.ts); aqui todos os pedidos vêm do mesmo IP.
    process.env.LIMITE_CHAMADAS_POR_IP = '1000';
    ({ app, ligar } = await montarApp());
    prisma = app.get(PrismaService);
    servico = app.get(ChamadasService);
    await limparChamadas(prisma);
    a = await criarDispositivo(app);
    b = await criarDispositivo(app);
  });

  afterAll(async () => {
    delete process.env.LIMITE_CHAMADAS_POR_IP;
    await limparChamadas(prisma);
    await app.close();
  });

  beforeEach(async () => {
    ligar.mockClear();
    await prisma.testeInstalacao.deleteMany({ where: doTeste() });
    await prisma.eventoChamada.deleteMany({ where: doTeste() });
    await prisma.chamadaAssistida.deleteMany({ where: doTeste() });
    await prisma.configChamadas.deleteMany({ where: doTeste() });
  });

  describe('sessão do aparelho', () => {
    it('sem Authorization dá 401', async () => {
      await request(app.getHttpServer()).get('/chamadas/config').expect(401);
      await request(app.getHttpServer()).post('/chamadas').send({}).expect(401);
      await request(app.getHttpServer()).get('/chamadas/eventos').expect(401);
    });

    it('token errado dá 401', async () => {
      await request(app.getHttpServer()).get('/chamadas/config').set({ Authorization: 'Bearer errada' }).expect(401);
    });

    it('o celular da família não usa as rotas da assistente', async () => {
      const familia = await novoDispositivo(app, 'responsavel');
      await request(app.getHttpServer()).get('/chamadas/config').set({ Authorization: `Bearer ${familia.token}` }).expect(403);
      await prisma.user.deleteMany({ where: { dispositivo: { id: familia.id } } });
    });

    it('não existe mais registro de chave própria', async () => {
      await request(app.getHttpServer()).post('/chamadas/dispositivos').expect(404);
    });
  });

  describe('config', () => {
    it('PUT normaliza o telefone e GET devolve a config', async () => {
      await configurar(a).expect(200);
      const r = await request(app.getHttpServer()).get('/chamadas/config').set(com(a)).expect(200);
      expect(r.body).toEqual({
        telefone: TELEFONE,
        tratamento: 'Dona Maria',
        ativa: true,
        numeroAssistente: process.env.TWILIO_NUMERO,
        contaDeTeste: process.env.TWILIO_CONTA_DE_TESTE === 'true',
        modo: 'receber',
        numeroDiscagem: process.env.TWILIO_NUMERO,
      });
    });

    it('telefone inválido dá 400', async () => {
      await configurar(a, { telefone: '123', tratamento: 'Dona Maria', ativa: true }).expect(400);
    });

    it('sem config dá 404', async () => {
      await request(app.getHttpServer()).get('/chamadas/config').set(com(a)).expect(404);
    });
  });

  describe('POST /chamadas', () => {
    it('sem config dá 409', async () => {
      await pedir(a).expect(409);
      expect(ligar).not.toHaveBeenCalled();
    });

    it('config inativa dá 409', async () => {
      await configurar(a, { telefone: '11900000001', tratamento: 'Dona Maria', ativa: false }).expect(200);
      await pedir(a).expect(409);
    });

    it('com config liga para o telefone do idoso', async () => {
      await configurar(a).expect(200);
      const r = await pedir(a).expect(201);
      expect(ligar).toHaveBeenCalledWith({ para: TELEFONE, chamadaId: r.body.id });
      const chamada = await prisma.chamadaAssistida.findUniqueOrThrow({ where: { id: r.body.id } });
      expect(chamada).toMatchObject({ estado: 'pedida', numeroOrigem: ORIGEM, sidTwilio: expect.stringMatching(/^CA_FALSO_/) });
    });

    it('numeroOrigem é opcional', async () => {
      await configurar(a).expect(200);
      await pedir(a, {}).expect(201);
    });

    it('a 7ª chamada na mesma hora dá 429', async () => {
      await configurar(b).expect(200);
      for (let i = 0; i < 6; i++) {
        await pedir(b).expect(201);
      }
      await pedir(b).expect(429);
      expect(ligar).toHaveBeenCalledTimes(6);
    });

    it('LIMITE_CHAMADAS_POR_HORA ajusta o limite: com 2, a 3ª chamada dá 429', async () => {
      const antes = process.env.LIMITE_CHAMADAS_POR_HORA;
      process.env.LIMITE_CHAMADAS_POR_HORA = '2';
      try {
        await configurar(b).expect(200);
        await pedir(b).expect(201);
        await pedir(b).expect(201);
        await pedir(b).expect(429);
      } finally {
        if (antes === undefined) delete process.env.LIMITE_CHAMADAS_POR_HORA;
        else process.env.LIMITE_CHAMADAS_POR_HORA = antes;
      }
    });

    it('telefonia que falha dá 502, encerra a chamada e cria o evento "falhou"', async () => {
      await configurar(a).expect(200);
      ligar.mockRejectedValueOnce(new Error('Twilio fora do ar'));
      await pedir(a).expect(502);
      const chamada = await prisma.chamadaAssistida.findFirstOrThrow({ where: { dispositivoId: a.id } });
      expect(chamada).toMatchObject({ estado: 'encerrada', resultado: 'falhou' });
      expect(chamada.encerradaEm).not.toBeNull();
      expect((await eventos(a)).map((e) => e.tipo)).toEqual(['falhou']);
    });
  });

  describe('fluxo da chamada', () => {
    async function nova(aparelho = a) {
      await configurar(aparelho).expect(200);
      const r = await pedir(aparelho).expect(201);
      return r.body.id as string;
    }
    const ver = (id: string, aparelho = a) => request(app.getHttpServer()).get(`/chamadas/${id}`).set(com(aparelho));

    it('chamada de outro aparelho dá 404', async () => {
      const id = await nova();
      await ver(id, b).expect(404);
      await request(app.getHttpServer()).post(`/chamadas/${id}/mesclada`).set(com(b)).expect(404);
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com(b)).send({ resultado: 'atendeu' }).expect(404);
    });

    it('conectada, mesclada, decisão e resultado "atendeu" aprovam a ligação', async () => {
      const id = await nova();
      expect((await ver(id).expect(200)).body).toEqual({ estado: 'pedida' });

      await servico.marcarConectada(id);
      expect((await ver(id).expect(200)).body.estado).toBe('conectada');

      const ganchos: string[] = [];
      servico.on('mesclada', (x: string) => ganchos.push(`mesclada:${x}`));
      servico.on('resultado', (x: string, r: string) => ganchos.push(`resultado:${x}:${r}`));

      await request(app.getHttpServer()).post(`/chamadas/${id}/mesclada`).set(com(a)).expect(204);
      expect((await ver(id).expect(200)).body.estado).toBe('conversando');

      await servico.registrarDecisao(id, 'legitimo', FRASE);
      expect((await ver(id).expect(200)).body).toEqual({ estado: 'decidida', decisao: 'legitimo', frase: FRASE });
      expect(await eventos(a)).toEqual([]);

      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com(a)).send({ resultado: 'atendeu' }).expect(204);
      expect((await ver(id).expect(200)).body.estado).toBe('encerrada');
      expect(await eventos(a)).toMatchObject([{ tipo: 'ligacao_aprovada', numeroOrigem: ORIGEM, frase: FRASE }]);
      expect(ganchos).toEqual([`mesclada:${id}`, `resultado:${id}:atendeu`]);
      servico.removeAllListeners();
    });

    it('decisão "golpe" cria já o evento "golpe_barrado" com o número de origem', async () => {
      const id = await nova();
      await servico.registrarDecisao(id, 'golpe', 'Parece golpe do falso banco.');
      expect(await eventos(a)).toMatchObject([{ tipo: 'golpe_barrado', numeroOrigem: ORIGEM }]);
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com(a)).send({ resultado: 'recusou' }).expect(204);
      expect((await eventos(a)).map((e) => e.tipo)).toEqual(['golpe_barrado']);
    });

    it('resultado "atendeu" sem certeza vira o evento "sem_certeza"', async () => {
      const id = await nova();
      await servico.registrarDecisao(id, 'sem_certeza', 'Não deu para saber.');
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com(a)).send({ resultado: 'atendeu' }).expect(204);
      expect((await eventos(a)).map((e) => e.tipo)).toEqual(['sem_certeza']);
    });

    it('resultado "desistiu" cria o evento "desistiu"', async () => {
      const id = await nova();
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com(a)).send({ resultado: 'desistiu' }).expect(204);
      expect((await eventos(a)).map((e) => e.tipo)).toEqual(['desistiu']);
    });

    it('o aviso da Twilio antes do resultado do app não perde o evento', async () => {
      const id = await nova();
      await servico.registrarDecisao(id, 'legitimo', FRASE);
      const { sidTwilio } = await prisma.chamadaAssistida.findUniqueOrThrow({ where: { id } });
      await servico.encerrarPorTwilio(sidTwilio!);
      const { encerradaEm } = await prisma.chamadaAssistida.findUniqueOrThrow({ where: { id } });
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com(a)).send({ resultado: 'atendeu' }).expect(204);
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com(a)).send({ resultado: 'atendeu' }).expect(204);
      expect((await eventos(a)).map((e) => e.tipo)).toEqual(['ligacao_aprovada']);
      const chamada = await prisma.chamadaAssistida.findUniqueOrThrow({ where: { id } });
      expect(chamada).toMatchObject({ estado: 'encerrada', resultado: 'atendeu' });
      expect(chamada.encerradaEm).toEqual(encerradaEm);
    });

    it('resultado repetido não duplica o evento nem o gancho', async () => {
      const id = await nova();
      const aoResultado = vi.fn();
      servico.on('resultado', aoResultado);
      for (let i = 0; i < 2; i++) {
        await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com(a)).send({ resultado: 'desistiu' }).expect(204);
      }
      servico.removeAllListeners();
      expect((await eventos(a)).map((e) => e.tipo)).toEqual(['desistiu']);
      expect(aoResultado).toHaveBeenCalledTimes(1);
    });

    it('mesclada depois de decidida não faz o estado voltar atrás', async () => {
      const id = await nova();
      await servico.registrarDecisao(id, 'legitimo', FRASE);
      const aoMesclar = vi.fn();
      servico.on('mesclada', aoMesclar);
      await request(app.getHttpServer()).post(`/chamadas/${id}/mesclada`).set(com(a)).expect(204);
      servico.removeAllListeners();
      expect((await ver(id).expect(200)).body.estado).toBe('decidida');
      expect(aoMesclar).not.toHaveBeenCalled();
    });

    it('marcarConectada só sai de "pedida"', async () => {
      const id = await nova();
      await servico.marcarConectada(id);
      expect((await ver(id).expect(200)).body.estado).toBe('conectada');
      await request(app.getHttpServer()).post(`/chamadas/${id}/mesclada`).set(com(a)).expect(204);
      await servico.marcarConectada(id);
      expect((await ver(id).expect(200)).body.estado).toBe('conversando');
    });

    it('resultado inválido dá 400', async () => {
      const id = await nova();
      await request(app.getHttpServer()).post(`/chamadas/${id}/resultado`).set(com(a)).send({ resultado: 'xis' }).expect(400);
    });

    it('buscarParaVoz devolve o tratamento; encerrarPorTwilio encerra pelo sid', async () => {
      const id = await nova();
      expect(await servico.buscarParaVoz(id)).toEqual({ id, dispositivoId: a.id, tratamento: 'Dona Maria', estado: 'pedida' });
      expect(await servico.buscarParaVoz('inexistente')).toBeNull();
      const { sidTwilio } = await prisma.chamadaAssistida.findUniqueOrThrow({ where: { id } });
      await servico.encerrarPorTwilio(sidTwilio!);
      expect((await ver(id).expect(200)).body.estado).toBe('encerrada');
    });

    it('eventos: mais novos primeiro e filtro "desde"', async () => {
      const id1 = await nova();
      await servico.registrarDecisao(id1, 'golpe', 'golpe 1');
      // O "desde" vem do que a API devolveu, não do relógio do Node (que difere do do banco).
      const [primeiro] = await eventos(a);
      const meio = primeiro.criadoEm;
      const id2 = await nova();
      await servico.registrarDecisao(id2, 'golpe', 'golpe 2');
      expect((await eventos(a)).map((e) => e.frase)).toEqual(['golpe 2', 'golpe 1']);
      const r = await request(app.getHttpServer()).get(`/chamadas/eventos?desde=${meio}`).set(com(a)).expect(200);
      expect(r.body.map((e: { frase: string }) => e.frase)).toEqual(['golpe 2']);
      await request(app.getHttpServer()).get('/chamadas/eventos?desde=ontem').set(com(a)).expect(400);
      expect(await eventos(b)).toEqual([]);
    });
  });

  describe('teste de instalação', () => {
    const testar = (aparelho: { chave: string }) => request(app.getHttpServer()).post('/chamadas/teste').set(com(aparelho)).send({});
    const duasLigacoes = () => vi.waitFor(() => expect(ligar).toHaveBeenCalledTimes(2));

    it('sem chave dá 401', async () => {
      await request(app.getHttpServer()).post('/chamadas/teste').send({}).expect(401);
      await request(app.getHttpServer()).post('/chamadas/teste/x/resultado').send({ passou: true }).expect(401);
    });

    it('sem config dá 409 e não liga', async () => {
      await testar(a).expect(409);
      expect(ligar).not.toHaveBeenCalled();
    });

    it('liga duas vezes para o telefone da config com o TwiML de teste', async () => {
      await configurar(a).expect(200);
      const r = await testar(a).expect(201);
      expect(r.body.id).toEqual(expect.any(String));
      await duasLigacoes();
      for (const [pedido] of ligar.mock.calls) expect(pedido).toMatchObject({ para: TELEFONE, twiml: 'teste' });
    });

    it('conta como um uso no limite de 6 por hora', async () => {
      await configurar(a).expect(200);
      for (let i = 0; i < 5; i++) await pedir(a).expect(201);
      await testar(a).expect(201);
      await pedir(a).expect(429);
      await testar(a).expect(429);
    });

    it('o resultado fica guardado', async () => {
      await configurar(a).expect(200);
      const { id } = (await testar(a).expect(201)).body as { id: string };
      await duasLigacoes();
      await request(app.getHttpServer()).post(`/chamadas/teste/${id}/resultado`).set(com(a)).send({ passou: true }).expect(204);
      expect((await prisma.testeInstalacao.findUniqueOrThrow({ where: { id } })).passou).toBe(true);
      await request(app.getHttpServer()).post(`/chamadas/teste/${id}/resultado`).set(com(a)).send({ passou: 'sim' }).expect(400);
    });

    it('resultado de teste de outro aparelho ou inexistente dá 404', async () => {
      await configurar(a).expect(200);
      const { id } = (await testar(a).expect(201)).body as { id: string };
      await duasLigacoes();
      await request(app.getHttpServer()).post(`/chamadas/teste/${id}/resultado`).set(com(b)).send({ passou: true }).expect(404);
      await request(app.getHttpServer()).post('/chamadas/teste/nao-existe/resultado').set(com(a)).send({ passou: true }).expect(404);
    });
  });

  describe('modo ligar (o celular liga para a assistente)', () => {
    const numeroAntes = process.env.TWILIO_NUMERO;
    const discagemAntes = process.env.TWILIO_NUMERO_DISCAGEM;
    beforeEach(() => {
      process.env.ASSISTENTE_ENTRADA = 'ligar';
      process.env.TWILIO_NUMERO = '+15550000099';
      delete process.env.TWILIO_NUMERO_DISCAGEM;
    });
    afterEach(() => {
      process.env.ASSISTENTE_ENTRADA = 'receber';
      process.env.TWILIO_NUMERO = numeroAntes;
      if (discagemAntes === undefined) delete process.env.TWILIO_NUMERO_DISCAGEM;
      else process.env.TWILIO_NUMERO_DISCAGEM = discagemAntes;
    });

    it('POST /chamadas só cria a chamada "pedida", sem pedir à Twilio para ligar', async () => {
      await configurar(a).expect(200);
      const r = await pedir(a).expect(201);
      expect(ligar).not.toHaveBeenCalled();
      const chamada = await prisma.chamadaAssistida.findUniqueOrThrow({ where: { id: r.body.id } });
      expect(chamada).toMatchObject({ estado: 'pedida', numeroOrigem: ORIGEM, sidTwilio: null });
    });

    it('o limite por hora continua valendo', async () => {
      await configurar(b).expect(200);
      for (let i = 0; i < 6; i++) await pedir(b).expect(201);
      await pedir(b).expect(429);
    });

    it('GET /chamadas/config devolve modo e número a discar (TWILIO_NUMERO sem o de discagem)', async () => {
      await configurar(a).expect(200);
      const r = await request(app.getHttpServer()).get('/chamadas/config').set(com(a)).expect(200);
      expect(r.body).toMatchObject({ modo: 'ligar', numeroAssistente: '+15550000099', numeroDiscagem: '+15550000099' });
    });

    it('TWILIO_NUMERO_DISCAGEM, se existir, é o número a discar', async () => {
      process.env.TWILIO_NUMERO_DISCAGEM = '0015550000099';
      await configurar(a).expect(200);
      const r = await request(app.getHttpServer()).get('/chamadas/config').set(com(a)).expect(200);
      expect(r.body).toMatchObject({ modo: 'ligar', numeroDiscagem: '0015550000099' });
    });

    it('sem ASSISTENTE_ENTRADA vale o modo ligar', async () => {
      delete process.env.ASSISTENTE_ENTRADA;
      await configurar(a).expect(200);
      await pedir(a).expect(201);
      expect(ligar).not.toHaveBeenCalled();
      const r = await request(app.getHttpServer()).get('/chamadas/config').set(com(a)).expect(200);
      expect(r.body.modo).toBe('ligar');
    });

    it('o teste de instalação fica para depois: 409 { motivo: "modo_ligar" } e não liga', async () => {
      await configurar(a).expect(200);
      const r = await request(app.getHttpServer()).post('/chamadas/teste').set(com(a)).send({}).expect(409);
      expect(r.body).toMatchObject({ motivo: 'modo_ligar' });
      expect(ligar).not.toHaveBeenCalled();
    });
  });
});
