import {
  applyDecorators,
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';

import { Papel } from '../auth/sessao.js';
import { ChamadasService, type EventoChamadaDados, modoEntrada } from './chamadas.service.js';
import { DispositivoId } from './dispositivo-id.decorator.js';
import { normalizarTelefone } from './telefone.js';

const configSchema = z.object({
  telefone: z.string().transform((t, ctx) => {
    const normalizado = normalizarTelefone(t);
    if (!normalizado) ctx.addIssue({ code: 'custom', message: 'telefone inválido' });
    return normalizado ?? '';
  }),
  tratamento: z.string().trim().min(1).max(60),
  ativa: z.boolean(),
});
const pedidoSchema = z.object({ numeroOrigem: z.string().trim().min(1).max(40).optional() });
const resultadoSchema = z.object({ resultado: z.enum(['atendeu', 'recusou', 'desistiu', 'falhou']) });

const testeSchema = z.object({ passou: z.boolean() });

function ler<T>(schema: z.ZodType<T>, corpo: unknown, mensagem: string): T {
  const lido = schema.safeParse(corpo ?? {});
  if (!lido.success) throw new BadRequestException(mensagem);
  return lido.data;
}

// Teto por IP nas rotas que fazem a Twilio ligar. Antes da integração ele vinha da criação da chave
// (5 por hora por IP, 6 ligações por chave = 30); com sessões anônimas sem limite, vale aqui direto.
// Folgado porque vários celulares de operadora saem pelo mesmo IP. Conta só pedidos com sessão de idoso
// (o guard da sessão, na classe, roda antes).
const UMA_HORA_MS = 60 * 60 * 1000;
const limitePorIp = () => Number(process.env.LIMITE_CHAMADAS_POR_IP) || 30;
const LimiteDeLigacoes = () =>
  applyDecorators(UseGuards(ThrottlerGuard), Throttle({ default: { limit: limitePorIp, ttl: UMA_HORA_MS } }));

// Só o celular da pessoa protegida, pela sessão do Better Auth (o mesmo do modo responsável).
@Controller('chamadas')
@Papel('idoso')
export class ChamadasController {
  constructor(private readonly chamadas: ChamadasService) {}

  @Put('config')
  @HttpCode(200)
  async salvarConfig(@DispositivoId() dispositivoId: string, @Body() corpo: unknown): Promise<void> {
    const config = ler(configSchema, corpo, 'Mande { telefone (com DDD), tratamento, ativa }.');
    await this.chamadas.salvarConfig(dispositivoId, config);
  }

  @Get('config')
  async config(@DispositivoId() dispositivoId: string) {
    const config = await this.chamadas.buscarConfig(dispositivoId);
    return {
      ...config,
      numeroAssistente: process.env.TWILIO_NUMERO,
      contaDeTeste: process.env.TWILIO_CONTA_DE_TESTE === 'true',
      modo: modoEntrada(),
      // O que o celular disca (pode ter 00 + operadora); TWILIO_NUMERO é o que aparece de volta.
      numeroDiscagem: process.env.TWILIO_NUMERO_DISCAGEM || process.env.TWILIO_NUMERO,
    };
  }

  @Post()
  @LimiteDeLigacoes()
  pedir(@DispositivoId() dispositivoId: string, @Body() corpo: unknown): Promise<{ id: string }> {
    const { numeroOrigem } = ler(pedidoSchema, corpo, 'Mande { numeroOrigem? } como texto.');
    return this.chamadas.pedir(dispositivoId, numeroOrigem);
  }

  // Antes de ":id", para "teste" não ser tomado por um id.
  @Post('teste')
  @LimiteDeLigacoes()
  pedirTeste(@DispositivoId() dispositivoId: string): Promise<{ id: string }> {
    return this.chamadas.pedirTeste(dispositivoId);
  }

  @Post('teste/:id/resultado')
  @HttpCode(204)
  resultadoTeste(@DispositivoId() dispositivoId: string, @Param('id') id: string, @Body() corpo: unknown): Promise<void> {
    const { passou } = ler(testeSchema, corpo, 'Mande { passou: true | false }.');
    return this.chamadas.resultadoTeste(dispositivoId, id, passou);
  }

  // Antes de ":id", para "eventos" não ser tomado por um id.
  @Get('eventos')
  eventos(@DispositivoId() dispositivoId: string, @Query('desde') desde?: string): Promise<EventoChamadaDados[]> {
    const data = desde === undefined ? undefined : new Date(desde);
    if (data && Number.isNaN(data.getTime())) throw new BadRequestException('"desde" deve ser uma data ISO.');
    return this.chamadas.eventos(dispositivoId, data);
  }

  @Get(':id')
  buscar(@DispositivoId() dispositivoId: string, @Param('id') id: string) {
    return this.chamadas.buscar(dispositivoId, id);
  }

  @Post(':id/mesclada')
  @HttpCode(204)
  mesclada(@DispositivoId() dispositivoId: string, @Param('id') id: string): Promise<void> {
    return this.chamadas.mesclada(dispositivoId, id);
  }

  @Post(':id/resultado')
  @HttpCode(204)
  resultado(@DispositivoId() dispositivoId: string, @Param('id') id: string, @Body() corpo: unknown): Promise<void> {
    const { resultado } = ler(resultadoSchema, corpo, 'Mande { resultado: atendeu | recusou | desistiu | falhou }.');
    return this.chamadas.resultado(dispositivoId, id, resultado);
  }
}
