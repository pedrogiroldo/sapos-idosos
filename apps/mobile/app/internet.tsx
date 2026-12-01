import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Signal, Wifi } from 'lucide-react-native';
import { useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { abrirInternetDoChip, dadosMoveis, redeAtual, type DadosMoveis } from '../modules/protecao-android';
import { Voltar } from '../src/componentes/Voltar';
import { useEstadoCelular } from '../src/estadoCelular';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

// Nada do nativo pode derrubar a tela: falha vira "desconhecido".
function ler<T>(f: () => T): T | null {
  try {
    return f();
  } catch {
    return null;
  }
}

/** Lê o chip e a rede ao abrir, ao ganhar foco e quando o app volta (a janelinha do Android fechou). */
function useInternet() {
  const [chip, setChip] = useState<DadosMoveis | null>(() => ler(dadosMoveis));
  const [rede, setRede] = useState<string | null>(() => ler(redeAtual));
  const reler = useCallback(() => {
    setChip(ler(dadosMoveis));
    setRede(ler(redeAtual));
  }, []);
  useFocusEffect(reler);
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') reler();
    });
    return () => assinatura.remove();
  }, [reler]);
  return { chip, rede, reler };
}

function Opcao({ rotulo, onPress, children }: { rotulo: string; onPress?: () => void; children: ReactNode }) {
  const Caixa = onPress ? Pressable : View;
  return (
    <Caixa
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? rotulo : undefined}
      onPress={onPress}
      style={styles.opcao}
    >
      {children}
      {onPress ? <ChevronRight size={32} color={cor.ink} strokeWidth={2.5} /> : null}
    </Caixa>
  );
}

export default function Internet() {
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;
  const { internet } = useEstadoCelular();
  const { chip, rede, reler } = useInternet();

  const resumo =
    internet === 'wifi'
      ? 'Você está com internet pelo Wi-Fi.'
      : internet === 'dados'
        ? 'Você está com internet pelo chip.'
        : internet === 'nenhuma'
          ? 'Você está sem internet. Escolha um jeito de ligar.'
          : null;

  const textoWifi = internet === 'wifi' ? (rede ? `Ligado em: ${rede}` : 'Ligado') : 'Sem rede. Toque para escolher';

  const abrirChip = async () => {
    const abriu = await abrirInternetDoChip().catch(() => false);
    if (!abriu) router.push({ pathname: '/nao-abriu', params: { app: 'a internet do chip' } });
    reler();
  };

  const ligada = chip === 'ligada';
  const etiqueta = chip === 'ligada' ? 'Ligada' : chip === 'desligada' ? 'Desligada' : null;

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <Voltar />
      <Text style={[texto.title, { color: cor.ink }]}>Internet</Text>
      {resumo ? <Text style={[texto.body, { color: cor.inkMuted }]}>{resumo}</Text> : null}

      <Opcao rotulo={`Wi-Fi, ${textoWifi}`} onPress={() => router.push('/wifi')}>
        <Wifi size={56} color={cor.ink} strokeWidth={2.2} />
        <View style={styles.flex}>
          <Text style={[texto.title, { color: cor.ink }]}>Wi-Fi</Text>
          <Text style={[texto.caption, styles.frase, { color: cor.inkMuted }]}>{textoWifi}</Text>
        </View>
      </Opcao>

      <Opcao
        rotulo={`Internet do chip, ${etiqueta ?? 'Não deu para ver agora'}`}
        onPress={chip === 'semChip' ? undefined : abrirChip}
      >
        <Signal size={56} color={cor.ink} strokeWidth={2.2} />
        <View style={[styles.flex, styles.chipTexto]}>
          <Text style={[texto.title, { color: cor.ink }]}>Internet do chip</Text>
          {etiqueta ? (
            <View style={[styles.etiqueta, { backgroundColor: ligada ? cor.ink : cor.surfaceRaised }]}>
              <Text style={[texto.caption, styles.etiquetaTexto, { color: ligada ? cor.inkInverse : cor.ink }]}>
                {etiqueta}
              </Text>
            </View>
          ) : (
            <Text style={[texto.caption, styles.frase, { color: cor.inkMuted }]}>
              {chip === 'semChip' ? 'Sem chip no celular' : 'Não deu para ver agora'}
            </Text>
          )}
        </View>
      </Opcao>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco[4],
    paddingBottom: espaco[5],
    gap: espaco[4],
  },
  flex: { flex: 1 },
  opcao: {
    minHeight: 150,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[4],
    padding: espaco[4],
    borderRadius: raio.lg,
    borderWidth: 3,
    borderColor: cor.ink,
    backgroundColor: cor.surfaceRaised,
  },
  frase: { fontSize: 20 },
  chipTexto: { gap: espaco[2] },
  etiqueta: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: espaco[4],
    borderRadius: raio.full,
    borderWidth: 3,
    borderColor: cor.ink,
  },
  etiquetaTexto: { fontFamily: texto.label.fontFamily, fontSize: 20 },
});
