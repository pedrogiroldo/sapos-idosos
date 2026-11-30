import { ForbiddenException } from '@nestjs/common';
import twilio from 'twilio';

// A Twilio assina cada webhook com o TWILIO_AUTH_TOKEN sobre a URL pública exata
// (URL_PUBLICA + caminho + query) e os campos do formulário.
export function validarAssinatura(
  assinatura: string | undefined,
  caminhoComQuery: string,
  corpo: Record<string, string> | undefined,
): void {
  const token = process.env.TWILIO_AUTH_TOKEN ?? '';
  const base = process.env.URL_PUBLICA ?? '';
  if (!token || !base || !assinatura || !twilio.validateRequest(token, assinatura, `${base}${caminhoComQuery}`, corpo ?? {})) {
    throw new ForbiddenException();
  }
}
