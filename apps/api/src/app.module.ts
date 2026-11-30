import { Module } from '@nestjs/common';

import { AcompanhadosModule } from './acompanhados/acompanhados.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ChamadasModule } from './chamadas/chamadas.module.js';
import { DispositivosModule } from './dispositivos/dispositivos.module.js';
import { NumerosModule } from './numeros/numeros.module.js';
import { PareamentosModule } from './pareamentos/pareamentos.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PushModule } from './push/push.module.js';
import { SincronizacaoModule } from './sincronizacao/sincronizacao.module.js';
import { VerificacaoModule } from './verificacao/verificacao.module.js';
import { VozModule } from './voz/voz.module.js';
import { WhatsappModule } from './whatsapp/whatsapp.module.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    PushModule,
    NumerosModule,
    VerificacaoModule,
    WhatsappModule,
    DispositivosModule,
    PareamentosModule,
    SincronizacaoModule,
    AcompanhadosModule,
    ChamadasModule,
    VozModule,
  ],
})
export class AppModule {}
