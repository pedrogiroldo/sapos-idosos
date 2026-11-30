import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { lerModo, type Modo } from '../src/modo';

const DESTINO: Record<Modo | 'nenhum', '/modo' | '/inicio' | '/familia'> = {
  nenhum: '/modo',
  idoso: '/inicio',
  responsavel: '/familia',
};

export default function Index() {
  const [modo, setModo] = useState<Modo | 'nenhum' | null>(null);
  useEffect(() => {
    lerModo()
      .then((m) => setModo(m ?? 'nenhum'))
      .catch(() => setModo('nenhum'));
  }, []);
  if (!modo) return <View style={{ flex: 1 }} />;
  return (
    <View testID="rota-inicial-pronta" style={{ flex: 1 }}>
      <Redirect href={DESTINO[modo]} />
    </View>
  );
}
