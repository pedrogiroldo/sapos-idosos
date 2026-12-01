import { BadRequestException, Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { LIMITE_TEXTO, type ResultadoVerificacao } from '@sapos/regras';
import { z } from 'zod';

import { VerificacaoService } from './verificacao.service.js';

const corpoSchema = z.object({ texto: z.string().trim().min(1).max(LIMITE_TEXTO) });

@Controller('verificacoes')
@UseGuards(ThrottlerGuard)
export class VerificacaoController {
  constructor(private readonly verificacao: VerificacaoService) {}

  @Post()
  @HttpCode(200)
  verificar(@Body() corpo: unknown): Promise<ResultadoVerificacao> {
    const lido = corpoSchema.safeParse(corpo);
    if (!lido.success) throw new BadRequestException(`Mande { texto } com 1 a ${LIMITE_TEXTO} caracteres.`);
    return this.verificacao.verificar(lido.data.texto, 'app');
  }
}
