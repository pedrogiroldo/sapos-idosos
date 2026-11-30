import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { TriangleAlert } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { aoMudarChamada, atender, estadoChamada, recusar } from '../modules/protecao-android';
import { formatarNumero } from '../src/textos';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

// Falha nativa nunca prende a pessoa nesta tela.
function tentar(acao: () => unknown) {
  try {
    acao();
  } catch {
    // segue em frente
  }
}

// Sem estado nativo, trata como sem ligação só se o módulo disser que não há.
function tentarEstado(): boolean {
  try {
    return estadoChamada().ativa;
  } catch {
    return true;
  }
}

export default function ChamadaResumo() {
  const tema = useTema();
  const { frase, cuidado, numero } = useLocalSearchParams<{
    frase?: string;
    cuidado?: string;
    numero?: string;
  }>();
  const comCuidado = cuidado === 'true';

  useEffect(() => {
    const tipo = comCuidado
      ? Haptics.NotificationFeedbackType.Warning
      : Haptics.NotificationFeedbackType.Success;
    Promise.resolve(Haptics.notificationAsync(tipo)).catch(() => undefined);
  }, [comCuidado]);

  useEffect(() => {
    if (!tentarEstado()) router.replace('/inicio');
    const assinatura = aoMudarChamada((e) => {
      if (!e.ativa) router.replace('/inicio');
    });
    return () => assinatura.remove();
  }, []);

  const aceitar = () => {
    tentar(atender);
    router.replace('/chamada');
  };
  const recusarChamada = () => {
    tentar(recusar);
    router.replace('/inicio');
  };

  const fundo = comCuidado ? tema.dangerDeep : tema.surfacePage;
  const tinta = comCuidado ? tema.onDangerDeep : tema.ink;
  const tintaSuave = comCuidado ? tema.onDangerDeepMuted : tema.inkMuted;

  const botaoAtender = (
    <Pressable
      key="atender"
      accessibilityRole="button"
      onPress={aceitar}
      style={[styles.botao, { backgroundColor: comCuidado ? tema.dangerDeepAction : tema.safe }]}
    >
      <Text style={[type.pAction, { color: comCuidado ? tema.onDangerDeep : tema.onSafe }]}>
        Atender
      </Text>
    </Pressable>
  );
  const botaoRecusar = (
    <Pressable
      key="recusar"
      accessibilityRole="button"
      onPress={recusarChamada}
      style={[styles.botao, { backgroundColor: comCuidado ? tema.onDangerDeep : tema.fill }]}
    >
      <Text style={[type.pAction, { color: comCuidado ? tema.danger : tema.ink }]}>
        Não atender
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.tela, { backgroundColor: fundo }]}>
      <View style={styles.topo}>
        {comCuidado ? <TriangleAlert size={48} color={tema.onDangerDeep} strokeWidth={2.2} /> : null}
        <Text style={[type.pVerdict, styles.centro, { color: tinta }]}>
          {comCuidado ? 'Atenda com cuidado' : 'A assistente atendeu'}
        </Text>
        <Text style={[type.pBody, styles.centro, { color: tintaSuave }]}>
          {formatarNumero(numero ?? null)}
        </Text>
      </View>

      <View style={[styles.cartao, { backgroundColor: comCuidado ? tema.alarmCard : tema.surfaceCard }]}>
        <Text style={[type.pBody, { color: comCuidado ? tema.alarmCardInk : tema.ink }]}>
          {frase || 'A assistente filtrou esta ligação.'}
        </Text>
        {comCuidado ? (
          <Text style={[type.pBody, { color: tema.alarmCardInk }]}>Não passe senha nem código.</Text>
        ) : null}
      </View>

      <View style={styles.botoes}>
        {comCuidado ? [botaoRecusar, botaoAtender] : [botaoAtender, botaoRecusar]}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    paddingHorizontal: space[5],
    paddingTop: space[12],
    paddingBottom: space[8],
    gap: space[5],
  },
  topo: { alignItems: 'center', gap: space[3] },
  centro: { textAlign: 'center' },
  cartao: { borderRadius: radius.lg, padding: space[5], gap: space[3] },
  botoes: { marginTop: 'auto', gap: space[3] },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
