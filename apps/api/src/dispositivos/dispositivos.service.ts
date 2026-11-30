import { Injectable } from '@nestjs/common';

import type { PapelDispositivo } from '../auth/sessao.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class DispositivosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Idempotente. Trocar o papel desfaz os acompanhamentos e códigos do papel antigo. */
  async registrar(usuarioId: string, papel: PapelDispositivo): Promise<{ id: string; papel: PapelDispositivo }> {
    return this.prisma.$transaction(async (tx) => {
      const atual = await tx.dispositivo.findUnique({ where: { usuarioId } });
      if (atual?.papel === papel) return { id: atual.id, papel };
      if (atual) {
        await tx.acompanhamento.deleteMany({ where: { OR: [{ idosoId: atual.id }, { responsavelId: atual.id }] } });
        await tx.pareamento.deleteMany({ where: { idosoId: atual.id } });
        const trocado = await tx.dispositivo.update({ where: { id: atual.id }, data: { papel } });
        return { id: trocado.id, papel };
      }
      const novo = await tx.dispositivo.create({ data: { usuarioId, papel } });
      return { id: novo.id, papel };
    });
  }
}
