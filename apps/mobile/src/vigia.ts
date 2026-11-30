import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { estadoVigia, type EstadoVigia } from '../modules/protecao-android';

export type ResultadoCodigo = 'indisponivel' | 'certo' | 'errado';

/**
 * O código fica no app do responsável, que ainda não está ligado a este celular. Por enquanto nunca
 * confere. Quando a ligação existir, o código certo chama `restaurarCelular()`.
 */
export function conferirCodigo(_codigo: string): ResultadoCodigo {
  return 'indisponivel';
}

// Memória da execução: "Voltar ao celular normal" foi tocado. Se a pessoa voltar ao app sem trocar
// a tela inicial, a tela inicial mostra "Celular liberado".
let restaurado = false;
export const marcarRestaurado = () => {
  restaurado = true;
};
export const foiRestaurado = () => restaurado;
export const reiniciarRestaurado = () => {
  restaurado = false;
};

function ler(): EstadoVigia | null {
  try {
    return estadoVigia() ?? null;
  } catch {
    return null;
  }
}

/** Estado do vigia (prender o celular nas telas do app), relido sempre que o app volta ao primeiro plano. `null` = não deu para ler. */
export function useVigia(): { estado: EstadoVigia | null; reler: () => void } {
  const [estado, setEstado] = useState<EstadoVigia | null>(ler);
  const reler = useCallback(() => setEstado(ler()), []);
  useEffect(() => {
    const s = AppState.addEventListener('change', (a) => {
      if (a === 'active') reler();
    });
    return () => s.remove();
  }, [reler]);
  return { estado, reler };
}
