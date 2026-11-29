import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { PrismaService } from '../src/prisma/prisma.service.js';

export async function criarDispositivo(app: INestApplication<App>): Promise<{ id: string; chave: string }> {
  const r = await request(app.getHttpServer()).post('/chamadas/dispositivos').expect(201);
  return r.body as { id: string; chave: string };
}

// Os testes dividem o banco de desenvolvimento: limpa só as tabelas das chamadas.
export async function limparChamadas(prisma: PrismaService): Promise<void> {
  await prisma.testeInstalacao.deleteMany();
  await prisma.eventoChamada.deleteMany();
  await prisma.chamadaAssistida.deleteMany();
  await prisma.configChamadas.deleteMany();
  await prisma.dispositivo.deleteMany();
}
