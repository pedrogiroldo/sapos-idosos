import { createHmac } from 'node:crypto';

import { assinaturaWahaValida } from './assinatura-waha.js';

const CORPO = Buffer.from('{"event":"message","session":"default"}');
const hmac = (chave: string, corpo: Buffer = CORPO) => createHmac('sha512', chave).update(corpo).digest('hex');

describe('assinaturaWahaValida', () => {
  it('aceita o HMAC certo', () => {
    expect(assinaturaWahaValida(CORPO, hmac('chave'), 'chave')).toBe(true);
  });

  it('recusa HMAC de outra chave', () => {
    expect(assinaturaWahaValida(CORPO, hmac('outra'), 'chave')).toBe(false);
  });

  it.each([undefined, 'abc', 'z'.repeat(128)])('recusa cabeçalho ausente, curto ou que não é hex (%s)', (assinatura) => {
    expect(assinaturaWahaValida(CORPO, assinatura, 'chave')).toBe(false);
  });

  it('recusa sempre quando a chave está vazia', () => {
    expect(assinaturaWahaValida(CORPO, hmac(''), '')).toBe(false);
  });

  it('recusa corpo ausente', () => {
    expect(assinaturaWahaValida(undefined, hmac('chave'), 'chave')).toBe(false);
  });
});
