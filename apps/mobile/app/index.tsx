import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { lerModo, lerPareado, type Modo } from '../src/modo';

// O launcher do idoso só existe depois de parear com o responsável. Sem parear, a tela de parear
// abre como "primeira vez": tem o "Voltar" (e o voltar do Android) para trocar o modo.
type Destino = '/modo' | '/parear?primeira=1' | '/inicio' | '/familia';

const DESTINO: Record<Modo | 'nenhum', Destino> = {
  nenhum: '/modo',
  idoso: '/inicio',
  responsavel: '/familia',
};

export default function Index() {
  const [destino, setDestino] = useState<Destino | null>(null);
  useEffect(() => {
    (async () => {
      const modo = (await lerModo()) ?? 'nenhum';
      if (modo === 'idoso' && !(await lerPareado())) return '/parear?primeira=1' as const;
      return DESTINO[modo];
    })()
      .catch(() => '/modo' as const)
      .then(setDestino);
  }, []);
  if (!destino) return <View style={{ flex: 1 }} />;
  return (
    <View testID="rota-inicial-pronta" style={{ flex: 1 }}>
      <Redirect href={destino} />
    </View>
  );
}
