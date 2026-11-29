export type DecisaoAssistente = 'legitimo' | 'golpe' | 'sem_certeza';
export type EstadoChamada = 'pedida' | 'conectada' | 'conversando' | 'decidida' | 'encerrada';
export type ResultadoChamada = 'atendeu' | 'recusou' | 'desistiu' | 'falhou';
export type TipoEvento = 'golpe_barrado' | 'ligacao_aprovada' | 'sem_certeza' | 'desistiu' | 'falhou';

export const TELEFONIA = Symbol('TELEFONIA');

export interface Telefonia {
  ligar(p: { para: string; chamadaId: string }): Promise<{ sid: string }>;
  desligar(sid: string): Promise<void>;
}
