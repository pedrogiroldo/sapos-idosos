import * as SecureStore from 'expo-secure-store';
import { z } from 'zod';

import { definirConexao } from '../modules/protecao-android';
import { urlDaApi } from './urlDaApi';

const CHAVE_NO_COFRE = 'chaveDoDispositivo';
const TEMPO_MAXIMO_MS = 5000;

const registroSchema = z.object({ chave: z.string().min(1) });

type Dispositivo = { url: string; chave: string };

let emAndamento: Promise<Dispositivo | null> | null = null;

// Só para os testes: esquece o registro em andamento.
export const reiniciarApi = (): void => {
  emAndamento = null;
};

// O tempo vale também para o corpo da resposta e para um fetch que ignora o cancelamento.
async function buscar(url: string, init: RequestInit): Promise<Response> {
  const controle = new AbortController();
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const esgotou = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => {
      controle.abort();
      rejeitar(new Error('tempo esgotado'));
    }, TEMPO_MAXIMO_MS);
  });
  try {
    return await Promise.race([fetch(url, { ...init, signal: controle.signal }), esgotou]);
  } finally {
    clearTimeout(relogio);
  }
}

async function registrar(url: string): Promise<Dispositivo | null> {
  try {
    let chave = await SecureStore.getItemAsync(CHAVE_NO_COFRE);
    if (!chave) {
      const resposta = await buscar(`${url}/chamadas/dispositivos`, { method: 'POST' });
      if (!resposta.ok) return null;
      const corpo = registroSchema.safeParse(await resposta.json());
      if (!corpo.success) return null;
      chave = corpo.data.chave;
      await SecureStore.setItemAsync(CHAVE_NO_COFRE, chave);
    }
    definirConexao(url, chave);
    return { url, chave };
  } catch {
    return null;
  }
}

// Registra o aparelho na primeira vez e guarda a chave só no cofre do sistema.
// Sem API, sem rede ou com erro devolve null, e a próxima chamada tenta de novo.
export function dispositivo(): Promise<Dispositivo | null> {
  const url = urlDaApi();
  if (!url) return Promise.resolve(null);
  if (!emAndamento) {
    const registro = registrar(url).then((d) => {
      if (!d && emAndamento === registro) emAndamento = null;
      return d;
    });
    emAndamento = registro;
  }
  return emAndamento;
}

// null em qualquer erro: a API nunca atrapalha as proteções que funcionam sem internet.
export async function pedir<T>(
  metodo: 'GET' | 'PUT' | 'POST',
  caminho: string,
  corpo?: unknown,
): Promise<T | null> {
  try {
    const url = urlDaApi();
    if (!url) return null;
    const headers: Record<string, string> = {};
    if (corpo !== undefined) headers['content-type'] = 'application/json';
    if (caminho.startsWith('/chamadas')) {
      const aparelho = await dispositivo();
      if (!aparelho) return null;
      headers.authorization = `Bearer ${aparelho.chave}`;
    }
    const resposta = await buscar(`${url}${caminho}`, {
      method: metodo,
      headers,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    if (!resposta.ok) return null;
    return (await resposta.json().catch(() => ({}))) as T;
  } catch {
    return null;
  }
}
