import { Module } from '@nestjs/common';

import { NumerosModule } from './numeros/numeros.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({ imports: [PrismaModule, NumerosModule] })
export class AppModule {}
