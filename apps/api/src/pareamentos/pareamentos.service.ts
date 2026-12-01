import { randomInt } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { configPadrao, type Destravar, type PareamentoAtual, type Regra } from '@sapos/contratos';

import { garantirCodigo } from '../destravar/destravar.js';
import { erroApi } from '../erro-api.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const VALIDADE_MS = 10 * 60_000;
export const ERRO_CODIGO = {
  errado: 'Código errado. Confira os 6 números.',
  venceu: 'Esse código venceu. Peça um novo no celular da pessoa.',
  usado: 'Esse código já foi usado. Peça um novo no celular da pessoa.',
} as const;

@Injectable()
export class PareamentosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Novo código para o idoso; o anterior ainda não usado deixa de valer. */
  async pedirCodigo(idosoId: string, regra: Regra): Promise<{ codigo: string; expiraEm: string }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.dispositivo.update({ where: { id: idosoId }, data: { regraAtual: regra } });
      await tx.pareamento.deleteMany({ where: { idosoId, usadoEm: null } });
      if (!(await tx.configuracao.findUnique({ where: { idosoId } }))) {
        const { versao, ...dados } = configPadrao(regra);
        await tx.configuracao.create({ data: { idosoId, versao, dados } });
      }
      const codigo = await this.codigoLivre(tx);
      const expiraEm = new Date(Date.now() + VALIDADE_MS);
      await tx.pareamento.create({ data: { codigo, idosoId, expiraEm } });
      return { codigo, expiraEm: expiraEm.toISOString() };
    });
  }

  /**
   * `pareado`: o último código pedido já foi usado (não "tem alguém"), para a tela do código
   * esperar o novo familiar mesmo quando outro já acompanha. Sem apelido: ele é do responsável.
   */
  async atual(idosoId: string): Promise<PareamentoAtual> {
    const [ultimo, totalResponsaveis] = await Promise.all([
      this.prisma.pareamento.findFirst({ where: { idosoId }, orderBy: { criadoEm: 'desc' } }),
      this.prisma.acompanhamento.count({ where: { idosoId } }),
    ]);
    const pareado = !!ultimo?.usadoEm;
    // Nunca o código em texto: o celular só recebe sal e hash.
    const destravar = pareado ? await this.destravar(idosoId) : null;
    return { pareado, totalResponsaveis, destravar };
  }

  async aceitar(responsavelId: string, codigo: string, apelido: string): Promise<{ idosoId: string }> {
    if (!/^\d{6}$/.test(codigo)) throw erroApi(400, ERRO_CODIGO.errado);
    const pareamento = await this.prisma.pareamento.findFirst({ where: { codigo }, orderBy: { criadoEm: 'desc' } });
    if (!pareamento) throw erroApi(400, ERRO_CODIGO.errado);
    if (pareamento.usadoEm) throw erroApi(400, ERRO_CODIGO.usado);
    if (pareamento.expiraEm.getTime() <= Date.now()) throw erroApi(400, ERRO_CODIGO.venceu);

    const { idosoId } = pareamento;
    await this.prisma.$transaction(async (tx) => {
      // Só um aceite por código, mesmo com dois responsáveis digitando ao mesmo tempo.
      const marcado = await tx.pareamento.updateMany({
        where: { id: pareamento.id, usadoEm: null },
        data: { usadoEm: new Date() },
      });
      if (marcado.count === 0) throw erroApi(400, ERRO_CODIGO.usado);
      await tx.acompanhamento.upsert({
        where: { responsavelId_idosoId: { responsavelId, idosoId } },
        create: { responsavelId, idosoId, apelido },
        update: { apelido },
      });
      await garantirCodigo(tx, idosoId);
    });
    return { idosoId };
  }

  private async destravar(idosoId: string): Promise<Destravar> {
    const { sal, hash } = await garantirCodigo(this.prisma, idosoId);
    return { sal, hash };
  }

  private async codigoLivre(tx: Prisma.TransactionClient): Promise<string> {
    for (;;) {
      const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const ativo = await tx.pareamento.findFirst({
        where: { codigo, usadoEm: null, expiraEm: { gt: new Date() } },
      });
      if (!ativo) return codigo;
    }
  }
}
