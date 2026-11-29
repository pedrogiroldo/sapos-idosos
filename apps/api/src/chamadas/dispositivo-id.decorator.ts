import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

// O id do aparelho, posto na requisição pelo ChaveGuard.
export const DispositivoId = createParamDecorator((_dados: unknown, contexto: ExecutionContext): string => {
  const req = contexto.switchToHttp().getRequest<Request & { dispositivoId: string }>();
  return req.dispositivoId;
});
