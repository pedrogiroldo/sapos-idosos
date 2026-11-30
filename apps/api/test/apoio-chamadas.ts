import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types.js';

import { PrismaService } from '../src/prisma/prisma.service.js';
import { novoDispositivo } from './ajuda.js';

// Aparelhos criados pelos testes: só as linhas deles são apagadas (o banco de desenvolvimento
// também guarda o aparelho dos testes ao vivo, que não pode sumir).
const criados = new Set<string>();

// O celular da pessoa protegida: sessão do Better Auth com o modo idoso. `chave` é o token da sessão.
export async function criarDispositivo(app: INestApplication<App>): Promise<{ id: string; chave: string }> {
  const { id, token } = await novoDispositivo(app, 'idoso');
  criados.add(id);
  return { id, chave: token };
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
  // Apagar o usuário leva junto o dispositivo e a sessão.
  const aparelhos = await prisma.dispositivo.findMany({ where: { id: { in: [...criados] } } });
  await prisma.user.deleteMany({ where: { id: { in: aparelhos.map((d) => d.usuarioId) } } });
  criados.clear();
}
