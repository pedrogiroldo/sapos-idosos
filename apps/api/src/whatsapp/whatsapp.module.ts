import { Module } from '@nestjs/common';

import { VerificacaoModule } from '../verificacao/verificacao.module.js';
import { ENVIADOR_WHATSAPP } from './enviador-whatsapp.js';
import { TwilioEnviador } from './twilio-enviador.js';
import { WhatsappController } from './whatsapp.controller.js';

@Module({
  imports: [VerificacaoModule],
  controllers: [WhatsappController],
  providers: [{ provide: ENVIADOR_WHATSAPP, useClass: TwilioEnviador }],
})
export class WhatsappModule {}
