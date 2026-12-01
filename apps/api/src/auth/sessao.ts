// Guard de sessão e decorators do modo responsável.
import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';

import type { Dispositivo } from '../generated/prisma/client.js';
import { erroApi } from '../erro-api.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type Auth, BETTER_AUTH } from './auth.js';

export type PapelDispositivo = 'idoso' | 'responsavel';
export type DispositivoDaSessao = Dispositivo;
type PedidoComSessao = Request & { usuarioId?: string; dispositivo?: Dispositivo };

const CHAVE_PAPEL = 'papel-dispositivo';
export const MENSAGEM_SEM_MODO = 'Escolha o modo primeiro';

@Injectable()
export class SessaoGuard implements CanActivate {
  constructor(
    @Inject(BETTER_AUTH) private readonly auth: Auth,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const pedido = contexto.switchToHttp().getRequest<PedidoComSessao>();
    // Só o token conta: um cookie nunca autentica (a API não emite cookies; ver auth.controller.ts).
    const headers = fromNodeHeaders(pedido.headers);
    headers.delete('cookie');
    // Sem .catch: uma falha (ex.: banco fora do ar) vira 500. Um 401 faria o app trocar de identidade.
    const sessao = await this.auth.api.getSession({ headers });
    if (!sessao) throw erroApi(401, 'Sessão vencida. Abra o app de novo.');
    pedido.usuarioId = sessao.user.id;

    const papel = this.reflector.getAllAndOverride<PapelDispositivo | undefined>(CHAVE_PAPEL, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (!papel) return true;
    const dispositivo = await this.prisma.dispositivo.findUnique({ where: { usuarioId: sessao.user.id } });
    if (!dispositivo) throw erroApi(409, MENSAGEM_SEM_MODO);
    if (dispositivo.papel !== papel) throw erroApi(403, 'Isso é feito no outro celular.');
    pedido.dispositivo = dispositivo;
    return true;
  }
}

/** Exige sessão (sem exigir modo escolhido). */
export const ComSessao = () => UseGuards(SessaoGuard);

/** Exige sessão e um dispositivo com esse papel: sem dispositivo 409, papel errado 403. */
export const Papel = (papel: PapelDispositivo) => applyDecorators(SetMetadata(CHAVE_PAPEL, papel), UseGuards(SessaoGuard));

/** O `Dispositivo` da sessão. Só nas rotas com `@Papel(...)`. */
export const DispositivoAtual = createParamDecorator((_: unknown, contexto: ExecutionContext): Dispositivo => {
  const dispositivo = contexto.switchToHttp().getRequest<PedidoComSessao>().dispositivo;
  if (!dispositivo) throw erroApi(409, MENSAGEM_SEM_MODO);
  return dispositivo;
});

/** O id do usuário do Better Auth. Só nas rotas com `@ComSessao()` ou `@Papel(...)`. */
export const UsuarioAtual = createParamDecorator((_: unknown, contexto: ExecutionContext): string => {
  const id = contexto.switchToHttp().getRequest<PedidoComSessao>().usuarioId;
  if (!id) throw erroApi(401, 'Sessão vencida. Abra o app de novo.');
  return id;
});
