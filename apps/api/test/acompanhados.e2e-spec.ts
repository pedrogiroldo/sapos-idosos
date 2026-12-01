import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { derivar } from '../src/destravar/destravar.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GanchosPush } from '../src/push/ganchos-push.js';
import { limparModoResponsavel, novoDispositivo } from './ajuda.js';

type Sessao = { token: string; id: string };
const estado = { telaInicial: true, triagem: true, avisar: false, encerrar: true };
const ev = (id: string, ocorridoEm: string, tipo = 'ligacao_avisada', dados: object = { tipoGolpe: 'falso_banco' }) => ({
  id,
  tipo,
  ocorridoEm,
  dados,
});

describe('rotas do responsável (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let idoso: Sessao;
  let responsavel: Sessao;
  const http = () => request(app.getHttpServer());
  const auth = (s: Sessao) => ({ Authorization: `Bearer ${s.token}` });

  const sincronizar = (eventos: object[], versaoConfig = 0) =>
    http()
      .post('/sincronizar')
      .set(auth(idoso))
      .send({ estado, regraAtual: 'bloquear', versaoBase: 4, versaoConfig, eventos })
      .expect(200);

  async function parear(quem: Sessao, apelido: string) {
    const { body } = await http().post('/pareamentos').set(auth(idoso)).send({ regra: 'avisar' }).expect(201);
    await http().post(`/pareamentos/${body.codigo}/aceitar`).set(auth(quem)).send({ apelido }).expect(201);
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await limparModoResponsavel(app);
    idoso = await novoDispositivo(app, 'idoso');
    responsavel = await novoDispositivo(app, 'responsavel');
    await parear(responsavel, 'Mãe');
  });
  afterAll(async () => {
    vi.useRealTimers();
    await app.close();
  });

  it('lista e detalhe mostram o último estado e os golpes de hoje', async () => {
    const agora = new Date();
    const ha = (min: number) => new Date(agora.getTime() - min * 60_000).toISOString();
    await sincronizar([
      ev('a1', ha(2)),
      ev('b1', ha(1), 'ligacao_bloqueada', { tipoGolpe: 'falso_inss' }),
      ev('r1', ha(0.5), 'alerta_respondido', { eventoId: 'a1', resposta: 'nao_atender' }),
    ]);

    const lista = await http().get('/acompanhados').set(auth(responsavel)).expect(200);
    expect(lista.body).toEqual([
      {
        idosoId: idoso.id,
        apelido: 'Mãe',
        vistoEm: expect.any(String),
        estado,
        regraAtual: 'bloquear',
        golpesHoje: 2,
      },
    ]);

    const detalhe = await http().get(`/acompanhados/${idoso.id}`).set(auth(responsavel)).expect(200);
    expect(detalhe.body).toMatchObject({ apelido: 'Mãe', golpesHoje: 2, versaoBase: 4, estado });
    expect(detalhe.body.eventosHoje.map((e: { id: string }) => e.id)).toEqual(['r1', 'b1', 'a1']);
    expect(detalhe.body.eventosHoje[0]).toEqual(expect.objectContaining({ tipo: expect.any(String), dados: expect.any(Object) }));
  });

  it('o responsável vê o código de destravar e ele confere com o hash do idoso; trocar muda o hash', async () => {
    const detalhe = await http().get(`/acompanhados/${idoso.id}`).set(auth(responsavel)).expect(200);
    expect(detalhe.body.codigoDestravar).toMatch(/^\d{4}$/);
    const antes = (await sincronizar([])).body.destravar as { sal: string; hash: string };
    expect(derivar(detalhe.body.codigoDestravar, antes.sal).hash).toBe(antes.hash);

    const nova = await http().post(`/acompanhados/${idoso.id}/codigo-destravar`).set(auth(responsavel)).expect(201);
    expect(nova.body.codigoDestravar).toMatch(/^\d{4}$/);
    const depois = (await sincronizar([])).body.destravar as { sal: string; hash: string };
    expect(depois.hash).not.toBe(antes.hash);
    expect(derivar(nova.body.codigoDestravar, depois.sal).hash).toBe(depois.hash);
  });

  it('pessoa recém-pareada que nunca sincronizou', async () => {
    const lista = await http().get('/acompanhados').set(auth(responsavel)).expect(200);
    expect(lista.body[0]).toEqual({
      idosoId: idoso.id,
      apelido: 'Mãe',
      vistoEm: null,
      estado: null,
      regraAtual: 'avisar',
      golpesHoje: 0,
    });
  });

  it('lista em ordem de apelido', async () => {
    const outroIdoso = idoso;
    idoso = await novoDispositivo(app, 'idoso');
    await parear(responsavel, 'Avó');
    const lista = await http().get('/acompanhados').set(auth(responsavel)).expect(200);
    expect(lista.body.map((a: { apelido: string }) => a.apelido)).toEqual(['Avó', 'Mãe']);
    idoso = outroIdoso;
  });

  it('golpesHoje usa o fuso de São Paulo', async () => {
    const amanhaMeioDia = new Date(Date.now() + 24 * 3_600_000);
    const dia = amanhaMeioDia.toISOString().slice(0, 10);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${dia}T12:00:00Z`) });
    await sincronizar([
      ev('ontem-sp', `${dia}T02:30:00.000Z`), // 23:30 do dia anterior em Brasília
      ev('hoje-sp', `${dia}T03:30:00.000Z`), // 00:30 em Brasília
    ]);
    const lista = await http().get('/acompanhados').set(auth(responsavel)).expect(200);
    expect(lista.body[0].golpesHoje).toBe(1);
    const detalhe = await http().get(`/acompanhados/${idoso.id}`).set(auth(responsavel)).expect(200);
    expect(detalhe.body.eventosHoje.map((e: { id: string }) => e.id)).toEqual(['hoje-sp']);
  });

  it('mensagem conferida só conta quando era golpe', async () => {
    const agora = new Date().toISOString();
    await sincronizar([
      ev('m1', agora, 'mensagem_conferida', { veredito: 'golpe', tipoGolpe: 'pix_urgente' }),
      ev('m2', agora, 'mensagem_conferida', { veredito: 'parece_seguro' }),
    ]);
    const lista = await http().get('/acompanhados').set(auth(responsavel)).expect(200);
    expect(lista.body[0].golpesHoje).toBe(1);
  });

  it('mensagem de golpe pausada ou avisada conta como golpe de hoje', async () => {
    const agora = new Date().toISOString();
    await sincronizar([
      ev('w1', agora, 'mensagem_bloqueada', { tipoGolpe: 'falso_parente' }),
      ev('w2', agora, 'mensagem_avisada', { tipoGolpe: 'pix_urgente' }),
    ]);
    const lista = await http().get('/acompanhados').set(auth(responsavel)).expect(200);
    expect(lista.body[0].golpesHoje).toBe(2);
  });

  it('o estado guarda a leitura do WhatsApp e o código do responsável', async () => {
    const completo = { ...estado, leitorWhatsapp: false, responsavel: true };
    await http()
      .post('/sincronizar')
      .set(auth(idoso))
      .send({ estado: completo, regraAtual: 'avisar', versaoBase: 4, versaoConfig: 0, eventos: [] })
      .expect(200);
    const detalhe = await http().get(`/acompanhados/${idoso.id}`).set(auth(responsavel)).expect(200);
    expect(detalhe.body.estado).toEqual(completo);
  });

  it('outro responsável recebe 404 em todas as rotas da pessoa', async () => {
    const estranho = await novoDispositivo(app, 'responsavel');
    const base = `/acompanhados/${idoso.id}`;
    for (const r of [
      http().get(base),
      http().get(`${base}/eventos`),
      http().get(`${base}/config`),
      http().put(`${base}/config`).send({ regraLigacoes: 'avisar', numerosExtras: [], funcoes: [], contatos: [] }),
      http().delete(base),
      http().post(`${base}/codigo-destravar`),
    ]) {
      const resposta = await r.set(auth(estranho)).expect(404);
      expect(resposta.body).toEqual({ mensagem: 'Pessoa não encontrada.' });
    }
    expect((await http().get('/acompanhados').set(auth(estranho)).expect(200)).body).toEqual([]);
  });

  it('o idoso não usa as rotas do responsável', async () => {
    await http().get('/acompanhados').set(auth(idoso)).expect(403);
  });

  it('PUT grava a versão 2, avisa o push e o idoso recebe na sincronização', async () => {
    const espia = vi.spyOn(app.get(GanchosPush), 'aoMudarConfig');
    const nova = { regraLigacoes: 'bloquear', numerosExtras: ['+5511900000020'], funcoes: ['ligar'], contatos: [] };
    const r = await http().put(`/acompanhados/${idoso.id}/config`).set(auth(responsavel)).send(nova).expect(200);
    expect(r.body).toEqual({ ...nova, versao: 2 });
    expect(espia).toHaveBeenCalledWith(idoso.id);
    const atualizada = await prisma.configuracao.findUniqueOrThrow({ where: { idosoId: idoso.id } });
    expect(atualizada.atualizadoPorId).toBe(responsavel.id);

    const sinc = await sincronizar([], 1);
    expect(sinc.body.config).toEqual({ ...nova, versao: 2 });
    const lida = await http().get(`/acompanhados/${idoso.id}/config`).set(auth(responsavel)).expect(200);
    expect(lida.body.versao).toBe(2);
  });

  it('PUT inválido dá 400 e não muda nada', async () => {
    const r = await http()
      .put(`/acompanhados/${idoso.id}/config`)
      .set(auth(responsavel))
      .send({
        regraLigacoes: 'avisar',
        numerosExtras: [],
        funcoes: ['ligar', 'mensagens', 'video', 'fotos', 'camera', 'ligar', 'fotos'],
        contatos: [],
      })
      .expect(400);
    expect(r.body).toEqual({ mensagem: expect.any(String) });
    const lida = await http().get(`/acompanhados/${idoso.id}/config`).set(auth(responsavel)).expect(200);
    expect(lida.body.versao).toBe(1);
  });

  it('eventos em páginas de 50, mais novos primeiro', async () => {
    const inicio = Date.now() - 2 * 3_600_000;
    const eventos = Array.from({ length: 60 }, (_, i) =>
      ev(`p${String(i).padStart(2, '0')}`, new Date(inicio + i * 60_000).toISOString()),
    );
    await sincronizar(eventos);
    const pagina1 = await http().get(`/acompanhados/${idoso.id}/eventos`).set(auth(responsavel)).expect(200);
    expect(pagina1.body).toHaveLength(50);
    expect(pagina1.body[0].id).toBe('p59');
    const ultimo = pagina1.body.at(-1).ocorridoEm;
    const pagina2 = await http()
      .get(`/acompanhados/${idoso.id}/eventos`)
      .query({ antes: ultimo })
      .set(auth(responsavel))
      .expect(200);
    expect(pagina2.body).toHaveLength(10);
    expect(pagina2.body[0].id).toBe('p09');
    const curta = await http()
      .get(`/acompanhados/${idoso.id}/eventos`)
      .query({ limite: 5 })
      .set(auth(responsavel))
      .expect(200);
    expect(curta.body).toHaveLength(5);
  });

  it('parâmetros de página inválidos dão 400', async () => {
    const base = `/acompanhados/${idoso.id}/eventos`;
    await http().get(base).query({ antes: 'ontem' }).set(auth(responsavel)).expect(400);
    await http().get(base).query({ limite: 500 }).set(auth(responsavel)).expect(400);
  });

  it('DELETE desfaz o acompanhamento', async () => {
    await http().delete(`/acompanhados/${idoso.id}`).set(auth(responsavel)).expect(204);
    expect((await http().get('/acompanhados').set(auth(responsavel)).expect(200)).body).toEqual([]);
    await http().get(`/acompanhados/${idoso.id}`).set(auth(responsavel)).expect(404);
  });
});
