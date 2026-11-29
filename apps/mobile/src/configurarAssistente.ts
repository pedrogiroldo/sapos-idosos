import { z } from 'zod';

import { definirAssistente, temPapelDiscador } from '../modules/protecao-android';
import { pedir } from './api';
import { lembrarConfig } from './assistente';

const configSchema = z.object({
  numeroAssistente: z.string().min(1),
  contaDeTeste: z.boolean(),
});

// Número digitado do jeito que a pessoa escreve vira E.164 brasileiro; o que já vem com + passa.
export function normalizarTelefone(texto: string): string {
  const digitos = texto.replace(/\D/g, '');
  if (texto.trim().startsWith('+')) return `+${digitos}`;
  if (digitos.length >= 12 && digitos.startsWith('55')) return `+${digitos}`;
  return `+55${digitos}`;
}

const desligada = { ligada: false, numeroAssistente: null, contaDeTeste: false };

export async function configurarAssistente(c: {
  telefone: string;
  tratamento: string;
}): Promise<'ligada' | 'falta_discador' | 'falhou'> {
  if (!temPapelDiscador()) return 'falta_discador';
  if (!c.telefone.trim()) return 'falhou';
  try {
    const enviada = await pedir('PUT', '/chamadas/config', {
      telefone: normalizarTelefone(c.telefone),
      tratamento: c.tratamento.trim(),
      ativa: true,
    });
    const config = enviada ? configSchema.safeParse(await pedir('GET', '/chamadas/config')) : null;
    if (!config?.success) {
      definirAssistente(desligada);
      return 'falhou';
    }
    lembrarConfig(config.data);
    definirAssistente({ ligada: true, ...config.data });
    return 'ligada';
  } catch {
    try {
      definirAssistente(desligada);
    } catch {
      // Sem o módulo nativo não há o que desligar.
    }
    return 'falhou';
  }
}
