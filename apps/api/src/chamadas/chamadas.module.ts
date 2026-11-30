import { Module } from '@nestjs/common';

import { ChamadasController } from './chamadas.controller.js';
import { ATRASO_TESTE_MS, ChamadasService } from './chamadas.service.js';
import { LimpezaChamadas } from './limpeza.js';
import { TelefoniaTwilio } from './telefonia-twilio.js';
import { TELEFONIA } from './tipos.js';

@Module({
  controllers: [ChamadasController],
  providers: [
    ChamadasService,
    LimpezaChamadas,
    { provide: ATRASO_TESTE_MS, useValue: 6000 },
    { provide: TELEFONIA, useClass: TelefoniaTwilio },
  ],
  exports: [ChamadasService],
})
export class ChamadasModule {}
