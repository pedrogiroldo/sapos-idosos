// Faz o papel do celular do idoso pelo terminal, para testar as telas do responsável com um celular só.
// Uso (de apps/api): pnpm exec tsx scripts/idoso.ts <comando>
//   codigo                         pede um código de pareamento e espera a família digitar (até 10 min)
//   protecao <completa|parcial|desligada>   muda o estado da proteção e sincroniza
//   golpe <avisada|barrada> [tipo] registra uma ligação de golpe (tipo: falso_banco, pix_urgente...)
//   resposta <nao_atender|atender> responde ao último aviso
//   sincronizar                    manda o estado e mostra a configuração, se a família mudou algo
//   esperar                        sincroniza a cada 10 s e mostra o que a família mudar (Ctrl+C para sair)
//   esquecer                       apaga a sessão (o próximo comando vira outro celular)
// API_URL muda o endereço (padrão http://localhost:3000). A sessão fica num arquivo temporário.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const API = (process.env.API_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const ARQUIVO = join(tmpdir(), 'sapos-idoso-simulado.json');

type EstadoProtecao = { telaInicial: boolean; triagem: boolean; avisar: boolean; encerrar: boolean };
type Evento = { id: string; tipo: string; ocorridoEm: string; dados: Record<string, string> };
type Config = { versao: number; regraLigacoes: 'avisar' | 'bloquear'; [chave: string]: unknown };
type Estado = {
  token?: string;
  protecao: EstadoProtecao;
  regra: 'avisar' | 'bloquear';
  versaoConfig: number;
  pendentes: Evento[];
  ultimoAviso?: string;
};

const PROTECAO: Record<string, EstadoProtecao> = {
  completa: { telaInicial: true, triagem: true, avisar: true, encerrar: true },
  parcial: { telaInicial: true, triagem: true, avisar: false, encerrar: false },
  desligada: { telaInicial: false, triagem: false, avisar: false, encerrar: false },
};
const inicial = (): Estado => ({ protecao: PROTECAO.completa, regra: 'avisar', versaoConfig: 0, pendentes: [] });
const ler = (): Estado => (existsSync(ARQUIVO) ? { ...inicial(), ...JSON.parse(readFileSync(ARQUIVO, 'utf8')) } : inicial());
const gravar = (e: Estado) => writeFileSync(ARQUIVO, JSON.stringify(e));
const mostrar = (x: unknown) => console.log(JSON.stringify(x, null, 2));
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
  await chamar('/dispositivos', 'POST', { papel: 'idoso' }, token);
  const novo = { ...atual, token };
  gravar(novo);
  return novo;
}

/** O que o app do idoso faz: manda estado, regra e eventos; aplica a configuração que vier. */
async function sincronizar(silencioso = false): Promise<Config | null> {
  const e = ler();
  const { json } = await chamar('/sincronizar', 'POST', {
    estado: e.protecao,
    regraAtual: e.regra,
    versaoBase: 0,
    versaoConfig: e.versaoConfig,
    eventos: e.pendentes,
  });
  const recebidos = new Set<string>(json.eventosRecebidos);
  const config: Config | null = json.config;
  const depois: Estado = { ...e, pendentes: e.pendentes.filter((ev) => !recebidos.has(ev.id)) };
  if (config) {
    depois.versaoConfig = config.versao;
    depois.regra = config.regraLigacoes;
  }
  gravar(depois);
  if (config) {
    console.log(`${new Date().toLocaleTimeString('pt-BR')}  a família mudou a configuração (versão ${config.versao}):`);
    mostrar(config);
  } else if (!silencioso) {
    console.log(`Sincronizado. ${recebidos.size} evento(s) enviado(s); nada novo da família.`);
  }
  return config;
}

async function main() {
  const [comando, ...args] = process.argv.slice(2);
  switch (comando) {
    case 'codigo': {
      await sessao();
      const { json } = await chamar('/pareamentos', 'POST', { regra: ler().regra });
      console.log(`\n   Código: ${json.codigo.slice(0, 3)} ${json.codigo.slice(3)}   (digite no celular do responsável)\n`);
      const limite = Date.now() + 10 * 60_000;
      while (Date.now() < limite) {
        await pausa(3_000);
        const atual = (await chamar('/pareamentos/atual')).json;
        if (atual.pareado) {
          console.log(`Pareado! ${atual.totalResponsaveis} pessoa(s) acompanham este "celular".`);
          await sincronizar();
          return;
        }
      }
      return console.log('O código venceu. Rode "codigo" de novo.');
    }
    case 'protecao': {
      const nova = PROTECAO[args[0]];
      if (!nova) return console.log('Use: protecao completa | parcial | desligada');
      gravar({ ...(await sessao()), protecao: nova });
      await sincronizar();
      return;
    }
    case 'golpe': {
      const tipo = args[0] === 'barrada' ? 'ligacao_bloqueada' : 'ligacao_avisada';
      const evento: Evento = {
        id: randomUUID(),
        tipo,
        ocorridoEm: new Date().toISOString(),
        dados: { tipoGolpe: args[1] ?? 'falso_banco' },
      };
      const e = await sessao();
      gravar({ ...e, pendentes: [...e.pendentes, evento], ultimoAviso: tipo === 'ligacao_avisada' ? evento.id : e.ultimoAviso });
      await sincronizar();
      return;
    }
    case 'resposta': {
      const e = await sessao();
      if (!e.ultimoAviso) return console.log('Primeiro: golpe avisada');
      const resposta = args[0] === 'atender' ? 'atender' : 'nao_atender';
      const evento: Evento = {
        id: `${e.ultimoAviso}:resposta`,
        tipo: 'alerta_respondido',
        ocorridoEm: new Date().toISOString(),
        dados: { eventoId: e.ultimoAviso, resposta },
      };
      gravar({ ...e, pendentes: [...e.pendentes, evento] });
      await sincronizar();
      return;
    }
    case 'sincronizar':
      await sessao();
      await sincronizar();
      return;
    case 'esperar':
      await sessao();
      console.log('Sincronizando a cada 10 s. Mude algo no celular do responsável. Ctrl+C para sair.');
      for (;;) {
        await sincronizar(true);
        await pausa(10_000);
      }
    case 'esquecer':
      gravar(inicial());
      return console.log('Sessão apagada.');
    default:
      console.log(
        'Comandos: codigo | protecao <completa|parcial|desligada> | golpe <avisada|barrada> [tipo] | ' +
          'resposta <nao_atender|atender> | sincronizar | esperar | esquecer',
      );
  }
}

main().catch((erro: Error) => {
  console.error(erro.message);
  process.exit(1);
});
