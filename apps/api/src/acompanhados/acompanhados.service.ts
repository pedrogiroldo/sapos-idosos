import { Injectable } from '@nestjs/common';
import type {
  Acompanhado,
  CodigoDestravar,
  ConfigEntrada,
  ConfigIdoso,
  DetalheAcompanhado,
  EstadoProtecao,
  Evento,
  Regra,
} from '@sapos/contratos';

import { garantirCodigo, trocarCodigo } from '../destravar/destravar.js';
import { erroApi } from '../erro-api.js';
import type { Dispositivo, Evento as LinhaEvento } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { GanchosPush } from '../push/ganchos-push.js';

const NAO_ENCONTRADA = 'Pessoa não encontrada.';

/** Meia-noite de hoje em São Paulo. O Brasil não tem horário de verão desde 2019: UTC−3 o ano todo. */
export function inicioDoDiaEmSaoPaulo(agora = new Date()): Date {
  const dia = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
  return new Date(`${dia}T00:00:00-03:00`);
}

const paraEvento = (e: LinhaEvento): Evento =>
  ({ id: e.id, tipo: e.tipo, ocorridoEm: e.ocorridoEm.toISOString(), dados: e.dados }) as Evento;

const ehGolpe = (e: Evento) =>
  e.tipo === 'ligacao_avisada' ||
  e.tipo === 'ligacao_bloqueada' ||
  e.tipo === 'mensagem_bloqueada' ||
  e.tipo === 'mensagem_avisada' ||
  (e.tipo === 'mensagem_conferida' && e.dados.veredito === 'golpe');

@Injectable()
export class AcompanhadosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: GanchosPush,
  ) {}

  async listar(responsavelId: string): Promise<Acompanhado[]> {
    const lista = await this.prisma.acompanhamento.findMany({
      where: { responsavelId },
      include: { idoso: true },
      orderBy: { apelido: 'asc' },
    });
    const hoje = await this.eventosDeHoje(lista.map((a) => a.idosoId));
    return lista.map((a) => this.resumo(a.apelido, a.idoso, hoje.get(a.idosoId) ?? []));
  }

  async detalhe(responsavelId: string, idosoId: string): Promise<DetalheAcompanhado> {
    const a = await this.acompanhamento(responsavelId, idosoId);
    const eventosHoje = (await this.eventosDeHoje([idosoId])).get(idosoId) ?? [];
    const { codigo } = await garantirCodigo(this.prisma, idosoId);
    return {
      ...this.resumo(a.apelido, a.idoso, eventosHoje),
      versaoBase: a.idoso.versaoBase ?? 0,
      eventosHoje,
      codigoDestravar: codigo,
    };
  }

  async trocarCodigoDestravar(responsavelId: string, idosoId: string): Promise<CodigoDestravar> {
    await this.acompanhamento(responsavelId, idosoId);
    return { codigoDestravar: await trocarCodigo(this.prisma, idosoId) };
  }

  async eventos(responsavelId: string, idosoId: string, antes: Date | undefined, limite: number): Promise<Evento[]> {
    await this.acompanhamento(responsavelId, idosoId);
    const linhas = await this.prisma.evento.findMany({
      where: { idosoId, ...(antes ? { ocorridoEm: { lt: antes } } : {}) },
      orderBy: [{ ocorridoEm: 'desc' }, { id: 'desc' }],
      take: limite,
    });
    return linhas.map(paraEvento);
  }

  async lerConfig(responsavelId: string, idosoId: string): Promise<ConfigIdoso> {
    await this.acompanhamento(responsavelId, idosoId);
    const c = await this.prisma.configuracao.findUnique({ where: { idosoId } });
    if (!c) throw erroApi(404, NAO_ENCONTRADA);
    return { ...(c.dados as ConfigEntrada), versao: c.versao };
  }

  async gravarConfig(responsavelId: string, idosoId: string, dados: ConfigEntrada): Promise<ConfigIdoso> {
    await this.acompanhamento(responsavelId, idosoId);
    // Incremento atômico: dois responsáveis salvando juntos não repetem a versão.
    const c = await this.prisma.configuracao.upsert({
      where: { idosoId },
      create: { idosoId, versao: 1, dados, atualizadoPorId: responsavelId },
      update: { versao: { increment: 1 }, dados, atualizadoPorId: responsavelId },
    });
    await this.push.aoMudarConfig(idosoId).catch(() => undefined);
    return { ...(c.dados as ConfigEntrada), versao: c.versao };
  }

  async desfazer(responsavelId: string, idosoId: string): Promise<void> {
    await this.acompanhamento(responsavelId, idosoId);
    await this.prisma.acompanhamento.deleteMany({ where: { responsavelId, idosoId } });
  }

  private async acompanhamento(responsavelId: string, idosoId: string) {
    const a = await this.prisma.acompanhamento.findUnique({
      where: { responsavelId_idosoId: { responsavelId, idosoId } },
      include: { idoso: true },
    });
    if (!a) throw erroApi(404, NAO_ENCONTRADA);
    return a;
  }

  private async eventosDeHoje(idosoIds: string[]): Promise<Map<string, Evento[]>> {
    const porIdoso = new Map<string, Evento[]>();
    if (!idosoIds.length) return porIdoso;
    const linhas = await this.prisma.evento.findMany({
      where: { idosoId: { in: idosoIds }, ocorridoEm: { gte: inicioDoDiaEmSaoPaulo() } },
      orderBy: [{ ocorridoEm: 'desc' }, { id: 'desc' }],
    });
    for (const l of linhas) porIdoso.set(l.idosoId, [...(porIdoso.get(l.idosoId) ?? []), paraEvento(l)]);
    return porIdoso;
  }

  private resumo(apelido: string, idoso: Dispositivo, hoje: Evento[]): Acompanhado {
    return {
      idosoId: idoso.id,
      apelido,
      vistoEm: idoso.vistoEm?.toISOString() ?? null,
      estado: (idoso.estado as EstadoProtecao | null) ?? null,
      regraAtual: (idoso.regraAtual as Regra | null) ?? null,
      golpesHoje: hoje.filter(ehGolpe).length,
    };
  }
}
