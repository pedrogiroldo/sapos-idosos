// Ajudantes dos testes e2e do modo responsável (issue #5).
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { PrismaService } from '../src/prisma/prisma.service.js';

export type Papel = 'idoso' | 'responsavel';

/** Entra anonimamente no Better Auth e devolve o token do cabeçalho `set-auth-token`. */
export async function novaSessao(app: INestApplication<App>): Promise<string> {
  const r = await request(app.getHttpServer()).post('/api/auth/sign-in/anonymous').send({});
  const token = r.headers['set-auth-token'];
  if (r.status !== 200 || typeof token !== 'string' || !token) {
    throw new Error(`Sessão anônima falhou: ${r.status} ${JSON.stringify(r.body)}`);
  }
  return token;
}

export async function novoDispositivo(app: INestApplication<App>, papel: Papel) {
  const token = await novaSessao(app);
  const r = await request(app.getHttpServer())
    .post('/dispositivos')
    .set('Authorization', `Bearer ${token}`)
    .send({ papel })
    .expect(201);
  return { token, id: r.body.id as string };
}

/** Apaga só as tabelas do modo responsável e do Better Auth; a base de números (#2) fica. */
export async function limparModoResponsavel(app: INestApplication<App>) {
  await app
    .get(PrismaService)
    .$executeRawUnsafe(
      'TRUNCATE "Evento", "Configuracao", "Acompanhamento", "Pareamento", "Dispositivo", "session", "account", "verification", "user" CASCADE',
    );
}
