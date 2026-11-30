import { Injectable } from '@nestjs/common';

import type { EnviadorWhatsapp } from './enviador-whatsapp.js';

const PRAZO_MS = 10_000;

// Só o status HTTP: o corpo da resposta do WAHA pode citar o número.
export class ErroWaha extends Error {
  constructor(readonly code: number) {
    super(`WAHA respondeu ${code}`);
    this.name = 'ErroWaha';
  }
}

// Envia pelo WAHA (WAHA_URL, WAHA_API_KEY, WAHA_SESSAO).
@Injectable()
export class WahaEnviador implements EnviadorWhatsapp {
  async enviar(para: string, texto: string): Promise<void> {
    const session = process.env.WAHA_SESSAO || 'default';
    // Marcar como lido antes de responder é o que o WAHA pede para não parecer robô; se falhar, envia mesmo assim.
    try {
      await this.chamar('sendSeen', { session, chatId: para });
    } catch {
      // segue para o envio
    }
    const resposta = await this.chamar('sendText', { session, chatId: para, text: texto });
    if (!resposta.ok) throw new ErroWaha(resposta.status);
  }

  private chamar(rota: string, corpo: object) {
    const base = (process.env.WAHA_URL ?? '').replace(/\/+$/, '');
    return fetch(`${base}/api/${rota}`, {
      method: 'POST',
      headers: { 'X-Api-Key': process.env.WAHA_API_KEY ?? '', 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(PRAZO_MS),
    });
  }
}
