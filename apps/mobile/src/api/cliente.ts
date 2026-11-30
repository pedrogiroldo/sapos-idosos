// Única porta do app para a API. Spec: docs/superpowers/specs/2026-11-29-modo-responsavel-design.md
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const CHAVE_TOKEN = 'sessao_token';
// Mesma chave que src/modo.ts usa; lida aqui direto para não importar modo.ts (que importa este arquivo).
const CHAVE_MODO = 'modo';

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export class SemInternet extends Error {
  constructor() {
    super('Sem internet');
  }
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE';
type Opcoes = { metodo?: Metodo; corpo?: unknown };

// Barra no fim da URL viraria "//rota" (mesma correção do verificador da #2).
const base = () => (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

async function chamar(caminho: string, opcoes: Opcoes, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(base() + caminho, {
      method: opcoes.metodo ?? 'GET',
      headers,
      body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
    });
  } catch {
    throw new SemInternet();
  }
}

async function mensagemDe(r: Response): Promise<string> {
  try {
    const corpo = (await r.json()) as { mensagem?: unknown };
    if (typeof corpo?.mensagem === 'string') return corpo.mensagem;
  } catch {
    // sem corpo JSON
  }
  return 'Não deu certo agora. Tente de novo.';
}

/**
 * Cria uma sessão anônima no Better Auth e devolve o token.
 * É a única função que conhece o Better Auth: ajustar aqui se a API montá-lo em outro caminho.
 */
export async function entrarAnonimo(): Promise<string> {
  const r = await chamar('/api/auth/sign-in/anonymous', { metodo: 'POST', corpo: {} });
  const token = r.headers.get('set-auth-token');
  if (!r.ok || !token) throw new ErroApi(r.status, await mensagemDe(r));
  return token;
}

type OuvinteToken = (token: string) => void;
let ouvinteToken: OuvinteToken | null = null;

/** Avisa quem precisa do token fora do JS (o nativo da assistente) sempre que nasce uma sessão nova. */
export function aoMudarToken(ouvinte: OuvinteToken | null): void {
  ouvinteToken = ouvinte;
}

/** Token da sessão; cria uma anônima se ainda não houver. Usado também pela ponte da assistente (src/api.ts). */
export async function tokenDaSessao(): Promise<string> {
  const guardado = await SecureStore.getItemAsync(CHAVE_TOKEN);
  if (guardado) return guardado;
  const novo = await entrarAnonimo();
  await SecureStore.setItemAsync(CHAVE_TOKEN, novo);
  ouvinteToken?.(novo);
  return novo;
}

export async function api<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  let renovou = false;
  let registrou = false;
  for (;;) {
    const r = await chamar(caminho, opcoes, await tokenDaSessao());
    if (r.status === 401 && !renovou) {
      renovou = true;
      await SecureStore.deleteItemAsync(CHAVE_TOKEN);
      // Sessão nova = outro celular para a API: o pareamento e a configuração antigos não valem mais.
      // A API nova também não tem a config da assistente: sem a marca, src/configurarAssistente.ts a devolve.
      // (Chaves de src/modo.ts, src/configLocal.ts e src/configurarAssistente.ts, apagadas aqui sem importá-los.)
      await AsyncStorage.multiRemove(['pareado', 'config_idoso', 'assistente_na_api']);
      continue;
    }
    // 409: a API não conhece o modo deste celular. 403: conhece o modo antigo (o aviso da troca
    // falhou sem internet). Nos dois, vale o modo guardado no aparelho: registra e repete uma vez.
    if ((r.status === 409 || r.status === 403) && !registrou) {
      const papel = await AsyncStorage.getItem(CHAVE_MODO);
      if (papel === 'idoso' || papel === 'responsavel') {
        registrou = true;
        await api('/dispositivos', { metodo: 'POST', corpo: { papel } });
        continue;
      }
    }
    if (!r.ok) throw new ErroApi(r.status, await mensagemDe(r));
    // 204, ou 200 sem corpo (PUT /chamadas/config): não há JSON para ler.
    const texto = r.status === 204 ? '' : await r.text();
    return (texto ? JSON.parse(texto) : undefined) as T;
  }
}
