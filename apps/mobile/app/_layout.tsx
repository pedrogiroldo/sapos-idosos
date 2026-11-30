import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { FONTES } from '../src/temaSenior';

SplashScreen.preventAutoHideAsync().catch(() => {});

import { useSincronizacaoIdoso } from '../src/sincronizacao';

export default function RootLayout() {
  // Só envia algo no modo idoso, depois de pareado (sincronizar() confere os dois).
  useSincronizacaoIdoso();
  const [carregou, erro] = useFonts(FONTES);
  const pronto = carregou || erro !== null;

  useEffect(() => {
    // Com erro de fonte o app segue com a fonte do sistema; nunca fica preso na splash.
    if (pronto) SplashScreen.hideAsync().catch(() => {});
  }, [pronto]);

  if (!pronto) return null;
  return <Stack screenOptions={{ headerShown: false }} />;
}
