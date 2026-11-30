import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

const UM_DIA = 24 * 60 * 60 * 1000;
const RETENCAO = 30 * UM_DIA;

// Apaga o que tem mais de 30 dias: ligações, eventos e testes de instalação.
// Roda ao subir e a cada 24 h; uma falha vai para o log (só o nome) e não derruba o app.
@Injectable()
export class LimpezaChamadas implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(LimpezaChamadas.name);
  private temporizador?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    void this.tentar();
    this.temporizador = setInterval(() => void this.tentar(), UM_DIA);
    this.temporizador.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.temporizador);
  }

  async limpar(agora = new Date()): Promise<{ chamadas: number; eventos: number }> {
    const limite = new Date(agora.getTime() - RETENCAO);
    const [chamadas, eventos] = await Promise.all([
      this.prisma.chamadaAssistida.deleteMany({ where: { criadaEm: { lt: limite } } }),
      this.prisma.eventoChamada.deleteMany({ where: { criadoEm: { lt: limite } } }),
      this.prisma.testeInstalacao.deleteMany({ where: { criadoEm: { lt: limite } } }),
    ]);
    return { chamadas: chamadas.count, eventos: eventos.count };
  }

  private async tentar(): Promise<void> {
    try {
      await this.limpar();
    } catch (erro) {
      this.log.error(`Limpeza de 30 dias falhou: ${(erro as Error).name}`);
    }
  }
}
