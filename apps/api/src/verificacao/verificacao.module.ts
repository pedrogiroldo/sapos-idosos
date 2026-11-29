import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';

import { CLASSIFICADOR_IA } from './classificador-ia.js';
import { MastraClassificador } from './mastra-classificador.js';
import { VerificacaoController } from './verificacao.controller.js';
import { VerificacaoService } from './verificacao.service.js';

@Module({
  // Até 10 verificações por minuto por IP (protege a chave da IA).
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }])],
  controllers: [VerificacaoController],
  providers: [VerificacaoService, { provide: CLASSIFICADOR_IA, useClass: MastraClassificador }],
  exports: [VerificacaoService],
})
export class VerificacaoModule {}
