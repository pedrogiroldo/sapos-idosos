// Faz o papel do celular do responsável pelo terminal, para testar o modo responsável com um celular só.
// Uso (de apps/api): pnpm exec tsx scripts/responsavel.ts <comando>
//   aceitar <codigo> <apelido>   painel   detalhe   eventos   regra <avisar|bloquear>   barrar <+55...>
//   codigo   trocar-codigo   (código de destravar o celular do idoso)
// API_URL muda o endereço (padrão http://localhost:3000). A sessão fica num arquivo temporário.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const API = (process.env.API_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const ARQUIVO = join(tmpdir(), 'sapos-responsavel-simulado.json');
type Estado = { token?: string; idosoId?: string };

const ler = (): Estado => (existsSync(ARQUIVO) ? JSON.parse(readFileSync(ARQUIVO, 'utf8')) : {});
const gravar = (e: Estado) => writeFileSync(ARQUIVO, JSON.stringify(e));

async function chamar(caminho: string, metodo = 'GET', corpo?: unknown, token = ler().token) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await r.text();
  const json = texto ? JSON.parse(texto) : undefined;
  if (!r.ok) throw new Error(`${metodo} ${caminho} → ${r.status} ${texto}`);
  return { json, headers: r.headers };
}

async function sessao(): Promise<Estado> {
  const atual = ler();
  if (atual.token) return atual;
  const { headers } = await chamar('/api/auth/sign-in/anonymous', 'POST', {}, undefined);
  const token = headers.get('set-auth-token');
  if (!token) throw new Error('A API não devolveu set-auth-token');
  await chamar('/dispositivos', 'POST', { papel: 'responsavel' }, token);
  const novo = { token };
  gravar(novo);
  return novo;
}

function idoso(e: Estado): string {
  if (!e.idosoId) throw new Error('Primeiro: aceitar <codigo> <apelido>');
  return e.idosoId;
}

async function main() {
  const [comando, ...args] = process.argv.slice(2);
  const e = await sessao();
  const mostrar = (x: unknown) => console.log(JSON.stringify(x, null, 2));
  switch (comando) {
    case 'aceitar': {
      const [codigo, apelido = 'Mãe'] = args;
      const { json } = await chamar(`/pareamentos/${codigo}/aceitar`, 'POST', { apelido });
      gravar({ ...e, idosoId: json.idosoId });
      return mostrar(json);
    }
    case 'painel':
      return mostrar((await chamar('/acompanhados')).json);
    case 'detalhe':
      return mostrar((await chamar(`/acompanhados/${idoso(e)}`)).json);
    case 'eventos':
      return mostrar((await chamar(`/acompanhados/${idoso(e)}/eventos`)).json);
    case 'regra':
    case 'barrar': {
      const id = idoso(e);
      const { versao: _versao, ...config } = (await chamar(`/acompanhados/${id}/config`)).json;
      if (comando === 'regra') config.regraLigacoes = args[0];
      else config.numerosExtras = [...new Set([...config.numerosExtras, args[0]])];
      return mostrar((await chamar(`/acompanhados/${id}/config`, 'PUT', config)).json);
    }
    case 'codigo':
      return console.log(`Código para destravar: ${(await chamar(`/acompanhados/${idoso(e)}`)).json.codigoDestravar}`);
    case 'trocar-codigo':
      return console.log(
        `Código novo: ${(await chamar(`/acompanhados/${idoso(e)}/codigo-destravar`, 'POST')).json.codigoDestravar}`,
      );
    case 'esquecer':
      gravar({});
      return console.log('Sessão apagada.');
    default:
      console.log('Comandos: aceitar <codigo> <apelido> | painel | detalhe | eventos | regra <avisar|bloquear> | barrar <+55...> | codigo | trocar-codigo | esquecer');
  }
}

main().catch((erro: Error) => {
  console.error(erro.message);
  process.exit(1);
});
