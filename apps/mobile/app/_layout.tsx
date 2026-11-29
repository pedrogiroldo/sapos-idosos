import { Stack } from 'expo-router';

import { useSincronizacaoIdoso } from '../src/sincronizacao';

export default function RootLayout() {
  // Só envia algo no modo idoso, depois de pareado (sincronizar() confere os dois).
  useSincronizacaoIdoso();
  return <Stack screenOptions={{ headerShown: false }} />;
}
