import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { sincronizarComIntervalo } from '../src/sincronizarBase';
import { useSincronizacaoIdoso } from '../src/sincronizacao';
import { FONTES } from '../src/temaSenior';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  // Só envia algo no modo idoso, depois de pareado (sincronizar() confere os dois).
  useSincronizacaoIdoso();
  // Passa a sessão ao nativo e atualiza a base ao abrir e ao voltar ao app, sem passar de uma vez por hora.
  useEffect(() => {
    void sincronizarComIntervalo();
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void sincronizarComIntervalo();
    });
    return () => assinatura.remove();
  }, []);

  const [carregou, erro] = useFonts(FONTES);
  const pronto = carregou || erro !== null;

  useEffect(() => {
    // Com erro de fonte o app segue com a fonte do sistema; nunca fica preso na splash.
    if (pronto) SplashScreen.hideAsync().catch(() => {});
  }, [pronto]);

  if (!pronto) return null;
  return <Stack screenOptions={{ headerShown: false }} />;
}
