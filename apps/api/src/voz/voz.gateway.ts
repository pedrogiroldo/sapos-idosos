import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';

import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { type RawData, type WebSocket, WebSocketServer } from 'ws';

import { ChamadasService } from '../chamadas/chamadas.service.js';
import type { ResultadoChamada } from '../chamadas/tipos.js';
import { type Atendente, ATENDENTE } from './atendente.js';
import { ConversaVoz, LIMITE_DA_CONVERSA_MS, type Saida } from './conversa-voz.js';

// Tempos da conversa; os testes trocam por valores curtos.
export const VOZ_TEMPOS = Symbol('VOZ_TEMPOS');
export type TemposVoz = { limiteMs: number; esperaFimMs: number };
export const TEMPOS_PADRAO: TemposVoz = { limiteMs: LIMITE_DA_CONVERSA_MS, esperaFimMs: 4_000 };

const CAMINHO = '/voz/ws';
const TAMANHO_MAXIMO = 64 * 1024;

// Uma ligação ligada ao WebSocket do ConversationRelay. As mensagens são tratadas
// uma de cada vez, na ordem em que chegam.
class SessaoVoz {
  private chamadaId?: string;
  private conversa?: ConversaVoz;
  private fila: Promise<void> = Promise.resolve();
  private limite?: NodeJS.Timeout;
  private fim?: NodeJS.Timeout;
  private fechada = false;
  private readonly aoMesclar = (id: string) => {
    if (id === this.chamadaId) this.enfileirar(() => this.mesclar());
  };
  private readonly aoResultado = (id: string, resultado: ResultadoChamada) => {
    if (id === this.chamadaId) this.enfileirar(() => this.executar(this.conversa?.aoResultado(resultado) ?? []));
  };

  constructor(
    private readonly ws: WebSocket,
    private readonly chamadas: ChamadasService,
    private readonly atendente: Atendente,
    private readonly tempos: TemposVoz,
    private readonly log: Logger,
  ) {
    ws.on('message', (dado, binario) => {
      if (!binario) this.enfileirar(() => this.tratar(dado));
    });
    ws.on('close', () => this.enfileirar(() => this.fechar()));
    ws.on('error', () => ws.terminate());
  }

  private enfileirar(tarefa: () => Promise<void>): void {
    // Erros daqui nunca podem derrubar o processo; o log leva só o nome (nunca o conteúdo da conversa).
    this.fila = this.fila.then(tarefa).catch((erro: unknown) => this.log.error(`Falha na voz: ${(erro as Error).name}`));
  }

  private async tratar(dado: RawData): Promise<void> {
    let m: { type?: string; customParameters?: { chamada?: unknown }; voicePrompt?: unknown; last?: unknown };
    try {
      m = JSON.parse((dado as Buffer).toString()) as typeof m;
    } catch {
      return;
    }
    if (m.type === 'setup') return this.configurar(m.customParameters?.chamada);
    if (!this.conversa) return;
    if (m.type === 'prompt' && m.last === true && typeof m.voicePrompt === 'string') {
      return this.executar(await this.conversa.aoOuvir(m.voicePrompt));
    }
    if (m.type === 'error') return this.executar(this.conversa.aoCair());
  }

  // Os ouvintes entram antes de qualquer espera: uma mesclagem que chegue no meio não se perde
  // (ela só roda depois do setup, pela fila, e `mesclar` ignora a segunda vez).
  private async configurar(id: unknown): Promise<void> {
    if (this.chamadaId) return;
    if (typeof id !== 'string') {
      this.ws.close();
      return;
    }
    this.chamadaId = id;
    this.chamadas.on('mesclada', this.aoMesclar);
    this.chamadas.on('resultado', this.aoResultado);
    const chamada = await this.chamadas.buscarParaVoz(id);
    // O app pode mesclar antes de o setup chegar: "conversando" também vale.
    if (!chamada || !['pedida', 'conectada', 'conversando'].includes(chamada.estado)) {
      this.ws.close();
      return;
    }
    this.conversa = new ConversaVoz(this.atendente, { tratamento: chamada.tratamento });
    if (chamada.estado === 'pedida') await this.chamadas.marcarConectada(chamada.id);
    if (chamada.estado === 'conversando') await this.mesclar();
  }

