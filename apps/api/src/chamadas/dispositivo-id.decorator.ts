import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

import type { Dispositivo } from '../generated/prisma/client.js';

// O id do celular da pessoa protegida, posto na requisição pelo SessaoGuard (`@Papel('idoso')`).
export const DispositivoId = createParamDecorator((_dados: unknown, contexto: ExecutionContext): string => {
  const req = contexto.switchToHttp().getRequest<Request & { dispositivo: Dispositivo }>();
  return req.dispositivo.id;
});
