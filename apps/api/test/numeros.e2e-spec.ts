import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { semear } from '../prisma/semear.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('GET /numeros-denunciados (e2e)', () => {
  let app: INestApplication<App>;
  let versao: number;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    versao = await semear(app.get(PrismaService));
  });

  afterAll(async () => {
    await app.close();
  });

  it('sem "desde" devolve a lista inteira', async () => {
    const r = await request(app.getHttpServer()).get('/numeros-denunciados').expect(200);
    expect(r.body.versao).toBeGreaterThanOrEqual(1);
    expect(r.body.numeros).toContainEqual({ numero: '+5511900000001', tipo: 'falso_banco' });
    expect(r.body.numeros.length).toBeGreaterThanOrEqual(20);
  });

  it('"desde" igual à versão atual devolve lista vazia', async () => {
    const r = await request(app.getHttpServer()).get(`/numeros-denunciados?desde=${versao}`).expect(200);
    expect(r.body).toEqual({ versao, numeros: [] });
  });

  it('"desde" antigo devolve a lista inteira', async () => {
    const r = await request(app.getHttpServer()).get(`/numeros-denunciados?desde=${versao - 1}`).expect(200);
    expect(r.body.numeros.length).toBeGreaterThanOrEqual(20);
  });

  it('"desde" inválido dá 400', async () => {
    await request(app.getHttpServer()).get('/numeros-denunciados?desde=abc').expect(400);
  });
});
