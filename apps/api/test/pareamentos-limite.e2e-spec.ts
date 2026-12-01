import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { limparModoResponsavel, novoDispositivo } from './ajuda.js';

// Arquivo próprio: o limite conta por app, e os outros testes aceitam códigos várias vezes.
describe('limite de tentativas de código (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    await app.init();
    await limparModoResponsavel(app);
  });
  afterAll(() => app.close());

  it('depois de 30 tentativas em um minuto, a próxima dá 429', async () => {
    const { token } = await novoDispositivo(app, 'responsavel');
    const tentar = () =>
      request(app.getHttpServer())
        .post('/pareamentos/000000/aceitar')
        .set('Authorization', `Bearer ${token}`)
        .send({ apelido: 'Mãe' });
    for (let i = 0; i < 30; i++) await tentar().expect(400);
    await tentar().expect(429);
  });
});
