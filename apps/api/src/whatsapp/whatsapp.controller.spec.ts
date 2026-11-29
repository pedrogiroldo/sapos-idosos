import { Logger } from '@nestjs/common';

import { WhatsappController } from './whatsapp.controller.js';

describe('WhatsappController (log)', () => {
  it('erro de envio não leva o número para o log', async () => {
    const erroLog = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const enviador = {
      enviar: vi.fn().mockRejectedValue(
        Object.assign(new Error("The 'To' number whatsapp:+5511900000099 is not a valid phone number."), { code: 21211 }),
      ),
    };
    const controller = new WhatsappController({ verificar: vi.fn() } as never, enviador);
    await (controller as unknown as { responder(p: string, t: string): Promise<void> }).responder(
      'whatsapp:+5511900000099',
      'oi',
    );
    expect(erroLog).toHaveBeenCalledTimes(1);
    expect(String(erroLog.mock.calls[0][0])).not.toContain('5511900000099');
    expect(String(erroLog.mock.calls[0][0])).toContain('21211');
  });
});
