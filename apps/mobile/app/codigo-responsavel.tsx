import { router, useFocusEffect } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useCallback, useContext, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { restaurarCelular } from '../modules/protecao-android';
import { sincronizar } from '../src/sincronizacao';
import { conferirCodigo, marcarRestaurado } from '../src/vigia';
import { Botao } from '../src/componentes/Botao';
import { Voltar } from '../src/componentes/Voltar';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio, tamanho } = senior;
const TAMANHO = 4;
const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'Apagar'];

export default function CodigoResponsavel() {
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;
  const [digitos, setDigitos] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);

  // O app é a tela inicial: o botão de início do Android não troca de rota. O menu liberado não pode
  // ficar aberto esperando outra pessoa; ao sair da tela ou ir para o fundo, volta ao teclado vazio.
  const fechar = useCallback(() => {
    setMenu(false);
    setDigitos('');
    setAviso(null);
  }, []);
  useFocusEffect(useCallback(() => fechar, [fechar]));
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'background') fechar();
    });
    return () => assinatura.remove();
  }, [fechar]);

  const apertar = (t: string) => {
    setAviso(null);
    setDigitos((d) => (t === 'Apagar' ? d.slice(0, -1) : (d + t).slice(0, TAMANHO)));
  };

  const liberar = () => {
    const r = conferirCodigo(digitos);
    if (r === 'certo') {
      setDigitos('');
      setMenu(true);
      return;
    }
    setDigitos('');
    if (r === 'errado') setAviso('Código errado. Tente de novo.');
    else if (r === 'travado') setAviso('Muitas tentativas. Espere 5 minutos e tente de novo.');
    else {
      setAviso('Este celular ainda não recebeu o código. Ligue a internet e tente de novo.');
      // Idoso pareado antes do código existir: busca o código agora. Sem parear, não há código:
      // vai parear (com o Voltar para trocar o modo).
      sincronizar()
        .then((r) => {
          if (r === 'nao_pareado') router.replace('/parear?primeira=1');
        })
        .catch(() => undefined);
    }
  };

  const voltarAoNormal = () => {
    marcarRestaurado();
    restaurarCelular();
  };

  if (menu) {
    return (
      <View style={[styles.tela, { paddingTop: topo }]}>
        <Text accessibilityRole="header" style={[texto.label, { color: cor.ink }]}>
          Código certo
        </Text>
        <View style={styles.flex} />
        <Botao rotulo="Voltar ao celular normal" variante="escuro" altura={112} onPress={voltarAoNormal} />
        <Botao rotulo="Painel de demonstração" variante="contorno" altura={96} onPress={() => router.replace('/demo')} />
        <Botao rotulo="Cancelar" variante="contorno" altura={96} onPress={() => router.replace('/inicio')} />
      </View>
    );
  }

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <Voltar />
      <View>
        <Text style={[texto.label, { color: cor.ink }]}>Código do responsável</Text>
        <Text style={[texto.caption, { color: cor.inkMuted }]}>Digite o código para liberar o celular.</Text>
      </View>
      <View style={styles.caixas}>
        {Array.from({ length: TAMANHO }, (_, i) => (
          <View key={i} style={styles.caixa}>
            <Text style={[texto.display, { color: cor.ink }]}>{i < digitos.length ? '•' : ''}</Text>
          </View>
        ))}
      </View>
      <Text style={[texto.caption, styles.aviso, { color: cor.ink, fontFamily: texto.label.fontFamily }]}>
        {aviso ?? ''}
      </Text>
      <View style={styles.teclado}>
        {TECLAS.map((t, i) =>
          t === '' ? (
            <View key={i} style={styles.tecla} />
          ) : (
            <Pressable
              key={t}
              accessibilityRole="button"
              accessibilityLabel={t}
              accessibilityState={{ disabled: t === 'Apagar' && digitos.length === 0 }}
              disabled={t === 'Apagar' && digitos.length === 0}
              onPress={() => apertar(t)}
              style={[styles.tecla, t === 'Apagar' ? styles.apagar : styles.numero]}
            >
              <Text style={[t === 'Apagar' ? texto.caption : texto.title, { color: cor.ink, fontFamily: texto.label.fontFamily }]}>
                {t}
              </Text>
            </Pressable>
          ),
        )}
      </View>
      <View style={styles.flex} />
      <Botao rotulo="Liberar o celular" Icone={Lock} onPress={liberar} desabilitado={digitos.length < TAMANHO} />
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco[4],
    paddingBottom: espaco[5],
    gap: espaco[3],
  },
  flex: { flex: 1 },
  caixas: { flexDirection: 'row', gap: espaco[3] },
  caixa: {
    flex: 1,
    height: tamanho.alvoMin,
    borderRadius: raio.md,
    borderWidth: 2,
    borderColor: cor.border,
    backgroundColor: cor.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aviso: { minHeight: 25 },
  teclado: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco[3] },
  tecla: { width: '30.5%', height: tamanho.alvoMin, borderRadius: raio.lg, alignItems: 'center', justifyContent: 'center' },
  numero: { borderWidth: 2, borderColor: cor.border, backgroundColor: cor.surfaceRaised },
  apagar: { borderWidth: 3, borderColor: cor.ink },
});
