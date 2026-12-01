import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { esquemaConfigEntrada } from '@sapos/contratos';
import { z } from 'zod';

import { DispositivoAtual, type DispositivoDaSessao, Papel } from '../auth/sessao.js';
import { erroApi } from '../erro-api.js';
import { AcompanhadosService } from './acompanhados.service.js';

const consultaEventos = z.object({
  antes: z.iso.datetime().optional(),
  limite: z.coerce.number().int().min(1).max(100).default(50),
});

@Controller('acompanhados')
@Papel('responsavel')
export class AcompanhadosController {
  constructor(private readonly acompanhados: AcompanhadosService) {}

  @Get()
  listar(@DispositivoAtual() r: DispositivoDaSessao) {
    return this.acompanhados.listar(r.id);
  }

  @Get(':idosoId')
  detalhe(@DispositivoAtual() r: DispositivoDaSessao, @Param('idosoId') idosoId: string) {
    return this.acompanhados.detalhe(r.id, idosoId);
  }

  @Get(':idosoId/eventos')
  eventos(@DispositivoAtual() r: DispositivoDaSessao, @Param('idosoId') idosoId: string, @Query() consulta: unknown) {
    const lida = consultaEventos.safeParse(consulta);
    if (!lida.success) throw erroApi(400, 'Use antes=<data ISO> e limite de 1 a 100.');
    const { antes, limite } = lida.data;
    return this.acompanhados.eventos(r.id, idosoId, antes ? new Date(antes) : undefined, limite);
  }

  @Get(':idosoId/config')
  lerConfig(@DispositivoAtual() r: DispositivoDaSessao, @Param('idosoId') idosoId: string) {
    return this.acompanhados.lerConfig(r.id, idosoId);
  }

  @Put(':idosoId/config')
  async gravarConfig(
    @DispositivoAtual() r: DispositivoDaSessao,
    @Param('idosoId') idosoId: string,
    @Body() corpo: unknown,
  ) {
    const lida = esquemaConfigEntrada.safeParse(corpo);
    // Confere o acompanhamento antes de dizer se o corpo é válido: quem não acompanha recebe 404.
    if (!lida.success) {
      await this.acompanhados.lerConfig(r.id, idosoId);
      throw erroApi(400, 'Configuração inválida.');
    }
    return this.acompanhados.gravarConfig(r.id, idosoId, lida.data);
  }

  @Post(':idosoId/codigo-destravar')
  trocarCodigoDestravar(@DispositivoAtual() r: DispositivoDaSessao, @Param('idosoId') idosoId: string) {
    return this.acompanhados.trocarCodigoDestravar(r.id, idosoId);
  }

  @Delete(':idosoId')
  @HttpCode(204)
  async desfazer(@DispositivoAtual() r: DispositivoDaSessao, @Param('idosoId') idosoId: string) {
    await this.acompanhados.desfazer(r.id, idosoId);
  }
}
