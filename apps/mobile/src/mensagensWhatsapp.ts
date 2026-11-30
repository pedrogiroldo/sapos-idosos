import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { temMensagemWhatsapp } from '../modules/protecao-android';

function ler(): boolean {
  try {
    return temMensagemWhatsapp();
  } catch {
    return false;
  }
}

/**
 * Há notificação do WhatsApp (sem saber de quem nem o texto). A tela de bloqueio abre com a tela
 * apagada: relê ao ganhar foco e quando o app volta ao primeiro plano.
 */
export function useMensagemWhatsapp(): boolean {
  const [tem, setTem] = useState(ler);
  const reler = useCallback(() => setTem(ler()), []);
  useFocusEffect(reler);
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') reler();
    });
    return () => assinatura.remove();
  }, [reler]);
  return tem;
}
