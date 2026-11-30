import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { limparModoResponsavel, novoDispositivo } from './ajuda.js';

const ERRADO = 'Código errado. Confira os 6 números.';
const VENCEU = 'Esse código venceu. Peça um novo no celular da pessoa.';
const USADO = 'Esse código já foi usado. Peça um novo no celular da pessoa.';

describe('pareamento (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let idoso: { token: string; id: string };
  let responsavel: { token: string; id: string };
  const http = () => request(app.getHttpServer());
  const comToken = (token: string) => ({ Authorization: `Bearer ${token}` });

  const pedirCodigo = async (regra = 'avisar') => {
    const r = await http().post('/pareamentos').set(comToken(idoso.token)).send({ regra }).expect(201);
    return r.body as { codigo: string; expiraEm: string };
  };
  const aceitar = (codigo: string, apelido = 'Mãe', token = responsavel.token) =>
    http().post(`/pareamentos/${codigo}/aceitar`).set(comToken(token)).send({ apelido });

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await limparModoResponsavel(app);
    idoso = await novoDispositivo(app, 'idoso');
    responsavel = await novoDispositivo(app, 'responsavel');
  });
  afterAll(() => app.close());

  it('fluxo feliz: código de 6 dígitos por 10 minutos, aceitar e o idoso vê que pareou', async () => {
    const antes = Date.now();
    const { codigo, expiraEm } = await pedirCodigo();
    expect(codigo).toMatch(/^\d{6}$/);
    const minutos = (Date.parse(expiraEm) - antes) / 60_000;
    expect(minutos).toBeGreaterThan(9.9);
    expect(minutos).toBeLessThan(10.1);

    const semPar = await http().get('/pareamentos/atual').set(comToken(idoso.token)).expect(200);
    expect(semPar.body).toEqual({ pareado: false, totalResponsaveis: 0, destravar: null });

    const r = await aceitar(codigo, '  Mãe ').expect(201);
    expect(r.body).toEqual({ idosoId: idoso.id });
    const atual = await http().get('/pareamentos/atual').set(comToken(idoso.token)).expect(200);
    expect(atual.body).toEqual({
      pareado: true,
      totalResponsaveis: 1,
      destravar: { sal: expect.any(String), hash: expect.any(String) },
    });
    expect(JSON.stringify(atual.body)).not.toContain('codigoDestravar');
    const gravado = await prisma.dispositivo.findUniqueOrThrow({ where: { id: idoso.id } });
    expect(gravado.codigoDestravar).toMatch(/^\d{4}$/);
    expect(JSON.stringify(atual.body)).not.toContain(gravado.codigoDestravar!);

    const acompanhamento = await prisma.acompanhamento.findFirstOrThrow();
    expect(acompanhamento).toMatchObject({ idosoId: idoso.id, responsavelId: responsavel.id, apelido: 'Mãe' });
  });

  it('cria a configuração com a regra que o celular informou e grava a regra atual', async () => {
    await pedirCodigo('bloquear');
    const config = await prisma.configuracao.findUniqueOrThrow({ where: { idosoId: idoso.id } });
    expect(config.versao).toBe(1);
    expect(config.dados).toEqual({
      regraLigacoes: 'bloquear',
      numerosExtras: [],
      funcoes: ['ligar', 'mensagens', 'fotos', 'camera'],
      contatos: [],
    });
    const d = await prisma.dispositivo.findUniqueOrThrow({ where: { id: idoso.id } });
    expect(d.regraAtual).toBe('bloquear');
  });

  it('pedir outro código não refaz a configuração existente', async () => {
    await pedirCodigo('bloquear');
    await prisma.configuracao.update({ where: { idosoId: idoso.id }, data: { versao: 5 } });
    await pedirCodigo('avisar');
    expect((await prisma.configuracao.findUniqueOrThrow({ where: { idosoId: idoso.id } })).versao).toBe(5);
  });

  it('idoso já pareado pedindo código para outra pessoa: "pareado" só depois de usarem este código', async () => {
    await aceitar((await pedirCodigo()).codigo).expect(201);
    const { codigo } = await pedirCodigo();
    const antes = await http().get('/pareamentos/atual').set(comToken(idoso.token)).expect(200);
    expect(antes.body).toEqual({ pareado: false, totalResponsaveis: 1, destravar: null });
    const outro = await novoDispositivo(app, 'responsavel');
    await aceitar(codigo, 'Vó', outro.token).expect(201);
    const depois = await http().get('/pareamentos/atual').set(comToken(idoso.token)).expect(200);
    expect(depois.body).toMatchObject({ pareado: true, totalResponsaveis: 2 });
  });

  it('código inexistente', async () => {
    const r = await aceitar('000000').expect(400);
    expect(r.body).toEqual({ mensagem: ERRADO });
  });

  it('código vencido', async () => {
    const { codigo } = await pedirCodigo();
    await prisma.pareamento.updateMany({ data: { expiraEm: new Date(Date.now() - 60_000) } });
    expect((await aceitar(codigo).expect(400)).body).toEqual({ mensagem: VENCEU });
  });

  it('código usado duas vezes', async () => {
    const { codigo } = await pedirCodigo();
    await aceitar(codigo).expect(201);
    const outro = await novoDispositivo(app, 'responsavel');
    expect((await aceitar(codigo, 'Vó', outro.token).expect(400)).body).toEqual({ mensagem: USADO });
  });

  it('código antigo depois de pedir um novo', async () => {
    const { codigo: velho } = await pedirCodigo();
    const { codigo: novo } = await pedirCodigo();
    if (velho !== novo) expect((await aceitar(velho).expect(400)).body).toEqual({ mensagem: ERRADO });
    await aceitar(novo).expect(201);
  });

  it('nenhum acompanhamento nos casos de erro', async () => {
    await aceitar('000000').expect(400);
    const { codigo } = await pedirCodigo();
    await prisma.pareamento.updateMany({ data: { expiraEm: new Date(Date.now() - 60_000) } });
    await aceitar(codigo).expect(400);
    expect(await prisma.acompanhamento.count()).toBe(0);
  });

  it('o mesmo responsável com um código novo não duplica o acompanhamento', async () => {
    await aceitar((await pedirCodigo()).codigo).expect(201);
    await aceitar((await pedirCodigo()).codigo, 'Mãezinha').expect(201);
    const lista = await prisma.acompanhamento.findMany();
    expect(lista).toHaveLength(1);
    expect(lista[0].apelido).toBe('Mãezinha');
  });

  it('apelido vazio ou comprido demais dá 400', async () => {
    const { codigo } = await pedirCodigo();
    expect((await aceitar(codigo, '   ').expect(400)).body.mensagem).toEqual(expect.any(String));
    await aceitar(codigo, 'x'.repeat(31)).expect(400);
  });

  it('regra inventada dá 400', async () => {
    await http().post('/pareamentos').set(comToken(idoso.token)).send({ regra: 'talvez' }).expect(400);
  });

  it('cada lado só usa as próprias rotas', async () => {
    await http().post('/pareamentos').set(comToken(responsavel.token)).send({ regra: 'avisar' }).expect(403);
    const { codigo } = await pedirCodigo();
    await aceitar(codigo, 'Mãe', idoso.token).expect(403);
  });
});
