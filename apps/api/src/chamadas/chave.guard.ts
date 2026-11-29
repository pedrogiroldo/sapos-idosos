import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

import { PrismaService } from '../prisma/prisma.service.js';
import { hashDaChave } from './chaves.js';

// Exige `Authorization: Bearer <chave>` de um aparelho registrado.
@Injectable()
export class ChaveGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const req = contexto.switchToHttp().getRequest<Request & { dispositivoId?: string }>();
    const [tipo, chave] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !chave) throw new UnauthorizedException();
    const dispositivo = await this.prisma.dispositivo.findUnique({ where: { chaveHash: hashDaChave(chave) } });
    if (!dispositivo) throw new UnauthorizedException();
    req.dispositivoId = dispositivo.id;
    return true;
  }
}
