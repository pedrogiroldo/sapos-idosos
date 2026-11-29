import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';

import { PrismaService } from '../src/prisma/prisma.service.js';

// Aparelhos criados pelos testes: só as linhas deles são apagadas (o banco de desenvolvimento
// também guarda o aparelho dos testes ao vivo, que não pode sumir).
const criados = new Set<string>();

export async function criarDispositivo(app: INestApplication<App>): Promise<{ id: string; chave: string }> {
  const r = await request(app.getHttpServer()).post('/chamadas/dispositivos').expect(201);
  const aparelho = r.body as { id: string; chave: string };
  criados.add(aparelho.id);
  return aparelho;
}

// Filtro das linhas dos aparelhos dos testes.
export const doTeste = () => ({ dispositivoId: { in: [...criados] } });

// Apaga chamadas, eventos, testes e configs dos aparelhos dos testes (não os aparelhos).
export async function limparLinhas(prisma: PrismaService): Promise<void> {
  await prisma.testeInstalacao.deleteMany({ where: doTeste() });
  await prisma.eventoChamada.deleteMany({ where: doTeste() });
  await prisma.chamadaAssistida.deleteMany({ where: doTeste() });
  await prisma.configChamadas.deleteMany({ where: doTeste() });
}

export async function limparChamadas(prisma: PrismaService): Promise<void> {
  await limparLinhas(prisma);
  await prisma.dispositivo.deleteMany({ where: { id: { in: [...criados] } } });
  criados.clear();
}
