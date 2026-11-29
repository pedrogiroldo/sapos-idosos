import { Module } from '@nestjs/common';

import { ChamadasModule } from '../chamadas/chamadas.module.js';
import { type Atendente, ATENDENTE } from './atendente.js';
import { TwimlController } from './twiml.controller.js';
import { TEMPOS_PADRAO, VOZ_TEMPOS, VozGateway } from './voz.gateway.js';

// Provisório até a Task 5: nunca decide nada, só devolve "sem certeza".
const atendenteProvisorio: Atendente = {
  responder: async () => ({ fala: '', decisao: 'sem_certeza', frase: 'Não deu para saber quem é.' }),
};

@Module({
  imports: [ChamadasModule],
  controllers: [TwimlController],
  providers: [
    VozGateway,
    { provide: ATENDENTE, useValue: atendenteProvisorio },
    { provide: VOZ_TEMPOS, useValue: TEMPOS_PADRAO },
  ],
})
export class VozModule {}
