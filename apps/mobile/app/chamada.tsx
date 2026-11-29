import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  alternarMudo,
  alternarVivaVoz,
  aoMudarChamada,
  atender,
  desligar,
  enviarTecla,
  estadoChamada,
  recusar,
  type EstadoChamada,
} from '../modules/protecao-android';
import { formatarNumero } from '../src/textos';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export default function Chamada() {
  const tema = useTema();
  const [estado, setEstado] = useState<EstadoChamada>(() => estadoChamada());
  const [teclado, setTeclado] = useState(false);

  useEffect(() => {
    const assinatura = aoMudarChamada(setEstado);
    // Pode ter havido mudança entre o estado inicial e a assinatura.
    setEstado(estadoChamada());
    return () => assinatura.remove();
  }, []);

  useEffect(() => {
    if (!estado.ativa) router.replace('/inicio');
  }, [estado.ativa]);

  const botaoAtender = (
    <Pressable
      key="atender"
      accessibilityRole="button"
      onPress={atender}
      style={[styles.botao, { backgroundColor: tema.safe }]}
    >
      <Text style={[type.pAction, { color: tema.onSafe }]}>Atender</Text>
    </Pressable>
  );
  const botaoRecusar = (
    <Pressable
      key="recusar"
      accessibilityRole="button"
      onPress={recusar}
      style={[styles.botao, { backgroundColor: estado.cuidado ? tema.danger : tema.fill }]}
    >
      <Text style={[type.pAction, { color: estado.cuidado ? tema.onDanger : tema.ink }]}>
        Não atender
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.tela, { backgroundColor: tema.surfacePage }]}>
      <View style={styles.topo}>
        <Text style={[type.pVerdict, styles.centro, { color: tema.ink }]}>
          {formatarNumero(estado.numero)}
        </Text>
        {estado.recebendo && estado.cuidado ? (
          <View style={[styles.aviso, { backgroundColor: tema.cautionSoft }]}>
            <Text style={[type.pAction, { color: tema.cautionInk }]}>Atenda com cuidado</Text>
            <Text style={[type.pBody, { color: tema.cautionInk }]}>Não passe senha nem código.</Text>
          </View>
        ) : null}
      </View>

      {estado.recebendo ? (
        <View style={styles.botoes}>
          {estado.cuidado ? [botaoRecusar, botaoAtender] : [botaoAtender, botaoRecusar]}
        </View>
      ) : teclado ? (
        <View style={styles.botoes}>
          <View style={styles.grade}>
            {TECLAS.map((d) => (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={d}
                onPress={() => enviarTecla(d)}
                style={[styles.tecla, { backgroundColor: tema.surfaceCard }]}
              >
                <Text style={[type.fTitle, { color: tema.ink }]}>{d}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setTeclado(false)}
            style={[styles.botao, { backgroundColor: tema.fill }]}
          >
            <Text style={[type.pAction, { color: tema.ink }]}>Voltar</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.botoes}>
          <View style={styles.linha}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: estado.vivaVoz }}
              onPress={alternarVivaVoz}
              style={[styles.controle, { backgroundColor: estado.vivaVoz ? tema.brand : tema.fill }]}
            >
              <Text style={[type.pLabel, { color: estado.vivaVoz ? tema.onBrand : tema.ink }]}>
                Viva-voz
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: estado.mudo }}
              onPress={alternarMudo}
              style={[styles.controle, { backgroundColor: estado.mudo ? tema.brand : tema.fill }]}
            >
              <Text style={[type.pLabel, { color: estado.mudo ? tema.onBrand : tema.ink }]}>Mudo</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTeclado(true)}
              style={[styles.controle, { backgroundColor: tema.fill }]}
            >
              <Text style={[type.pLabel, { color: tema.ink }]}>Teclado</Text>
            </Pressable>
          </View>
        </View>
      )}
      {!estado.recebendo ? (
        <Pressable
          accessibilityRole="button"
          onPress={desligar}
          style={[styles.botao, styles.desligar, { backgroundColor: tema.danger }]}
        >
          <Text style={[type.pAction, styles.textoDesligar, { color: tema.onDanger }]}>Desligar</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: space[5], paddingTop: space[12], paddingBottom: space[8], gap: space[5] },
  topo: { alignItems: 'center', gap: space[4] },
  centro: { textAlign: 'center' },
  aviso: { borderRadius: radius.lg, padding: space[5], gap: space[2], alignSelf: 'stretch' },
  botoes: { marginTop: 'auto', gap: space[3] },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desligar: { minHeight: size.targetProtectedMax },
  textoDesligar: { fontSize: 22 },
  linha: { flexDirection: 'row', gap: space[3] },
  controle: {
    flex: 1,
    minHeight: size.targetProtected,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  tecla: {
    width: '30.5%',
    flexGrow: 1,
    minHeight: size.targetProtected,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
