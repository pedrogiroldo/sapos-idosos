import { z } from 'zod';

import { definirAssistente, temPapelDiscador, testarConferencia } from '../modules/protecao-android';
import { pedir } from './api';
import { lembrarConfig } from './assistente';

const configSchema = z
  .object({
    numeroAssistente: z.string().min(1),
    contaDeTeste: z.boolean(),
    // "ligar": o celular liga para a assistente (sem o auto-teste por enquanto); "receber": a assistente liga.
    modo: z.enum(['ligar', 'receber']).optional(),
    numeroDiscagem: z.string().min(1).nullish(),
  })
  .transform(({ numeroAssistente, contaDeTeste, modo, numeroDiscagem }) => ({
    numeroAssistente,
    contaDeTeste,
    modoLigar: modo === 'ligar',
    numeroDiscagem: numeroDiscagem ?? null,
  }));
const testeSchema = z.object({ id: z.string().min(1) });

// Número digitado do jeito que a pessoa escreve vira E.164 brasileiro; o que já vem com + passa.
export function normalizarTelefone(texto: string): string {
  const digitos = texto.replace(/\D/g, '');
  if (texto.trim().startsWith('+')) return `+${digitos}`;
  if (digitos.length >= 12 && digitos.startsWith('55')) return `+${digitos}`;
  return `+55${digitos}`;
}

const desligada = { ligada: false, numeroAssistente: null, contaDeTeste: false, modoLigar: false, numeroDiscagem: null };

export type ResultadoAssistente = 'ligada' | 'falta_discador' | 'chip_nao_permite' | 'falhou';

/** Conta à API se o chip juntou; se o aviso falhar, o desfecho não muda. */
async function avisarResultado(id: string, passou: boolean) {
  try {
    await pedir('POST', `/chamadas/teste/${id}/resultado`, { passou });
  } catch {
    // Só registro na API.
  }
}

// Nem todo chip junta ligações: a API liga duas vezes do número da assistente e o app tenta juntá-las.
export async function configurarAssistente(c: {
  telefone: string;
  tratamento: string;
  /** O teste vai começar (leva até 40 s): a tela avisa que vêm duas ligações. */
  aoTestar?: () => void;
}): Promise<ResultadoAssistente> {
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
    // O nativo precisa do número da assistente para reconhecer as ligações do teste; ainda desligada.
    definirAssistente({ ligada: false, ...config.data });
    // Modo "ligar": o teste de conferência desse modo fica para depois; liga a assistente sem testar.
    if (config.data.modoLigar) {
      definirAssistente({ ligada: true, ...config.data });
      return 'ligada';
    }
    const teste = testeSchema.safeParse(await pedir('POST', '/chamadas/teste'));
    if (!teste.success) return 'falhou';
    c.aoTestar?.();
    const passou = await testarConferencia();
    await avisarResultado(teste.data.id, passou);
    if (!passou) return 'chip_nao_permite';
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
