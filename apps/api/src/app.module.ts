import { Module } from '@nestjs/common';

import { NumerosModule } from './numeros/numeros.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { VerificacaoModule } from './verificacao/verificacao.module.js';

@Module({ imports: [PrismaModule, NumerosModule, VerificacaoModule] })
export class AppModule {}
