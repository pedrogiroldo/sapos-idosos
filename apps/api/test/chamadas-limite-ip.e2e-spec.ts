import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { ATRASO_TESTE_MS } from '../src/chamadas/chamadas.service.js';
import { TELEFONIA } from '../src/chamadas/tipos.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { criarDispositivo, limparChamadas } from './apoio-chamadas.js';

// Arquivo próprio: o limite conta por app, e chamadas.e2e-spec.ts pede ligações muitas vezes.
// Antes da integração, o limite por IP ficava na criação da chave (5 por hora) e cada chave fazia
// 6 ligações por hora: no máximo 30 por IP. Sessões anônimas não têm limite, então ele passa a
// valer direto nas rotas que fazem a Twilio ligar.
describe('limite de ligações por IP (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const ligar = vi.fn().mockImplementation(async () => ({ sid: `CA_FALSO_${ligar.mock.calls.length}` }));

  beforeAll(async () => {
    process.env.ASSISTENTE_ENTRADA = 'receber';
    delete process.env.LIMITE_CHAMADAS_POR_IP;
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TELEFONIA)
      .useValue({ ligar, desligar: vi.fn() })
      .overrideProvider(ATRASO_TESTE_MS)
      .useValue(0)
      .compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await limparChamadas(prisma);
  });

  afterAll(async () => {
    await limparChamadas(prisma);
    await app.close();
  });

  const comSessao = (chave: string) => ({ Authorization: `Bearer ${chave}` });
  const novoAparelho = async () => {
    const aparelho = await criarDispositivo(app);
    await request(app.getHttpServer())
      .put('/chamadas/config')
      .set(comSessao(aparelho.chave))
      .send({ telefone: '+5511900000001', tratamento: 'Dona Maria', ativa: true })
      .expect(200);
    return aparelho;
  };
  const pedir = (chave: string) => request(app.getHttpServer()).post('/chamadas').set(comSessao(chave)).send({});

  it('sessões novas não furam o teto: 30 ligações por hora por IP, a 31ª dá 429 sem ligar', async () => {
    for (let i = 0; i < 5; i++) {
      const { chave } = await novoAparelho();
      for (let j = 0; j < 6; j++) await pedir(chave).expect(201);
    }
    const { chave } = await novoAparelho();
    await pedir(chave).expect(429);
    expect(ligar).toHaveBeenCalledTimes(30);
  });
});
