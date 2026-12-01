import { Body, Controller, Post } from '@nestjs/common';
import { z } from 'zod';

import { ComSessao, UsuarioAtual } from '../auth/sessao.js';
import { erroApi } from '../erro-api.js';
import { DispositivosService } from './dispositivos.service.js';

const corpoSchema = z.object({ papel: z.enum(['idoso', 'responsavel']) });

@Controller('dispositivos')
@ComSessao()
export class DispositivosController {
  constructor(private readonly dispositivos: DispositivosService) {}

  @Post()
  registrar(@UsuarioAtual() usuarioId: string, @Body() corpo: unknown) {
    const lido = corpoSchema.safeParse(corpo);
    if (!lido.success) throw erroApi(400, 'Escolha "idoso" ou "responsavel".');
    return this.dispositivos.registrar(usuarioId, lido.data.papel);
  }
}
