// Edição à distância da configuração do celular da pessoa.
import type { ConfigEntrada, ConfigIdoso } from '@sapos/contratos';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';

import { ErroApi, SemInternet } from '../api/cliente';
import { gravarConfig, lerConfig } from './api';
import { useDados } from './usoDados';

/** Igual ao Numero.normalizar do Kotlin: E.164 (+55...) ou null. */
export function normalizarNumero(bruto: string): string | null {
  let d = bruto.replace(/\D/g, '');
  if (d.startsWith('0')) {
    if (d.length === 13 || d.length === 14) d = d.slice(3); // 0 + operadora de 2 dígitos
    else if (d.length === 11 || d.length === 12) d = d.slice(1);
    else return null;
  }
  if (d.length >= 10 && d.length <= 11) return `+55${d}`;
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return `+${d}`;
  return null;
}

const RECARREGA_MS = 30_000;

const semVersao = ({ versao: _versao, ...resto }: ConfigIdoso): ConfigEntrada => resto;

export function useEdicaoConfig(idosoId: string) {
  const carregar = useCallback(() => lerConfig(idosoId), [idosoId]);
  // Recarrega para saber se a internet voltou; o rascunho não é sobrescrito.
  const { dados: salva, semInternetDesde, erro: erroCarga, recarregar } = useDados(carregar, RECARREGA_MS);
  const [mudancas, setMudancas] = useState<Partial<ConfigEntrada>>({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const rascunho: ConfigEntrada | null = salva ? { ...semVersao(salva), ...mudancas } : null;
  const mudou = !!salva && JSON.stringify(rascunho) !== JSON.stringify(semVersao(salva));
  const podeMandar = mudou && !semInternetDesde && !enviando;

  const mudar = (p: Partial<ConfigEntrada>) => {
    setErro(null);
    setMudancas((atual) => ({ ...atual, ...p }));
  };

  const mandar = async () => {
    if (!podeMandar || !rascunho) return;
    setEnviando(true);
    setErro(null);
    try {
      await gravarConfig(idosoId, rascunho);
      router.canGoBack() ? router.back() : router.replace(`/familia/${idosoId}`);
    } catch (e) {
      setErro(
        e instanceof ErroApi
          ? e.message
          : e instanceof SemInternet
            ? 'Sem internet agora. Tente de novo quando conectar.'
            : 'Não deu certo agora. Tente de novo.',
      );
    } finally {
      setEnviando(false);
    }
  };

  return { salva, rascunho, mudar, mandar, enviando, erro, podeMandar, semInternetDesde, erroCarga, recarregar };
}
