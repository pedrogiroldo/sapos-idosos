import { Agent } from '@mastra/core/agent';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { INSTRUCOES } from './prompt.js';

export const CLASSIFICADOR_ATENDENTE = Symbol('CLASSIFICADOR_ATENDENTE');

export const respostaAtendenteSchema = z.object({
  decisao: z.enum(['legitimo', 'golpe', 'sem_certeza']),
  quem: z.string().optional(),
  motivo: z.string().optional(),
  frase: z.string().optional(),
});
export type SaidaAtendente = z.infer<typeof respostaAtendenteSchema>;

// Costura injetável: o teste troca o modelo por um falso. Devolve a saída crua (validada depois).
export interface ClassificadorAtendente {
  classificar(entrada: string, sinal?: AbortSignal): Promise<unknown>;
}

// Agente Mastra + Anthropic. A chave vem de ANTHROPIC_API_KEY e só é lida na primeira chamada.
@Injectable()
export class ClassificadorMastra implements ClassificadorAtendente {
  private agente?: Agent;

  async classificar(entrada: string, sinal?: AbortSignal): Promise<unknown> {
    this.agente ??= new Agent({
      id: 'atendente',
      name: 'Atendente',
      instructions: INSTRUCOES,
      model: 'anthropic/claude-haiku-5-5',
    });
    const resposta = await this.agente.generate(entrada, {
      structuredOutput: { schema: respostaAtendenteSchema },
      modelSettings: { temperature: 0.2 },
      abortSignal: sinal,
    });
    return resposta.object;
  }
}
