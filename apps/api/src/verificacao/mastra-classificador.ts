import { Agent } from '@mastra/core/agent';
import { Injectable } from '@nestjs/common';
import { respostaIaSchema } from '@sapos/regras';

import type { ClassificadorIa, EntradaIa } from './classificador-ia.js';
import { INSTRUCOES, montarPergunta } from './prompt.js';

// Agente "verificador" (Mastra + Anthropic). A chave vem de ANTHROPIC_API_KEY.
@Injectable()
export class MastraClassificador implements ClassificadorIa {
  private readonly agente = new Agent({
    id: 'verificador',
    name: 'Verificador',
    instructions: INSTRUCOES,
    model: 'anthropic/claude-haiku-5-5',
  });

  async classificar(entrada: EntradaIa, sinal?: AbortSignal): Promise<unknown> {
    const resposta = await this.agente.generate(montarPergunta(entrada), {
      structuredOutput: { schema: respostaIaSchema },
      modelSettings: { temperature: 0.2 },
      abortSignal: sinal,
    });
    return resposta.object;
  }
}
