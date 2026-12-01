// Ponte da assistente de ligações (issue #4) com a API. Uma identidade só por celular: a sessão do
// Better Auth do modo responsável (issue #5). O código nativo recebe o mesmo token por definirConexao.
import { definirConexao } from '../modules/protecao-android';
import { aoMudarToken, api, tokenDaSessao } from './api/cliente';
import { urlDaApi } from './urlDaApi';

const TEMPO_MAXIMO_MS = 5000;

type Dispositivo = { url: string; chave: string };

let ultimaConexao: string | null = null;

// Só para os testes: esquece o que o nativo já recebeu.
export const reiniciarApi = (): void => {
  ultimaConexao = null;
};

// Passa ao nativo a URL e o token, só quando mudam.
function avisarNativo(url: string, chave: string): void {
  const conexao = `${url}\n${chave}`;
  if (conexao === ultimaConexao) return;
  definirConexao(url, chave);
  ultimaConexao = conexao;
}

// A porta da API renova a sessão num 401 de qualquer rota (até do modo responsável): o nativo recebe
// o token novo na hora. Sem isso ele ficava com um token morto até a próxima sincronização da base.
aoMudarToken((chave) => {
  const url = urlDaApi();
  if (url) avisarNativo(url, chave);
});

async function conectar(url: string): Promise<Dispositivo> {
  const chave = await tokenDaSessao();
  avisarNativo(url, chave);
  return { url, chave };
}

// Garante a sessão e avisa o nativo. Sem API, sem rede ou com erro devolve null; a próxima chamada tenta de novo.
export async function dispositivo(): Promise<Dispositivo | null> {
  const url = urlDaApi();
  if (!url) return null;
  try {
    return await conectar(url);
  } catch {
    return null;
  }
}

function comPrazo<T>(promessa: Promise<T>): Promise<T> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const esgotou = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new Error('tempo esgotado')), TEMPO_MAXIMO_MS);
  });
  return Promise.race([promessa, esgotou]).finally(() => clearTimeout(relogio));
}

// null em qualquer erro: a API nunca atrapalha as proteções que funcionam sem internet.
// A sessão, a renovação no 401 e o registro do modo ficam com a porta da API (src/api/cliente.ts).
export async function pedir<T>(metodo: 'GET' | 'PUT' | 'POST', caminho: string, corpo?: unknown): Promise<T | null> {
  const url = urlDaApi();
  if (!url) return null;
  try {
    const resposta = await comPrazo(api<T>(caminho, { metodo, corpo }));
    await conectar(url);
    // Sem corpo (200 vazio ou 204) vira {}, como na versão da issue-4: null fica só para erro.
    return (resposta ?? {}) as T;
  } catch {
    return null;
  }
}
