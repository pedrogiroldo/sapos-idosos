import { Module } from '@nestjs/common';

import { NumerosController } from './numeros.controller.js';
import { NumerosService } from './numeros.service.js';

@Module({ controllers: [NumerosController], providers: [NumerosService] })
export class NumerosModule {}
