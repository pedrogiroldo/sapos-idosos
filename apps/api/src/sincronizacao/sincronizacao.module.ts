import { Module } from '@nestjs/common';

import { SincronizacaoController } from './sincronizacao.controller.js';
import { SincronizacaoService } from './sincronizacao.service.js';

@Module({ controllers: [SincronizacaoController], providers: [SincronizacaoService] })
export class SincronizacaoModule {}
