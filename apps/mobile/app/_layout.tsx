import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { sincronizarComIntervalo } from '../src/sincronizarBase';

export default function RootLayout() {
  // Registra o aparelho e atualiza a base ao abrir e ao voltar ao app, sem passar de uma vez por hora.
  useEffect(() => {
    void sincronizarComIntervalo();
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void sincronizarComIntervalo();
    });
    return () => assinatura.remove();
  }, []);

  return <Stack screenOptions={{ headerShown: false }} />;
}
