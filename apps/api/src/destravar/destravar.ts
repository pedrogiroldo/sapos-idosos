import { pbkdf2Sync, randomBytes, randomInt } from 'node:crypto';

import type { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const ITERACOES = 100_000;
const TAMANHO_HASH = 32;
const TAMANHO_SAL = 16;

type Banco = Prisma.TransactionClient | PrismaService;

/** Código de 4 dígitos, sempre texto: `0042` vale. */
export function sortearCodigo(): string {
  return String(randomInt(0, 10_000)).padStart(4, '0');
}

/** PBKDF2-HMAC-SHA256; sal e hash em base64. Sem sal, sorteia 16 bytes. */
export function derivar(codigo: string, salBase64?: string): { sal: string; hash: string } {
  const sal = salBase64 ? Buffer.from(salBase64, 'base64') : randomBytes(TAMANHO_SAL);
  const hash = pbkdf2Sync(codigo, sal, ITERACOES, TAMANHO_HASH, 'sha256');
  return { sal: sal.toString('base64'), hash: hash.toString('base64') };
}

/**
 * Devolve o código gravado; se o idoso ainda não tem um completo (código, sal e hash), cria e grava.
 * Tenta de novo uma vez se outra chamada gravou ao mesmo tempo; se ainda assim não houver código, falha.
 */
export async function garantirCodigo(
  db: Banco,
  idosoId: string,
  tentativa = 1,
): Promise<{ codigo: string; sal: string; hash: string }> {
  const atual = await db.dispositivo.findUniqueOrThrow({ where: { id: idosoId } });
  if (atual.codigoDestravar && atual.salDestravar && atual.hashDestravar) {
    return { codigo: atual.codigoDestravar, sal: atual.salDestravar, hash: atual.hashDestravar };
  }
  const codigo = sortearCodigo();
  const { sal, hash } = derivar(codigo);
  // Só grava se ninguém gravou um código completo antes: duas chamadas ao mesmo tempo ficam com o mesmo
  // código. Um registro pela metade (código sem sal ou hash) também é regravado.
  const gravado = await db.dispositivo.updateMany({
    where: { id: idosoId, OR: [{ codigoDestravar: null }, { salDestravar: null }, { hashDestravar: null }] },
    data: { codigoDestravar: codigo, salDestravar: sal, hashDestravar: hash },
  });
  if (gravado.count === 1) return { codigo, sal, hash };
  if (tentativa >= 2) throw new Error(`não foi possível gravar o código de destravar de ${idosoId}`);
  return garantirCodigo(db, idosoId, tentativa + 1);
}

/** Código, sal e hash novos; o antigo deixa de valer na próxima sincronização do celular. */
export async function trocarCodigo(db: Banco, idosoId: string): Promise<string> {
  const codigo = sortearCodigo();
  const { sal, hash } = derivar(codigo);
  await db.dispositivo.update({
    where: { id: idosoId },
    data: { codigoDestravar: codigo, salDestravar: sal, hashDestravar: hash },
  });
  return codigo;
}
