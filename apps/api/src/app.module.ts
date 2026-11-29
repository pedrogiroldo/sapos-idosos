import { Module } from '@nestjs/common';

import { ChamadasModule } from './chamadas/chamadas.module.js';
import { NumerosModule } from './numeros/numeros.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { VerificacaoModule } from './verificacao/verificacao.module.js';
import { VozModule } from './voz/voz.module.js';
import { WhatsappModule } from './whatsapp/whatsapp.module.js';

@Module({ imports: [PrismaModule, NumerosModule, VerificacaoModule, WhatsappModule, ChamadasModule, VozModule] })
export class AppModule {}
