import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';

import { ChamadasController, DispositivosController } from './chamadas.controller.js';
import { ChamadasService } from './chamadas.service.js';
import { ChaveGuard } from './chave.guard.js';
import { TelefoniaTwilio } from './telefonia-twilio.js';
import { TELEFONIA } from './tipos.js';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60 * 60 * 1000, limit: 5 }])],
  controllers: [DispositivosController, ChamadasController],
  providers: [ChamadasService, ChaveGuard, { provide: TELEFONIA, useClass: TelefoniaTwilio }],
  exports: [ChamadasService],
})
export class ChamadasModule {}
