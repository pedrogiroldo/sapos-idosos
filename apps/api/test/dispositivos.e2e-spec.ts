import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { type Auth, BETTER_AUTH } from '../src/auth/auth.js';
import { DispositivoAtual, Papel, type DispositivoDaSessao } from '../src/auth/sessao.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { limparModoResponsavel, novaSessao, novoDispositivo } from './ajuda.js';

// Rota só de teste para o @Papel, até o pareamento (Task 8) existir.
@Controller('teste-papel')
class RotaSoIdoso {
  @Get()
  @Papel('idoso')
  ver(@DispositivoAtual() d: DispositivoDaSessao) {
    return { id: d.id, papel: d.papel };
  }
}

describe('sessões e dispositivos (e2e)', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule], controllers: [RotaSoIdoso] }).compile();
    app = modulo.createNestApplication();
    await app.init();
  });
  beforeEach(() => limparModoResponsavel(app));
  afterAll(() => app.close());

  it('entrar anonimamente devolve o token no cabeçalho set-auth-token', async () => {
    expect(await novaSessao(app)).toMatch(/.+/);
  });

  it('a entrada não devolve cookie: o app usa só o token', async () => {
    const r = await http().post('/api/auth/sign-in/anonymous').send({}).expect(200);
    expect(r.headers['set-cookie']).toBeUndefined();
    expect(r.headers['set-auth-token']).toEqual(expect.any(String));
  });

  it('entrar de novo com um cookie antigo funciona (o Android guarda cookies)', async () => {
    const r = await http()
      .post('/api/auth/sign-in/anonymous')
      .set('Cookie', 'better-auth.session_token=antigo.assinatura')
      .send({})
      .expect(200);
    expect(r.headers['set-auth-token']).toEqual(expect.any(String));
  });

  it('entrar com cabeçalhos Sec-Fetch (fetch do Node) funciona', async () => {
    await http().post('/api/auth/sign-in/anonymous').set('Sec-Fetch-Mode', 'cors').send({}).expect(200);
  });

  it('a sessão dura mais de um ano: quem fica dias sem abrir o app não perde o pareamento', async () => {
    await novaSessao(app);
    const sessao = await app.get(PrismaService).session.findFirstOrThrow();
    const anos = (sessao.expiresAt.getTime() - Date.now()) / (365 * 24 * 3_600_000);
    expect(anos).toBeGreaterThan(1);
  });

  it('falha ao conferir a sessão dá 500, não 401 (401 faria o app trocar de identidade)', async () => {
    const { token } = await novoDispositivo(app, 'idoso');
    vi.spyOn(app.get<Auth>(BETTER_AUTH).api, 'getSession').mockRejectedValueOnce(new Error('banco fora do ar'));
    await http().get('/teste-papel').set('Authorization', `Bearer ${token}`).expect(500);
  });

  it('sem token dá 401', async () => {
    await http().post('/dispositivos').send({ papel: 'idoso' }).expect(401);
  });

  it('cookie sem o cabeçalho Authorization não autentica', async () => {
    const token = await novaSessao(app);
    await http()
      .post('/dispositivos')
      .set('Cookie', `better-auth.session_token=${encodeURIComponent(token)}`)
      .send({ papel: 'idoso' })
      .expect(401);
  });

  it('token inventado dá 401', async () => {
    await http().post('/dispositivos').set('Authorization', 'Bearer inventado').send({ papel: 'idoso' }).expect(401);
  });

  it('registra o papel e repetir devolve o mesmo dispositivo', async () => {
    const token = await novaSessao(app);
    const primeiro = await http()
      .post('/dispositivos')
      .set('Authorization', `Bearer ${token}`)
      .send({ papel: 'idoso' })
      .expect(201);
    expect(primeiro.body).toMatchObject({ papel: 'idoso' });
    const segundo = await http()
      .post('/dispositivos')
      .set('Authorization', `Bearer ${token}`)
      .send({ papel: 'idoso' })
      .expect(201);
    expect(segundo.body.id).toBe(primeiro.body.id);
  });

  it('trocar o papel mantém o dispositivo e muda o papel', async () => {
    const { token, id } = await novoDispositivo(app, 'idoso');
    const r = await http()
      .post('/dispositivos')
      .set('Authorization', `Bearer ${token}`)
      .send({ papel: 'responsavel' })
      .expect(201);
    expect(r.body).toEqual({ id, papel: 'responsavel' });
  });

  it('papel inventado dá 400 com mensagem', async () => {
    const token = await novaSessao(app);
    const r = await http()
      .post('/dispositivos')
      .set('Authorization', `Bearer ${token}`)
      .send({ papel: 'vovo' })
      .expect(400);
    expect(r.body).toEqual({ mensagem: expect.any(String) });
  });

  it('rota de idoso: sem dispositivo dá 409 "Escolha o modo primeiro"', async () => {
    const token = await novaSessao(app);
    const r = await http().get('/teste-papel').set('Authorization', `Bearer ${token}`).expect(409);
    expect(r.body).toEqual({ mensagem: 'Escolha o modo primeiro' });
  });

  it('rota de idoso: responsável dá 403', async () => {
    const { token } = await novoDispositivo(app, 'responsavel');
    await http().get('/teste-papel').set('Authorization', `Bearer ${token}`).expect(403);
  });

  it('rota de idoso: idoso passa e recebe o próprio dispositivo', async () => {
    const { token, id } = await novoDispositivo(app, 'idoso');
    const r = await http().get('/teste-papel').set('Authorization', `Bearer ${token}`).expect(200);
    expect(r.body).toEqual({ id, papel: 'idoso' });
  });

  it('as rotas da #2 continuam sem exigir sessão', async () => {
    await http().get('/numeros-denunciados').expect(200);
  });
});
