import { Logger } from '@nestjs/common';

import { ErroWaha } from './waha-enviador.js';
import { WhatsappController } from './whatsapp.controller.js';

describe('WhatsappController (log)', () => {
  it('erro de envio não leva o número para o log', async () => {
    const erroLog = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const enviador = {
      enviar: vi.fn().mockRejectedValue(new ErroWaha(422)),
    };
    const controller = new WhatsappController({ verificar: vi.fn() } as never, enviador);
    await (controller as unknown as { responder(p: string, t: string): Promise<void> }).responder(
      '5511900000099@c.us',
      'oi',
    );
    expect(erroLog).toHaveBeenCalledTimes(1);
    expect(String(erroLog.mock.calls[0][0])).not.toContain('5511900000099');
    expect(String(erroLog.mock.calls[0][0])).toContain('422');
  });
});
