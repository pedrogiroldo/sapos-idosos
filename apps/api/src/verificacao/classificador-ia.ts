import type { Sinal } from '@sapos/regras';

export type EntradaIa = { texto: string; sinais: Sinal[] };

// Quem interpreta a mensagem quando as regras ficam em dúvida. Devolve `unknown`
// de propósito: o VerificacaoService valida a resposta com o schema.
export interface ClassificadorIa {
  classificar(entrada: EntradaIa, sinal?: AbortSignal): Promise<unknown>;
}

export const CLASSIFICADOR_IA = Symbol('CLASSIFICADOR_IA');
