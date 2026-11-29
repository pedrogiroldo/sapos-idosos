import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { guardarResultado } from '../src/ultimoResultado';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';
import { verificar } from '../src/verificador';

// "Isso é golpe?": o idoso cola a mensagem e vê o veredito (mockup IdosoCola).
export default function Golpe() {
  const tema = useTema();
  const [texto, setTexto] = useState('');
  const [olhando, setOlhando] = useState(false);
  // O estado demora um quadro para valer: a ref segura o segundo toque.
  const emAndamento = useRef(false);
  const vazio = texto.trim().length === 0;

  async function verSeEGolpe() {
    if (vazio || emAndamento.current) return;
    emAndamento.current = true;
    setOlhando(true);
    try {
      guardarResultado(await verificar(texto));
      router.push('/veredito');
    } finally {
      emAndamento.current = false;
      setOlhando(false);
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: tema.surfacePage }}
      contentContainerStyle={styles.tela}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable accessibilityRole="button" onPress={() => router.replace('/inicio')} style={styles.voltar}>
        <ChevronLeft size={size.iconUi} color={tema.brandInk} strokeWidth={2.4} />
        <Text style={[type.pBody, { color: tema.brandInk }]}>Voltar ao início</Text>
      </Pressable>

      <Text style={[type.pVerdict, { color: tema.ink }]}>Isso é golpe?</Text>
      <Text style={[type.pBody, { color: tema.inkMuted }]}>
        Cole aqui a mensagem que você achou estranha. Eu olho para você.
      </Text>

      <View style={styles.campo}>
        <Text style={[type.pBody, { color: tema.ink }]}>Mensagem</Text>
        <TextInput
          accessibilityLabel="Mensagem"
          multiline
          value={texto}
          onChangeText={setTexto}
          textAlignVertical="top"
          style={[type.pBody, styles.entrada, { color: tema.ink, backgroundColor: tema.surfaceCard }]}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: vazio || olhando, busy: olhando }}
        disabled={vazio || olhando}
        onPress={() => void verSeEGolpe()}
        style={[styles.botao, { backgroundColor: vazio ? tema.fill : tema.brand }]}
      >
        <Text style={[type.pAction, { color: vazio ? tema.inkMuted : tema.onBrand }]}>
          {olhando ? 'Estou olhando…' : 'Ver se é golpe'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { flexGrow: 1, padding: space[5], paddingTop: space[12], paddingBottom: space[8], gap: space[4] },
  voltar: {
    alignSelf: 'flex-start',
    minHeight: size.targetProtected,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  campo: { gap: space[2] },
  entrada: { minHeight: 180, borderRadius: radius.lg, paddingVertical: space[4], paddingHorizontal: space[5] },
  botao: {
    marginTop: 'auto',
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
