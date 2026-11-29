import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';

import { ChamadasController, DispositivosController } from './chamadas.controller.js';
import { ATRASO_TESTE_MS, ChamadasService } from './chamadas.service.js';
import { ChaveGuard } from './chave.guard.js';
import { LimpezaChamadas } from './limpeza.js';
import { TelefoniaTwilio } from './telefonia-twilio.js';
import { TELEFONIA } from './tipos.js';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60 * 60 * 1000, limit: 5 }])],
  controllers: [DispositivosController, ChamadasController],
  providers: [
    ChamadasService,
    ChaveGuard,
    LimpezaChamadas,
    { provide: ATRASO_TESTE_MS, useValue: 6000 },
    { provide: TELEFONIA, useClass: TelefoniaTwilio },
  ],
  exports: [ChamadasService],
})
export class ChamadasModule {}
