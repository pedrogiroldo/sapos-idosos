// O celular do idoso manda estado e eventos e recebe a configuração (abordagem A da spec).
import type { ConfigIdoso, CorpoSincronizar, RespostaSincronizar } from '@sapos/contratos';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import {
  confirmarEventos,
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

export async function aplicarConfig(config: ConfigIdoso): Promise<void> {
  definirRegra(config.regraLigacoes);
  gravarExtras(config.numerosExtras);
  await gravarConfigLocal(config);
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
      eventos: eventosPendentes(),
    };
    const resposta = await api<RespostaSincronizar>('/sincronizar', { metodo: 'POST', corpo });
    confirmarEventos(resposta.eventosRecebidos);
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
