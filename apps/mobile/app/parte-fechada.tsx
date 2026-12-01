import { router } from 'expo-router';
import { Check, House } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Botao } from '../src/componentes/Botao';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;
const SOME_EM_MS = 10_000;

export default function ParteFechada() {
  useEffect(() => {
    const t = setTimeout(() => router.replace('/inicio'), SOME_EM_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={styles.tela}>
      <View style={styles.centro}>
        <View style={styles.circulo}>
          <House size={76} color={cor.ink} strokeWidth={2.2} />
        </View>
        <Text style={[texto.display, styles.texto, { color: cor.ink }]}>Essa parte do celular está fechada</Text>
        <Text style={[texto.body, styles.texto, { color: cor.inkMuted }]}>
          Voltamos para a tela inicial. Está tudo certo.
        </Text>
      </View>
      <Botao rotulo="Ir para o início" Icone={Check} onPress={() => router.replace('/inicio')} />
      <Text style={[texto.caption, styles.texto, { color: cor.inkMuted }]}>Esta tela some sozinha em 10 segundos.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.surface, padding: espaco[4], paddingTop: 48, gap: espaco[3] },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: espaco[5] },
  circulo: {
    width: 148,
    height: 148,
    borderRadius: raio.full,
    backgroundColor: cor.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: { textAlign: 'center' },
});
