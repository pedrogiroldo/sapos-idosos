import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { LIMITE_TEXTO } from '@sapos/regras';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { CLASSIFICADOR_IA } from '../src/verificacao/classificador-ia.js';

const CASO_BASE =
  'Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã.';

describe('POST /verificacoes (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CLASSIFICADOR_IA)
      .useValue({
        classificar: async () => ({ veredito: 'sem_certeza', frase: 'Não deu para ter certeza.', motivos: [] }),
      })
      .compile();
    app = modulo.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const post = (corpo: unknown) => request(app.getHttpServer()).post('/verificacoes').send(corpo as object);

  it('caso-base dá golpe', async () => {
    const r = await post({ texto: CASO_BASE }).expect(200);
    expect(r.body).toMatchObject({ veredito: 'golpe', tipo: 'falso_parente', origem: 'regras' });
  });

  it.each([[{}], [{ texto: '' }], [{ texto: '   ' }], [{ texto: 42 }], [{ texto: 'a'.repeat(LIMITE_TEXTO + 1) }]])(
    'corpo inválido %# dá 400',
    async (corpo) => {
      await post(corpo).expect(400);
    },
  );

  it('passa do limite de 10 por minuto dá 429', async () => {
    // Os testes acima já gastaram 6 das 10.
    for (let i = 0; i < 4; i++) await post({ texto: 'Bom dia, mãe!' }).expect(200);
    await post({ texto: 'Bom dia, mãe!' }).expect(429);
  });
});
