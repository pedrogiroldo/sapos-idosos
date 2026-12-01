import type { DecisaoAssistente } from '../chamadas/tipos.js';

export type Turno = { de: 'assistente' | 'pessoa'; texto: string };

export type RespostaAtendente = {
  // O sistema já não fala isto (a assistente faz uma pergunta só); fica opcional por ora.
  fala?: string;
  decisao: 'continuar' | DecisaoAssistente;
  frase?: string;
};

export const ATENDENTE = Symbol('ATENDENTE');

export interface Atendente {
  responder(historico: Turno[], ctx: { tratamento: string }): Promise<RespostaAtendente>;
}