  private async mesclar(): Promise<void> {
    if (!this.conversa || this.limite) return;
    this.limite = setTimeout(
      () => this.enfileirar(() => this.executar(this.conversa?.aoEsgotarTempo() ?? [])),
      this.tempos.limiteMs,
    );
    await this.executar(this.conversa.aoMesclar());
  }

  private async executar(saidas: Saida[]): Promise<void> {
    for (const saida of saidas) {
      if (this.fechada) return;
      if (saida.tipo === 'falar') {
        this.enviar({ type: 'text', token: saida.texto, last: true });
        // O fim conta a partir da última fala: uma nova fala adia o `end`.
        if (this.fim) this.agendarFim();
      } else if (saida.tipo === 'decidir' && this.chamadaId) {
        // Se o banco falhar, o resto (como encerrar a ligação barrada) ainda tem de rodar.
        try {
          await this.chamadas.registrarDecisao(this.chamadaId, saida.decisao, saida.frase);
        } catch (erro) {
          this.log.error(`Não registrou a decisão: ${(erro as Error).name}`);
        }
      } else if (saida.tipo === 'encerrar') {
        this.agendarFim();
      }
    }
  }

  private agendarFim(): void {
    clearTimeout(this.fim);
    this.fim = setTimeout(() => this.enviar({ type: 'end' }), this.tempos.esperaFimMs);
  }

  private enviar(mensagem: object): void {
    if (this.ws.readyState === this.ws.OPEN) this.ws.send(JSON.stringify(mensagem));
  }

  private async fechar(): Promise<void> {
    this.fechada = true;
    clearTimeout(this.limite);
    clearTimeout(this.fim);
    this.chamadas.off('mesclada', this.aoMesclar);
    this.chamadas.off('resultado', this.aoResultado);
    if (!this.chamadaId || !this.conversa) return;
    const saidas = this.conversa.aoCair();
    if (saidas.length === 0) return;
    // Se a chamada já terminou por outro caminho, não a reabre.
    const chamada = await this.chamadas.buscarParaVoz(this.chamadaId);
    if (!chamada || chamada.estado === 'encerrada') return;
    for (const s of saidas) {
      if (s.tipo === 'decidir') await this.chamadas.registrarDecisao(this.chamadaId, s.decisao, s.frase);
    }
  }
}

@Injectable()
export class VozGateway implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger(VozGateway.name);
  private servidor?: WebSocketServer;
  private http?: Server;
  private readonly aoAtualizar = (req: IncomingMessage, socket: Duplex, cabeca: Buffer) => {
    if (new URL(req.url ?? '/', 'http://local').pathname !== CAMINHO) return socket.destroy();
    this.servidor?.handleUpgrade(req, socket, cabeca, (ws) => this.servidor?.emit('connection', ws, req));
  };

  constructor(
    private readonly adaptador: HttpAdapterHost,
    private readonly chamadas: ChamadasService,
    @Inject(ATENDENTE) private readonly atendente: Atendente,
    @Inject(VOZ_TEMPOS) private readonly tempos: TemposVoz,
  ) {}

  onApplicationBootstrap(): void {
    this.http = this.adaptador.httpAdapter.getHttpServer() as Server;
    this.servidor = new WebSocketServer({ noServer: true, maxPayload: TAMANHO_MAXIMO });
    this.servidor.on('connection', (ws) => new SessaoVoz(ws, this.chamadas, this.atendente, this.tempos, this.log));
    this.http.on('upgrade', this.aoAtualizar);
  }

  onApplicationShutdown(): void {
    this.http?.off('upgrade', this.aoAtualizar);
    for (const ws of this.servidor?.clients ?? []) ws.terminate();
    this.servidor?.close();
  }
}
