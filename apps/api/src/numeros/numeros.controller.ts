import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';

import { type BaseNumeros, NumerosService } from './numeros.service.js';

@Controller('numeros-denunciados')
export class NumerosController {
  constructor(private readonly numeros: NumerosService) {}

  @Get()
  base(@Query('desde', new ParseIntPipe({ optional: true })) desde?: number): Promise<BaseNumeros> {
    return this.numeros.base(desde);
  }
}
