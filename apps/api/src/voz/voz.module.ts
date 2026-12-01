import { Module } from '@nestjs/common';

import { AtendenteModule } from '../atendente/atendente.module.js';
import { ChamadasModule } from '../chamadas/chamadas.module.js';
import { TwimlController } from './twiml.controller.js';
import { TEMPOS_PADRAO, VOZ_TEMPOS, VozGateway } from './voz.gateway.js';

@Module({
  imports: [ChamadasModule, AtendenteModule],
  controllers: [TwimlController],
  providers: [VozGateway, { provide: VOZ_TEMPOS, useValue: TEMPOS_PADRAO }],
})
export class VozModule {}
