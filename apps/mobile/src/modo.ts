import AsyncStorage from '@react-native-async-storage/async-storage';

import { api } from './api/cliente';

export type Modo = 'idoso' | 'responsavel';

const CHAVE_MODO = 'modo';
const CHAVE_PAREADO = 'pareado';

export async function lerModo(): Promise<Modo | null> {
  const valor = await AsyncStorage.getItem(CHAVE_MODO);
  return valor === 'idoso' || valor === 'responsavel' ? valor : null;
}

/** Grava o modo no aparelho e avisa a API. Sem internet, segue: o cliente registra depois (409). */
export async function escolherModo(modo: Modo): Promise<void> {
  if ((await lerModo()) !== modo) await AsyncStorage.removeItem(CHAVE_PAREADO);
  await AsyncStorage.setItem(CHAVE_MODO, modo);
  try {
    await api('/dispositivos', { metodo: 'POST', corpo: { papel: modo } });
  } catch {
    // tenta de novo na próxima chamada da API
  }
}

export async function lerPareado(): Promise<boolean> {
  return (await AsyncStorage.getItem(CHAVE_PAREADO)) === 'sim';
}

export async function marcarPareado(): Promise<void> {
  await AsyncStorage.setItem(CHAVE_PAREADO, 'sim');
}
