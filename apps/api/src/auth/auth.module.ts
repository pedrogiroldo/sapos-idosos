import { Global, Module } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { BETTER_AUTH, criarAuth } from './auth.js';
import { AuthController } from './auth.controller.js';
import { SessaoGuard } from './sessao.js';

// Global: o SessaoGuard é usado pelos controllers de outros módulos.
@Global()
@Module({
  controllers: [AuthController],
  providers: [{ provide: BETTER_AUTH, useFactory: criarAuth, inject: [PrismaService] }, SessaoGuard],
  exports: [BETTER_AUTH, SessaoGuard],
})
export class AuthModule {}
