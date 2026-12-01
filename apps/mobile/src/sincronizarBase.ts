import { tipoGolpeSchema } from '@sapos/regras';
import { z } from 'zod';

import { gravarBase, versaoBase } from '../modules/protecao-android';
import { dispositivo, pedir } from './api';
import { devolverConfigAssistente } from './configurarAssistente';

const respostaSchema = z.object({
  versao: z.number().int().nonnegative(),
  numeros: z.array(z.object({ numero: z.string().min(1), tipo: tipoGolpeSchema })),
});

// Baixa só o que mudou desde a versão que o aparelho já tem. Qualquer erro deixa a base como está.
export async function sincronizarBase(): Promise<'atualizada' | 'igual' | 'falhou'> {
  try {
    const atual = versaoBase();
    const corpo = respostaSchema.safeParse(await pedir('GET', `/numeros-denunciados?desde=${atual}`));
    if (!corpo.success) return 'falhou';
    if (corpo.data.versao === atual) return 'igual';
    gravarBase(corpo.data.numeros, corpo.data.versao);
    return 'atualizada';
  } catch {
    return 'falhou';
  }
}

const UMA_HORA_MS = 60 * 60 * 1000;
let ultimaVez: number | null = null;
let rodando = false;

// Registra o aparelho e sincroniza, no máximo uma vez por hora (uma falha não gasta a hora).
// A cada volta, confere se uma sessão nova perdeu a config da assistente (sem rede se não perdeu).
// Fica depois da base, em sequência: dois pedidos juntos numa sessão nova registrariam o aparelho em dobro.
export async function sincronizarComIntervalo(agora: number = Date.now()): Promise<void> {
  if (rodando) return;
  rodando = true;
  try {
    if (ultimaVez === null || agora - ultimaVez >= UMA_HORA_MS) {
      await dispositivo();
      if ((await sincronizarBase()) !== 'falhou') ultimaVez = agora;
    }
    await devolverConfigAssistente().catch(() => undefined);
  } finally {
    rodando = false;
  }
}
