import { Injectable } from '@nestjs/common';
import twilio from 'twilio';

import type { EnviadorWhatsapp } from './enviador-whatsapp.js';

// Envia pela API REST da Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM).
@Injectable()
export class TwilioEnviador implements EnviadorWhatsapp {
  private cliente?: ReturnType<typeof twilio>;

  async enviar(para: string, texto: string): Promise<void> {
    this.cliente ??= twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await this.cliente.messages.create({ from: process.env.TWILIO_WHATSAPP_FROM, to: para, body: texto });
  }
}
