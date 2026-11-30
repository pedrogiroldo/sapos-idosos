import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { esquemaRegra } from '@sapos/contratos';
import { z } from 'zod';

import { DispositivoAtual, type DispositivoDaSessao, Papel } from '../auth/sessao.js';
import { erroApi } from '../erro-api.js';
import { PareamentosService } from './pareamentos.service.js';

const corpoCodigo = z.object({ regra: esquemaRegra });
const corpoAceitar = z.object({ apelido: z.string().trim().min(1).max(30) });

@Controller('pareamentos')
export class PareamentosController {
  constructor(private readonly pareamentos: PareamentosService) {}

  @Post()
  @Papel('idoso')
  pedir(@DispositivoAtual() idoso: DispositivoDaSessao, @Body() corpo: unknown) {
    const lido = corpoCodigo.safeParse(corpo);
    if (!lido.success) throw erroApi(400, 'Mande { regra: "avisar" | "bloquear" }.');
    return this.pareamentos.pedirCodigo(idoso.id, lido.data.regra);
  }

  @Get('atual')
  @Papel('idoso')
  atual(@DispositivoAtual() idoso: DispositivoDaSessao) {
    return this.pareamentos.atual(idoso.id);
  }

  @Post(':codigo/aceitar')
  // São só 1 milhão de códigos: limita as tentativas por IP para ninguém adivinhar um.
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Papel('responsavel')
  aceitar(@DispositivoAtual() responsavel: DispositivoDaSessao, @Param('codigo') codigo: string, @Body() corpo: unknown) {
    const lido = corpoAceitar.safeParse(corpo);
    if (!lido.success) throw erroApi(400, 'Escreva como você chama essa pessoa (até 30 letras).');
    return this.pareamentos.aceitar(responsavel.id, codigo, lido.data.apelido);
  }
}
