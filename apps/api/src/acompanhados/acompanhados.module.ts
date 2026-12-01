import { Module } from '@nestjs/common';

import { AcompanhadosController } from './acompanhados.controller.js';
import { AcompanhadosService } from './acompanhados.service.js';

@Module({ controllers: [AcompanhadosController], providers: [AcompanhadosService] })
export class AcompanhadosModule {}
