import { Module } from '@nestjs/common';

import { ATENDENTE } from '../voz/atendente.js';
import { AtendenteMastra } from './atendente-mastra.js';
import {
  CLASSIFICADOR_ATENDENTE,
  ClassificadorMastra,
} from './classificador-atendente.js';
import { MotorRegras } from './motor-regras.js';
import { MOTOR_VERIFICACAO } from './motor-verificacao.js';

@Module({
  providers: [
    { provide: MOTOR_VERIFICACAO, useClass: MotorRegras },
    { provide: CLASSIFICADOR_ATENDENTE, useClass: ClassificadorMastra },
    { provide: ATENDENTE, useClass: AtendenteMastra },
  ],
  exports: [ATENDENTE],
})
export class AtendenteModule {}
