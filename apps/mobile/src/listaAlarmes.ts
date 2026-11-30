import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { alarmes, type Alarme } from '../modules/protecao-android';

export function lerAlarmes(): Alarme[] {
  try {
    return alarmes();
  } catch {
    return [];
  }
}

// Lê os alarmes ao montar e sempre que a tela volta ao foco.
export function useAlarmes(): [Alarme[], () => void] {
  const [lista, setLista] = useState<Alarme[]>(lerAlarmes);
  const reler = useCallback(() => setLista(lerAlarmes()), []);
  useFocusEffect(reler);
  return [lista, reler];
}
