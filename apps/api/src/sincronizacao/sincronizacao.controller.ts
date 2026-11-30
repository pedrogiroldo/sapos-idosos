import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { esquemaCorpoSincronizar } from '@sapos/contratos';

import { DispositivoAtual, type DispositivoDaSessao, Papel } from '../auth/sessao.js';
import { erroApi } from '../erro-api.js';
import { SincronizacaoService } from './sincronizacao.service.js';

@Controller('sincronizar')
export class SincronizacaoController {
  constructor(private readonly sincronizacao: SincronizacaoService) {}

  @Post()
  @HttpCode(200)
  @Papel('idoso')
  sincronizar(@DispositivoAtual() idoso: DispositivoDaSessao, @Body() corpo: unknown) {
    const lido = esquemaCorpoSincronizar.safeParse(corpo);
    if (!lido.success) throw erroApi(400, 'Dados da sincronização inválidos.');
    return this.sincronizacao.sincronizar(idoso.id, lido.data);
  }
}
