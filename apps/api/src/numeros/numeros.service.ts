import { Injectable } from '@nestjs/common';
import type { TipoGolpe } from '@sapos/regras';

import { PrismaService } from '../prisma/prisma.service.js';

export type BaseNumeros = { versao: number; numeros: { numero: string; tipo: TipoGolpe }[] };

@Injectable()
export class NumerosService {
  constructor(private readonly prisma: PrismaService) {}

  // Sempre a lista inteira (o app troca a base de uma vez); vazia se o app já está na versão atual.
  async base(desde?: number): Promise<BaseNumeros> {
    const registro = await this.prisma.baseVersao.findUnique({ where: { id: 1 } });
    const versao = registro?.versao ?? 0;
    if (desde === versao) return { versao, numeros: [] };
    const numeros = await this.prisma.numeroDenunciado.findMany({
      select: { numero: true, tipo: true },
      orderBy: { numero: 'asc' },
    });
    return { versao, numeros: numeros.map((n) => ({ numero: n.numero, tipo: n.tipo as TipoGolpe })) };
  }
}
