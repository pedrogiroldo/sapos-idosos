// Better Auth com sessões anônimas e token no cabeçalho (issue #5).
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { anonymous, bearer } from 'better-auth/plugins';

import type { PrismaService } from '../prisma/prisma.service.js';

export const BETTER_AUTH = Symbol('BETTER_AUTH');

export function criarAuth(prisma: PrismaService) {
  return betterAuth({
    // Em produção o Better Auth recusa subir sem segredo; em dev/teste usa o padrão dele.
    secret: process.env.BETTER_AUTH_SECRET || undefined,
    baseURL: process.env.BETTER_AUTH_URL || `http://localhost:${process.env.PORT ?? 3000}`,
    basePath: '/api/auth',
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    plugins: [anonymous(), bearer()],
    // A sessão é a identidade do celular: se vencer, o app entra de novo como outro usuário e
    // perde os pareamentos. Por isso dura o máximo que o Better Auth aceita (400 dias, limite
    // do cookie) e se renova a cada dia de uso: só vence após mais de um ano sem abrir o app.
    session: { expiresIn: 400 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    // Liga a checagem de origem também nos testes (o Better Auth a desliga com NODE_ENV=test),
    // para os testes verem o mesmo que a produção.
    advanced: { disableOriginCheck: false },
  });
}

export type Auth = ReturnType<typeof criarAuth>;
