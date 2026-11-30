import { addEventListener as ouvirRede } from '@react-native-community/netinfo';
import {
  addBatteryLevelListener,
  addBatteryStateListener,
  BatteryState,
  getBatteryLevelAsync,
  getBatteryStateAsync,
} from 'expo-battery';
import { useEffect, useState } from 'react';

import { nivelSinal } from '../modules/protecao-android';

export const BATERIA_FRACA = 15;

export type EstadoCelular = {
  bateria: number | null;
  /** Cabo ligado (carregando ou já cheia no cabo). */
  carregando: boolean;
  internet: 'wifi' | 'dados' | 'nenhuma' | null;
  sinal: number | null;
};

// expo-battery: 0..1, ou -1 se desconhecido.
const percentual = (nivel: number): number | null =>
  nivel < 0 ? null : Math.round(nivel * 100);

const noCabo = (estado: BatteryState): boolean =>
  estado === BatteryState.CHARGING || estado === BatteryState.FULL;

export function useEstadoCelular(): EstadoCelular {
  const [estado, setEstado] = useState<EstadoCelular>({
    bateria: null,
    carregando: false,
    internet: null,
    sinal: null,
  });

  useEffect(() => {
    let ativo = true;
    const mudar = (parcial: Partial<EstadoCelular>) => {
      if (ativo) setEstado((e) => ({ ...e, ...parcial }));
    };

    // Nada daqui pode derrubar a tela inicial: falha vira "desconhecido".
    try {
      const n = nivelSinal();
      mudar({ sinal: n < 0 ? null : n });
    } catch {
      mudar({ sinal: null });
    }

    let tirarBateria: (() => void) | undefined;
    try {
      getBatteryLevelAsync()
        .then((n) => mudar({ bateria: percentual(n) }))
        .catch(() => undefined);
      const s = addBatteryLevelListener(({ batteryLevel }) =>
        mudar({ bateria: percentual(batteryLevel) }),
      );
      tirarBateria = () => s?.remove?.();
    } catch {
      // sem bateria no estado
    }

    let tirarCarga: (() => void) | undefined;
    try {
      getBatteryStateAsync()
        .then((e) => mudar({ carregando: noCabo(e) }))
        .catch(() => undefined);
      const s = addBatteryStateListener(({ batteryState }) => mudar({ carregando: noCabo(batteryState) }));
      tirarCarga = () => s?.remove?.();
    } catch {
      // sem carga no estado
    }

    let tirarRede: (() => void) | undefined;
    try {
      // O netinfo chama o ouvinte logo ao assinar, com o estado atual.
      tirarRede = ouvirRede((rede) => {
        if (rede.isConnected === null) return mudar({ internet: null });
        if (!rede.isConnected) return mudar({ internet: 'nenhuma' });
        mudar({ internet: rede.type === 'wifi' ? 'wifi' : 'dados' });
      });
    } catch {
      // sem internet no estado
    }

    return () => {
      ativo = false;
      tirarBateria?.();
      tirarCarga?.();
      tirarRede?.();
    };
  }, []);

  return estado;
}
