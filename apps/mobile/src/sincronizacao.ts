// O celular do idoso manda estado e eventos e recebe a configuração (abordagem A da spec).
import { esquemaEvento, type ConfigIdoso, type CorpoSincronizar, type Destravar, type Evento, type RespostaSincronizar } from '@sapos/contratos';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import {
  confirmarEventos,
  definirCodigoDestravar,
  definirRegra,
  eventosPendentes,
  gravarExtras,
  regra,
  versaoBase,
} from '../modules/protecao-android';
import { api } from './api/cliente';
import { gravarConfigLocal, lerConfigLocal } from './configLocal';
import { estadoPermissoes } from './estadoPermissoes';
import { lerModo, lerPareado } from './modo';

const INTERVALO_MS = 60_000;

export type ResultadoSincronizacao = 'ok' | 'nao_pareado' | 'falhou';

/** Um evento que a API recusaria travaria a fila para sempre: descarta e segue com os válidos. */
function eventosValidos(): Evento[] {
  const validos: Evento[] = [];
  const invalidos: string[] = [];
  for (const e of eventosPendentes() as unknown[]) {
    const lido = esquemaEvento.safeParse(e);
    if (lido.success) validos.push(lido.data);
    else invalidos.push(String((e as { id?: unknown })?.id ?? ''));
  }
  if (invalidos.length) confirmarEventos(invalidos);
  return validos;
}

export async function aplicarConfig(config: ConfigIdoso): Promise<void> {
  definirRegra(config.regraLigacoes);
  gravarExtras(config.numerosExtras);
  await gravarConfigLocal(config);
}

/** Guarda sal e hash do código de destravar. Sem eles (API antiga) mantém o que já está guardado; falha do nativo não derruba quem chama. */
export function guardarDestravar(d: Destravar | null | undefined): void {
  if (!d) return;
  try {
    definirCodigoDestravar(d.sal, d.hash);
  } catch {
    // o código guardado continua o anterior; a próxima sincronização tenta de novo
  }
}

async function sincronizarAgora(): Promise<ResultadoSincronizacao> {
  if ((await lerModo()) !== 'idoso' || !(await lerPareado())) return 'nao_pareado';
  try {
    const guardada = await lerConfigLocal();
    const corpo: CorpoSincronizar = {
      estado: await estadoPermissoes(),
      regraAtual: regra(),
      versaoBase: versaoBase(),
      versaoConfig: guardada?.versao ?? 0,
      eventos: eventosValidos(),
    };
    const resposta = await api<RespostaSincronizar>('/sincronizar', { metodo: 'POST', corpo });
    confirmarEventos(resposta.eventosRecebidos);
    // Primeiro o código: uma falha ao aplicar a configuração não pode deixar o celular sem ele.
    guardarDestravar(resposta.destravar);
    if (resposta.config) await aplicarConfig(resposta.config);
    return 'ok';
  } catch {
    return 'falhou';
  }
}

let emAndamento: Promise<ResultadoSincronizacao> | null = null;

/** Uma sincronização por vez: quem chama durante uma em andamento recebe o mesmo resultado. */
export function sincronizar(): Promise<ResultadoSincronizacao> {
  emAndamento ??= sincronizarAgora().finally(() => {
    emAndamento = null;
  });
  return emAndamento;
}

/** Sincroniza ao abrir, ao voltar para a frente e a cada 60 s. Nunca mostra nada ao idoso. */
export function useSincronizacaoIdoso(): void {
  useEffect(() => {
    sincronizar();
    const intervalo = setInterval(sincronizar, INTERVALO_MS);
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') sincronizar();
    });
    return () => {
      clearInterval(intervalo);
      assinatura.remove();
    };
  }, []);
}
