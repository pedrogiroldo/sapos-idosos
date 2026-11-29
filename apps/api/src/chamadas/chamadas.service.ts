import {
  BadGatewayException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { EventEmitter } from 'node:events';

import { PrismaService } from '../prisma/prisma.service.js';
import { hashDaChave, novaChave } from './chaves.js';
import { mesmoTelefone } from './telefone.js';
import {
  type DecisaoAssistente,
  type EstadoChamada,
  type ResultadoChamada,
  type Telefonia,
  TELEFONIA,
  type TipoEvento,
} from './tipos.js';

// Pausa entre as duas ligações do teste de instalação (injetável para os testes não esperarem).
export const ATRASO_TESTE_MS = Symbol('ATRASO_TESTE_MS');

const LIMITE_PADRAO_POR_HORA = 6;
// Lido a cada chamada para dar para ajustar em demonstrações (inteiro positivo; inválido → padrão).
function limitePorHora(): number {
  const n = Number(process.env.LIMITE_CHAMADAS_POR_HORA);
  return Number.isInteger(n) && n > 0 ? n : LIMITE_PADRAO_POR_HORA;
}
const UMA_HORA = 60 * 60 * 1000;
// A ligação do celular para a assistente chega logo depois do POST /chamadas.
const JANELA_ENTRADA_MS = 60 * 1000;

export type ModoEntrada = 'ligar' | 'receber';

// "ligar" (padrão): o celular do idoso liga para o número da assistente e junta com quem ligou.
// "receber" (antigo): a Twilio liga para o celular do idoso.
export function modoEntrada(): ModoEntrada {
  return process.env.ASSISTENTE_ENTRADA === 'receber' ? 'receber' : 'ligar';
}

export type ConfigChamadasDados = { telefone: string; tratamento: string; ativa: boolean };
export type EventoChamadaDados = { id: string; tipo: string; numeroOrigem: string | null; frase: string | null; criadoEm: Date };

// Emite 'mesclada' (id) e 'resultado' (id, resultado) para a camada de voz.
@Injectable()
export class ChamadasService extends EventEmitter implements OnModuleDestroy {
  private readonly log = new Logger(ChamadasService.name);
  private readonly segundasLigacoes = new Set<NodeJS.Timeout>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(TELEFONIA) private readonly telefonia: Telefonia,
    @Optional() @Inject(ATRASO_TESTE_MS) private readonly atrasoTesteMs: number = 6000,
  ) {
    super();
  }

  onModuleDestroy(): void {
    for (const t of this.segundasLigacoes) clearTimeout(t);
    this.segundasLigacoes.clear();
  }

  async registrarDispositivo(): Promise<{ id: string; chave: string }> {
    const chave = novaChave();
    const { id } = await this.prisma.dispositivo.create({ data: { chaveHash: hashDaChave(chave) } });
    return { id, chave };
  }

  async salvarConfig(dispositivoId: string, config: ConfigChamadasDados): Promise<void> {
    await this.prisma.configChamadas.upsert({
      where: { dispositivoId },
      create: { dispositivoId, ...config },
      update: config,
    });
  }

  async buscarConfig(dispositivoId: string): Promise<ConfigChamadasDados> {
    const config = await this.prisma.configChamadas.findUnique({ where: { dispositivoId } });
    if (!config) throw new NotFoundException();
    return { telefone: config.telefone, tratamento: config.tratamento, ativa: config.ativa };
  }

  async pedir(dispositivoId: string, numeroOrigem?: string): Promise<{ id: string }> {
    const config = await this.prisma.configChamadas.findUnique({ where: { dispositivoId } });
    if (!config?.ativa) throw new ConflictException('Ligações assistidas não estão ativas.');

    await this.conferirLimite(dispositivoId);

    const chamada = await this.prisma.chamadaAssistida.create({
      data: { dispositivoId, numeroOrigem: numeroOrigem ?? null, estado: 'pedida' satisfies EstadoChamada },
    });
    // Modo "ligar": quem liga é o celular; a chamada espera em "pedida" pelo /voz/entrada.
    if (modoEntrada() === 'ligar') return { id: chamada.id };
    let sid: string;
    try {
      ({ sid } = await this.telefonia.ligar({ para: config.telefone, chamadaId: chamada.id }));
    } catch (erro) {
      // A mensagem de erro da Twilio pode citar o número: no log vai só o código.
      const codigo = (erro as { code?: unknown }).code ?? (erro as Error).name;
      this.log.error(`Não ligou (chamada ${chamada.id}): erro ${String(codigo)}`);
      await this.encerrar(chamada.id, 'falhou');
      await this.criarEvento(dispositivoId, 'falhou', numeroOrigem ?? null, null);
      throw new BadGatewayException('Não foi possível ligar agora.');
    }
    // A ligação já foi feita: se o sid não gravar, a chamada segue valendo.
    await this.prisma.chamadaAssistida
      .update({ where: { id: chamada.id }, data: { sidTwilio: sid } })
      .catch((erro: unknown) => this.log.error(`Não gravou o sid (chamada ${chamada.id}): ${(erro as Error).name}`));
    return { id: chamada.id };
  }

  // Duas ligações seguidas para o telefone do idoso, sem a assistente: o app tenta juntá-las
  // e depois informa o resultado. As duas contam como um uso no limite por hora.
  async pedirTeste(dispositivoId: string): Promise<{ id: string }> {
    const config = await this.prisma.configChamadas.findUnique({ where: { dispositivoId } });
    if (!config) throw new ConflictException('Configure as ligações assistidas antes de testar.');
    // O teste de conferência do modo "ligar" fica para depois: o app liga a assistente sem testar.
    if (modoEntrada() === 'ligar') throw new ConflictException({ motivo: 'modo_ligar' });
    await this.conferirLimite(dispositivoId);

    const teste = await this.prisma.testeInstalacao.create({ data: { dispositivoId } });
    try {
      await this.telefonia.ligar({ para: config.telefone, chamadaId: teste.id, twiml: 'teste' });
    } catch (erro) {
      const codigo = (erro as { code?: unknown }).code ?? (erro as Error).name;
      this.log.error(`Não ligou (teste ${teste.id}): erro ${String(codigo)}`);
      throw new BadGatewayException('Não foi possível ligar agora.');
    }
    const timer = setTimeout(() => {
      this.segundasLigacoes.delete(timer);
      this.telefonia.ligar({ para: config.telefone, chamadaId: teste.id, twiml: 'teste' }).catch((erro: unknown) => {
        const codigo = (erro as { code?: unknown }).code ?? (erro as Error).name;
        this.log.error(`Não ligou a 2ª do teste ${teste.id}: erro ${String(codigo)}`);
      });
    }, this.atrasoTesteMs);
    this.segundasLigacoes.add(timer);
    return { id: teste.id };
  }

  async resultadoTeste(dispositivoId: string, id: string, passou: boolean): Promise<void> {
    const { count } = await this.prisma.testeInstalacao.updateMany({ where: { id, dispositivoId }, data: { passou } });
    if (count === 0) throw new NotFoundException();
  }

  async buscar(dispositivoId: string, id: string): Promise<{ estado: string; decisao?: string; frase?: string }> {
    const chamada = await this.daqui(dispositivoId, id);
    return {
      estado: chamada.estado,
      ...(chamada.decisao && { decisao: chamada.decisao }),
      ...(chamada.frase && { frase: chamada.frase }),
    };
  }

  async mesclada(dispositivoId: string, id: string): Promise<void> {
    await this.daqui(dispositivoId, id);
    // Só avança de "pedida"/"conectada"; um reenvio tardio não faz a chamada voltar atrás.
    const { count } = await this.prisma.chamadaAssistida.updateMany({
      where: { id, estado: { in: ['pedida', 'conectada'] } },
      data: { estado: 'conversando' satisfies EstadoChamada },
    });
    if (count > 0) this.aoMesclar(id);
  }

  async resultado(dispositivoId: string, id: string, resultado: ResultadoChamada): Promise<void> {
    const chamada = await this.daqui(dispositivoId, id);
    // O primeiro resultado vale; reenvios não fazem nada. O aviso da Twilio pode ter
    // encerrado a chamada antes (sem resultado): o resultado do app ainda conta.
    const { count } = await this.prisma.chamadaAssistida.updateMany({
      where: { id, resultado: null },
      data: { estado: 'encerrada' satisfies EstadoChamada, resultado, encerradaEm: chamada.encerradaEm ?? new Date() },
    });
    if (count === 0) return;
    const tipo = this.tipoDoResultado(resultado, chamada.decisao);
    // "golpe" já gerou o evento "golpe_barrado" na hora da decisão.
    if (tipo) await this.criarEvento(dispositivoId, tipo, chamada.numeroOrigem, chamada.frase);
    this.aoResultado(id, resultado);
  }

  async eventos(dispositivoId: string, desde?: Date): Promise<EventoChamadaDados[]> {
    return this.prisma.eventoChamada.findMany({
      where: { dispositivoId, ...(desde && { criadoEm: { gt: desde } }) },
      select: { id: true, tipo: true, numeroOrigem: true, frase: true, criadoEm: true },
      orderBy: { criadoEm: 'desc' },
    });
  }

  // --- usados pela camada de voz ---

  async marcarConectada(id: string): Promise<void> {
    // Só sai de "pedida": se o app já mesclou, o estado não volta atrás.
    await this.prisma.chamadaAssistida.updateMany({
      where: { id, estado: 'pedida' },
      data: { estado: 'conectada' satisfies EstadoChamada },
    });
  }

  async registrarDecisao(id: string, decisao: DecisaoAssistente, frase: string): Promise<void> {
    const chamada = await this.prisma.chamadaAssistida.update({
      where: { id },
      data: { estado: 'decidida' satisfies EstadoChamada, decisao, frase },
    });
    if (decisao === 'golpe') await this.criarEvento(chamada.dispositivoId, 'golpe_barrado', chamada.numeroOrigem, frase);
  }

  async buscarParaVoz(
    id: string,
  ): Promise<{ id: string; dispositivoId: string; tratamento: string; estado: string } | null> {
    const chamada = await this.prisma.chamadaAssistida.findUnique({ where: { id } });
    if (!chamada) return null;
    const config = await this.prisma.configChamadas.findUnique({ where: { dispositivoId: chamada.dispositivoId } });
    if (!config) return null;
    return { id: chamada.id, dispositivoId: chamada.dispositivoId, tratamento: config.tratamento, estado: chamada.estado };
  }

  /**
   * O celular de um idoso ligou para o número da assistente (From): a chamada "pedida" mais recente
   * dele, criada há no máximo 60 s, recebe o CallSid desta ligação. As outras "pedidas" do mesmo
   * aparelho expiram (encerradas, sem evento). null se o número não é de ninguém ou nada espera.
   */
  async chamadaDeEntrada(from: string | undefined, callSid: string | undefined): Promise<string | null> {
    const digitos = (from ?? '').replace(/\D/g, '');
    if (digitos.length < 8) return null;
    // Os 8 últimos dígitos não mudam com +55, 0 + operadora ou o 9 extra; o resto confere em mesmoTelefone.
    const configs = await this.prisma.configChamadas.findMany({
      where: { telefone: { endsWith: digitos.slice(-8) } },
      select: { dispositivoId: true, telefone: true },
    });
    const aparelhos = configs.filter((c) => mesmoTelefone(from, c.telefone)).map((c) => c.dispositivoId);
    if (aparelhos.length === 0) return null;
    const chamada = await this.prisma.chamadaAssistida.findFirst({
      where: {
        dispositivoId: { in: aparelhos },
        estado: 'pedida',
        criadaEm: { gte: new Date(Date.now() - JANELA_ENTRADA_MS) },
      },
      orderBy: { criadaEm: 'desc' },
    });
    if (!chamada) return null;
    await this.prisma.chamadaAssistida.updateMany({
      where: { dispositivoId: chamada.dispositivoId, estado: 'pedida', id: { not: chamada.id } },
      data: { estado: 'encerrada' satisfies EstadoChamada, encerradaEm: new Date() },
    });
    if (callSid) await this.prisma.chamadaAssistida.update({ where: { id: chamada.id }, data: { sidTwilio: callSid } });
    return chamada.id;
  }

  // A Twilio avisou que a ligação acabou: fecha a chamada se ainda estiver aberta.
  async encerrarPorTwilio(sid: string): Promise<void> {
    await this.prisma.chamadaAssistida.updateMany({
      where: { sidTwilio: sid, estado: { not: 'encerrada' } },
      data: { estado: 'encerrada' satisfies EstadoChamada, encerradaEm: new Date() },
    });
  }

  aoMesclar(id: string): void {
    this.emit('mesclada', id);
  }

  aoResultado(id: string, resultado: ResultadoChamada): void {
    this.emit('resultado', id, resultado);
  }

  // --- internos ---

  private async conferirLimite(dispositivoId: string): Promise<void> {
    const desde = { gte: new Date(Date.now() - UMA_HORA) };
    const [chamadas, testes] = await Promise.all([
      this.prisma.chamadaAssistida.count({ where: { dispositivoId, criadaEm: desde } }),
      this.prisma.testeInstalacao.count({ where: { dispositivoId, criadoEm: desde } }),
    ]);
    if (chamadas + testes >= limitePorHora()) {
      throw new HttpException('Muitas ligações na última hora.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private async daqui(dispositivoId: string, id: string) {
    const chamada = await this.prisma.chamadaAssistida.findFirst({ where: { id, dispositivoId } });
    if (!chamada) throw new NotFoundException();
    return chamada;
  }

  private async encerrar(id: string, resultado: ResultadoChamada): Promise<void> {
    await this.prisma.chamadaAssistida.update({
      where: { id },
      data: { estado: 'encerrada' satisfies EstadoChamada, resultado, encerradaEm: new Date() },
    });
  }

  private tipoDoResultado(resultado: ResultadoChamada, decisao: string | null): TipoEvento | null {
    if (resultado === 'desistiu' || resultado === 'falhou') return resultado;
    if (decisao === 'golpe') return null;
    return decisao === 'legitimo' ? 'ligacao_aprovada' : 'sem_certeza';
  }

  private async criarEvento(dispositivoId: string, tipo: TipoEvento, numeroOrigem: string | null, frase: string | null) {
    await this.prisma.eventoChamada.create({ data: { dispositivoId, tipo, numeroOrigem, frase } });
  }
}
