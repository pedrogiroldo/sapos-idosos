import { Injectable } from '@nestjs/common';
import twilio from 'twilio';

import type { Telefonia } from './tipos.js';

// Liga pela API REST da Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_NUMERO, URL_PUBLICA).
// Sem `Record`: a ligação nunca é gravada. Limite de 180 s por chamada.
@Injectable()
export class TelefoniaTwilio implements Telefonia {
  private cliente?: ReturnType<typeof twilio>;

  private twilio() {
    return (this.cliente ??= twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN));
  }

  async ligar({ para, chamadaId }: { para: string; chamadaId: string }): Promise<{ sid: string }> {
    const chamada = await this.twilio().calls.create({
      to: para,
      from: process.env.TWILIO_NUMERO ?? '',
      url: `${process.env.URL_PUBLICA}/voz/twiml?chamada=${encodeURIComponent(chamadaId)}`,
      statusCallback: `${process.env.URL_PUBLICA}/voz/status`,
      timeLimit: 180,
    });
    return { sid: chamada.sid };
  }

  async desligar(sid: string): Promise<void> {
    await this.twilio().calls(sid).update({ status: 'completed' });
  }
}
