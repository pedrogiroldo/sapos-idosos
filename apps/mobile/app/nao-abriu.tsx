import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Voltar } from '../src/componentes/Voltar';
import { senior } from '../src/temaSenior';

export default function NaoAbriu() {
  const { app } = useLocalSearchParams<{ app?: string }>();
  const nome = (app ?? '').toLowerCase();
  return (
    <View style={styles.tela}>
      <View style={styles.texto}>
        <Text style={[senior.texto.title, { color: senior.cor.ink }]}>
          {`Não deu para abrir ${nome}`.trim()}
        </Text>
        <Text style={[senior.texto.body, { color: senior.cor.inkMuted }]}>
          Peça ajuda para alguém da família.
        </Text>
      </View>
      <Voltar />
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: senior.cor.surface,
    padding: senior.espaco[5],
    paddingTop: 64,
    gap: senior.espaco[5],
  },
  texto: { flex: 1, gap: senior.espaco[3] },
});
