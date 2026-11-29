import { createHash, randomBytes } from 'node:crypto';

export function novaChave(): string {
  return randomBytes(32).toString('hex');
}

// Só o hash da chave é gravado; quem perde a chave perde o acesso.
export function hashDaChave(chave: string): string {
  return createHash('sha256').update(`${process.env.HASH_SALT ?? ''}${chave}`).digest('hex');
}
