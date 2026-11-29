import { useCallback, useEffect, useRef, useState } from 'react';

import { SemInternet } from '../api/cliente';

/** Carrega e recarrega dados da API; sem internet, mantém o último resultado e diz desde quando. */
export function useDados<T>(carregar: () => Promise<T>, intervaloMs?: number) {
  const [dados, setDados] = useState<T | null>(null);
  const [semInternetDesde, setSemInternetDesde] = useState<Date | null>(null);
  const [erro, setErro] = useState<Error | null>(null);
  const ultimaCarga = useRef<Date | null>(null);
  const montado = useRef(true);
  const carregarRef = useRef(carregar);
  carregarRef.current = carregar;

  const recarregar = useCallback(async () => {
    try {
      const novo = await carregarRef.current();
      if (!montado.current) return;
      ultimaCarga.current = new Date();
      setDados(novo);
      setSemInternetDesde(null);
      setErro(null);
    } catch (e) {
      if (!montado.current) return;
      if (e instanceof SemInternet) setSemInternetDesde(ultimaCarga.current ?? new Date());
      else setErro(e as Error);
    }
  }, []);

  useEffect(() => {
    montado.current = true;
    recarregar();
    const intervalo = intervaloMs ? setInterval(recarregar, intervaloMs) : undefined;
    return () => {
      montado.current = false;
      if (intervalo) clearInterval(intervalo);
    };
  }, [recarregar, intervaloMs]);

  return { dados, semInternetDesde, erro, recarregar };
}
