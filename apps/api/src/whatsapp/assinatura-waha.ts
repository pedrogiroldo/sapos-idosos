import { createHmac, timingSafeEqual } from 'node:crypto';

const HEX_SHA512 = /^[0-9a-f]{128}$/i;

// O WAHA assina o corpo bruto com HMAC-SHA512 (hex) no cabeçalho X-Webhook-Hmac.
// Sem chave configurada, nada passa: assinar com chave vazia não abre a porta.
export function assinaturaWahaValida(corpoBruto: Buffer | undefined, assinatura: string | undefined, chave: string): boolean {
  if (!chave || !corpoBruto || !assinatura || !HEX_SHA512.test(assinatura)) return false;
  const esperada = createHmac('sha512', chave).update(corpoBruto).digest();
  return timingSafeEqual(esperada, Buffer.from(assinatura, 'hex'));
}
