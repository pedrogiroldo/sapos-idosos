import { useFocusEffect } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { perdidaDeContato } from '../../modules/protecao-android';
import { corDoContato, inicial } from '../contatos';
import { senior } from '../temaSenior';

const { cor, texto, espaco, raio, tamanho } = senior;

export type Perdida = { nome: string; numero: string; quantidade: number };

// Perdida mais recente de um contato da lista; sem ela (ou se o nativo falhar) não há cartão.
// Relê ao montar, ao ganhar foco e quando o app volta ao primeiro plano.
export function usePerdida(): Perdida | null {
  const [perdida, setPerdida] = useState<Perdida | null>(null);
  const reler = useCallback(() => {
    try {
      setPerdida(perdidaDeContato());
    } catch {
      setPerdida(null);
    }
  }, []);
  useFocusEffect(reler);
  useEffect(() => {
    reler();
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') reler();
    });
    return () => assinatura.remove();
  }, [reler]);
  return perdida;
}

/** "Ana ligou / Você perdeu uma ligação" com "Ligar de volta" (tela inicial e tela de bloqueio). */
export function CartaoPerdida({ perdida, aoLigar }: { perdida: Perdida; aoLigar: () => void }) {
  const { nome, numero, quantidade } = perdida;
  return (
    <View style={styles.perdida}>
      <View style={styles.perdidaQuem}>
        <View style={[styles.perdidaInicial, { backgroundColor: corDoContato(numero) }]}>
          <Text style={[texto.label, { color: cor.inkInverse }]}>{inicial(nome)}</Text>
        </View>
        <View style={styles.perdidaTextos}>
          <Text numberOfLines={1} style={[texto.body, styles.perdidaNome]}>
            {nome} ligou
          </Text>
          <Text style={[texto.caption, { color: cor.inkMuted }]}>
            {quantidade > 1 ? `Você perdeu ${quantidade} ligações` : 'Você perdeu uma ligação'}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ligar de volta para ${nome}`}
        onPress={aoLigar}
        style={styles.perdidaBotao}
      >
        <Phone size={28} color={cor.inkInverse} strokeWidth={2.2} />
        <Text style={styles.perdidaBotaoTexto}>Ligar de volta</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  perdida: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[3],
    padding: espaco[3],
    backgroundColor: cor.surfaceRaised,
    borderWidth: 3,
    borderColor: cor.ink,
    borderRadius: raio.lg,
  },
  perdidaQuem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: espaco[3] },
  perdidaInicial: {
    width: 52,
    height: 52,
    borderRadius: raio.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  perdidaTextos: { flex: 1 },
  perdidaNome: { fontFamily: texto.label.fontFamily, fontSize: 24, color: cor.ink },
  perdidaBotao: {
    minHeight: tamanho.alvoMin,
    maxWidth: 130,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco[2],
    paddingHorizontal: espaco[3],
    backgroundColor: cor.fnLigar,
    borderRadius: raio.md,
  },
  perdidaBotaoTexto: {
    flexShrink: 1,
    fontFamily: texto.label.fontFamily,
    fontSize: 20,
    lineHeight: 22,
    color: cor.inkInverse,
  },
});
