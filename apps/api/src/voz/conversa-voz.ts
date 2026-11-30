import type { DecisaoAssistente, ResultadoChamada } from '../chamadas/tipos.js';
import type { Atendente, Turno } from './atendente.js';

export type Saida =
  | { tipo: 'falar'; texto: string }
  | { tipo: 'decidir'; decisao: DecisaoAssistente; frase: string }
  | { tipo: 'encerrar' };

export const LIMITE_DA_CONVERSA_MS = 30_000;
export const FRASE_MAXIMA = 90;
const SEM_CERTEZA = 'Não deu para saber quem é.';
const UM_MOMENTO = 'Um momento, vou chamar.';
const BARRAR = 'Não posso passar esta ligação. Se for importante, fale com a família dela.';
const RECUSOU = 'Ela não pode atender agora. Tente mais tarde.';
const FRASE_PADRAO: Record<DecisaoAssistente, string> = {
  legitimo: 'Alguém quer falar com você.',
  golpe: 'Parece golpe.',
  sem_certeza: SEM_CERTEZA,
};

// Orquestra a conversa da assistente com quem ligou. Sem rede e sem relógio próprio:
// o histórico vive só nesta instância (na memória) e some junto com a ligação.
export class ConversaVoz {
  private readonly historico: Turno[] = [];
  private mescladaEm: number | null = null;
  private decidida = false;
  private encerrada = false;

  constructor(
    private readonly atendente: Atendente,
    private readonly ctx: { tratamento: string },
    private readonly agora: () => number = Date.now,
  ) {}

  aoMesclar(): Saida[] {
    if (this.mescladaEm !== null || this.decidida) return [];
    this.mescladaEm = this.agora();
    const texto = `Oi, aqui é a assistente virtual da ${this.ctx.tratamento}. Eu sou um programa de computador e atendo as ligações dela. Quem fala e o que deseja?`;
    this.historico.push({ de: 'assistente', texto });
    return [{ tipo: 'falar', texto }];
  }

  // A assistente faz uma única pergunta e decide com a primeira resposta completa.
  async aoOuvir(texto: string): Promise<Saida[]> {
    if (this.mescladaEm === null || this.decidida) return [];
    if (this.agora() - this.mescladaEm >= LIMITE_DA_CONVERSA_MS) return this.aoEsgotarTempo();

    this.historico.push({ de: 'pessoa', texto });
    let resposta;
    try {
      resposta = await this.atendente.responder([...this.historico], this.ctx);
    } catch {
      return this.semCerteza();
    }
    // O tempo pode ter acabado enquanto o atendente pensava.
    if (this.decidida) return [];

    if (resposta.decisao === 'continuar') return this.semCerteza();
    const frase = (resposta.frase ?? '').trim().slice(0, FRASE_MAXIMA) || FRASE_PADRAO[resposta.decisao];
    if (resposta.decisao === 'golpe') {
      return [{ tipo: 'falar', texto: BARRAR }, ...this.decidir('golpe', frase), { tipo: 'encerrar' }];
    }
    return [{ tipo: 'falar', texto: UM_MOMENTO }, ...this.decidir(resposta.decisao, frase)];
  }

  aoResultado(resultado: ResultadoChamada): Saida[] {
    // Quem foi barrado já ouviu a despedida e a ligação já está sendo encerrada.
    if (this.encerrada) return [];
    this.encerrada = true;
    if (resultado === 'recusou') return [{ tipo: 'falar', texto: RECUSOU }, { tipo: 'encerrar' }];
    return [{ tipo: 'encerrar' }];
  }

  // Ninguém respondeu a tempo: chama a pessoa mesmo assim.
  aoEsgotarTempo(): Saida[] {
    if (this.decidida) return [];
    return this.semCerteza();
  }

  // Conexão que cai ou erro da Twilio antes da decisão: decide sem falar nada.
  aoCair(): Saida[] {
    if (this.decidida) return [];
    return this.decidir('sem_certeza', SEM_CERTEZA);
  }

  private semCerteza(): Saida[] {
    return [{ tipo: 'falar', texto: UM_MOMENTO }, ...this.decidir('sem_certeza', SEM_CERTEZA)];
  }

  private decidir(decisao: DecisaoAssistente, frase: string): Saida[] {
    this.decidida = true;
    if (decisao === 'golpe') this.encerrada = true;
    return [{ tipo: 'decidir', decisao, frase }];
  }
}
