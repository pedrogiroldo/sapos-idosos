import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Pressable, Text } from 'react-native';

import { senior } from '../temaSenior';

export function Voltar() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Voltar"
      onPress={() => router.back()}
      style={{
        height: senior.tamanho.alvoMin,
        borderRadius: senior.raio.full,
        backgroundColor: senior.cor.ink,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: senior.espaco[2],
      }}
    >
      <ArrowLeft size={32} color={senior.cor.inkInverse} strokeWidth={2.5} />
      <Text style={[senior.texto.action, { color: senior.cor.inkInverse }]}>Voltar</Text>
    </Pressable>
  );
}
