import { router, useFocusEffect } from 'expo-router';
import { Lock, Phone } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { estadoBloqueio, liberar } from '../modules/protecao-android';
import { CONTATO_AJUDA } from '../src/contatos';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

// A ligação comum nunca é bloqueada: estes números ficam sempre à mão.
const CONTATOS = [
  { rotulo: `Ligar para o ${CONTATO_AJUDA.nome}`, tel: CONTATO_AJUDA.telefone },
  { rotulo: 'Polícia · 190', tel: '190' },
  { rotulo: 'SAMU · 192', tel: '192' },
  { rotulo: 'Bombeiros · 193', tel: '193' },
];

const AVISOS = {
  codigo_errado: 'Código errado. Peça um código novo ao responsável.',
  travado: 'Muitas tentativas. Espere 5 minutos e tente de novo.',
} as const;

// WhatsApp, Facebook e SMS pausados depois de um golpe: só o responsável libera (código TOTP).
export default function Bloqueio() {
  const tema = useTema();
  const [estado] = useState(estadoBloqueio);
  const [pedindoCodigo, setPedindoCodigo] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (!estado.bloqueado) router.replace('/inicio');
  }, [estado]);

  // "Voltar" não sai: o idoso não pode fugir da pausa pelo botão.
  useFocusEffect(
    useCallback(() => {
      const assinatura = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => assinatura.remove();
    }, []),
  );

  if (!estado.bloqueado) return null;

  const tentarLiberar = () => {
    const resultado = liberar(codigo.trim());
    if (resultado === 'liberado') {
      router.replace('/inicio');
      return;
    }
    setCodigo('');
    setAviso(AVISOS[resultado]);
  };

  return (
    <ScrollView style={{ backgroundColor: tema.dangerSoft }} contentContainerStyle={styles.tela}>
      <Lock size={48} color={tema.danger} strokeWidth={2.2} />
      <Text style={[type.pAlert, { color: tema.dangerInk }]}>WhatsApp, Facebook e SMS estão pausados.</Text>
      {estado.motivo ? <Text style={[type.pBody, { color: tema.dangerInk }]}>{estado.motivo}</Text> : null}
      {estado.frase ? <Text style={[type.pBody, { color: tema.ink }]}>{estado.frase}</Text> : null}

      <View style={styles.contatos}>
        {CONTATOS.map((c) => (
          <Pressable
            key={c.tel}
            accessibilityRole="button"
            accessibilityLabel={c.rotulo}
            onPress={() => Linking.openURL(`tel:${c.tel}`).catch(() => undefined)}
            style={[styles.botao, { backgroundColor: tema.safe }]}
          >
            <Phone size={24} color={tema.onSafe} strokeWidth={2.2} />
            <Text style={[type.pAction, { color: tema.onSafe }]}>{c.rotulo}</Text>
          </Pressable>
        ))}
      </View>

      {pedindoCodigo ? (
        <View style={styles.codigo}>
          <TextInput
            accessibilityLabel="Código de 6 números"
            value={codigo}
            onChangeText={setCodigo}
            keyboardType="number-pad"
            maxLength={6}
            style={[styles.campo, type.pAction, { color: tema.ink, backgroundColor: tema.surfaceCard }]}
          />
          {aviso ? <Text style={[type.pBody, { color: tema.dangerInk }]}>{aviso}</Text> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Liberar"
            onPress={tentarLiberar}
            style={[styles.botao, { backgroundColor: tema.brand }]}
          >
            <Text style={[type.pAction, { color: tema.onBrand }]}>Liberar</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Responsável: liberar"
          onPress={() => setPedindoCodigo(true)}
          style={[styles.botao, { backgroundColor: tema.fill }]}
        >
          <Text style={[type.pAction, { color: tema.ink }]}>Responsável: liberar</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { padding: space[5], paddingTop: space[12], paddingBottom: space[8], gap: space[4] },
  contatos: { gap: space[3], marginVertical: space[2] },
  codigo: { gap: space[3] },
  campo: { minHeight: size.targetProtected, borderRadius: radius.md, paddingHorizontal: space[4], letterSpacing: 8 },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    flexDirection: 'row',
    gap: space[2],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
