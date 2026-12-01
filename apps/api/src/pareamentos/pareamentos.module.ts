import { Module } from '@nestjs/common';

import { PareamentosController } from './pareamentos.controller.js';
import { PareamentosService } from './pareamentos.service.js';

@Module({ controllers: [PareamentosController], providers: [PareamentosService] })
export class PareamentosModule {}
