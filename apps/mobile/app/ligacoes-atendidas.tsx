import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { atendidas, type Atendida } from '../modules/protecao-android';
import { descreverAtendida, formatarNumero } from '../src/textos';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

export default function LigacoesAtendidas() {
  const tema = useTema();
  const [itens] = useState<Atendida[]>(() => atendidas());

  return (
    <ScrollView
      style={{ backgroundColor: tema.surfacePage }}
      contentContainerStyle={styles.conteudo}
      bounces={false}
      overScrollMode="never"
    >
      <Text style={[type.fTitle, { color: tema.ink }]}>Ligações atendidas</Text>
      {itens.length === 0 ? (
        <Text style={[type.pBody, { color: tema.ink }]}>Nenhuma ligação ainda.</Text>
      ) : (
        itens.map((item) => (
          <View
            key={`${item.quando}-${item.numero ?? 'oculto'}`}
            style={[styles.cartao, { backgroundColor: tema.surfaceCard }]}
          >
            <Text style={[type.pAction, { color: tema.ink }]}>{descreverAtendida(item.tipo)}</Text>
            <Text style={[type.fBody, { color: tema.inkMuted }]}>{formatarNumero(item.numero)}</Text>
            {item.frase ? <Text style={[type.pBody, { color: tema.ink }]}>{item.frase}</Text> : null}
          </View>
        ))
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/demo')}
        style={[styles.botao, { backgroundColor: tema.fill }]}
      >
        <Text style={[type.pAction, { color: tema.ink }]}>Voltar</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  conteudo: { padding: space[5], paddingTop: space[12], paddingBottom: space[8], gap: space[3] },
  cartao: { borderRadius: radius.lg, padding: space[4], gap: space[2] },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
