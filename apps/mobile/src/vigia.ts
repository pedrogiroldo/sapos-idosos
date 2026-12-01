import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { conferirCodigoDestravar, estadoVigia, type EstadoVigia, type ResultadoDestravar } from '../modules/protecao-android';

/** Confere o código de 4 dígitos do responsável com o que o celular guardou. Sem nativo ou sem código guardado, `sem_codigo`. */
export function conferirCodigo(codigo: string): ResultadoDestravar {
  try {
    return conferirCodigoDestravar(codigo);
  } catch {
    return 'sem_codigo';
  }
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
