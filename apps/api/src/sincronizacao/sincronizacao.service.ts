import { Injectable } from '@nestjs/common';
import type { ConfigEntrada, ConfigIdoso, CorpoSincronizar, Evento, RespostaSincronizar } from '@sapos/contratos';

import { PrismaService } from '../prisma/prisma.service.js';
import { GanchosPush } from '../push/ganchos-push.js';

@Injectable()
export class SincronizacaoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: GanchosPush,
  ) {}

  async sincronizar(idosoId: string, corpo: CorpoSincronizar): Promise<RespostaSincronizar> {
    const { novos, config } = await this.prisma.$transaction(async (tx) => {
      await tx.dispositivo.update({
        where: { id: idosoId },
        data: {
          estado: corpo.estado,
          regraAtual: corpo.regraAtual,
          versaoBase: corpo.versaoBase,
          vistoEm: new Date(),
        },
      });
      // O id vem do celular: reenviar não duplica, e só os novos voltam.
      const criados = corpo.eventos.length
        ? await tx.evento.createManyAndReturn({
            data: corpo.eventos.map((e) => ({
              id: e.id,
              idosoId,
              tipo: e.tipo,
              dados: e.dados,
              ocorridoEm: new Date(e.ocorridoEm),
            })),
            skipDuplicates: true,
            select: { id: true },
          })
        : [];
      const idsNovos = new Set(criados.map((c) => c.id));
      const guardada = await tx.configuracao.findUnique({ where: { idosoId } });
      const config: ConfigIdoso | null =
        // Diferente, não só maior: se o banco foi refeito, o celular pode ter uma versão maior que a do servidor.
        guardada && guardada.versao !== corpo.versaoConfig
          ? { ...(guardada.dados as ConfigEntrada), versao: guardada.versao }
          : null;
      return { novos: corpo.eventos.filter((e) => idsNovos.has(e.id)), config };
    });

    await this.avisarPush(idosoId, novos);
    return { eventosRecebidos: corpo.eventos.map((e) => e.id), config };
  }

  private async avisarPush(idosoId: string, eventos: Evento[]) {
    // O push ainda não existe; uma falha nele nunca pode fazer o celular reenviar.
    await this.push.aoReceberEventos(idosoId, eventos).catch(() => undefined);
  }
}
