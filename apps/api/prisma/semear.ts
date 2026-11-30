import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { PrismaClient } from '../src/generated/prisma/client.js';

type Numero = { numero: string; tipo: string };

const ler = (arquivo: string): Numero[] =>
  existsSync(arquivo) ? (JSON.parse(readFileSync(arquivo, 'utf8')) as { numeros: Numero[] }).numeros : [];

// Base sintética (seed.json) mais o número real da demo, se existir (seed.demo.json, fora do git).
// Devolve a versão atual da base.
export async function semear(prisma: PrismaClient): Promise<number> {
  const numeros = [
    ...ler(join(import.meta.dirname, 'seed.json')),
    ...ler(join(import.meta.dirname, 'seed.demo.json')),
  ];
  for (const { numero, tipo } of numeros) {
    await prisma.numeroDenunciado.upsert({ where: { numero }, create: { numero, tipo }, update: { tipo } });
  }
  const base = await prisma.baseVersao.upsert({ where: { id: 1 }, create: { id: 1, versao: 1 }, update: {} });
  return base.versao;
}
