import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ligar } from '../modules/protecao-android';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

const TECLAS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['*', '0', '#'],
];

// Aceita "tel:11988880001" ou só os dígitos; guarda só o que se disca.
const limpar = (valor?: string) => (valor ?? '').replace(/^tel:/i, '').replace(/[^0-9*#+]/g, '');

export default function Discar() {
  const tema = useTema();
  const { numero: inicial } = useLocalSearchParams<{ numero?: string }>();
  const [numero, setNumero] = useState(() => limpar(inicial));

  const ligarAgora = () => {
    if (numero) ligar(numero);
  };

  return (
    <View style={[styles.tela, { backgroundColor: tema.surfacePage }]}>
      <Text
        testID="numero-digitado"
        accessibilityLiveRegion="polite"
        style={[type.fTitle, styles.numero, { color: tema.ink }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {numero}
      </Text>

      <View style={styles.teclado}>
        {TECLAS.map((linha) => (
          <View key={linha.join('')} style={styles.linha}>
            {linha.map((d) => (
              <Pressable
                key={d}
                testID={`tecla-${d}`}
                accessibilityRole="button"
                accessibilityLabel={d}
                onPress={() => setNumero((n) => n + d)}
                style={[styles.tecla, { backgroundColor: tema.surfaceCard }]}
              >
                <Text style={[type.fTitle, { color: tema.ink }]}>{d}</Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      <View style={styles.acoes}>
        <Pressable
          accessibilityRole="button"
          onPress={ligarAgora}
          style={[styles.botao, styles.ligar, { backgroundColor: tema.safe }]}
        >
          <Text style={[type.pAction, { color: tema.onSafe }]}>Ligar</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setNumero((n) => n.slice(0, -1))}
          style={[styles.botao, styles.apagar, { backgroundColor: tema.fill }]}
        >
          <Text style={[type.pAction, { color: tema.ink }]}>Apagar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, padding: space[5], paddingTop: space[12], gap: space[5] },
  numero: { textAlign: 'center', minHeight: 48 },
  teclado: { gap: space[3] },
  linha: { flexDirection: 'row', gap: space[3] },
  tecla: {
    flex: 1,
    minHeight: size.targetProtected,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acoes: { marginTop: 'auto', flexDirection: 'row', gap: space[3] },
  botao: {
    minHeight: size.targetProtectedMax,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ligar: { flex: 2 },
  apagar: { flex: 1 },
});
