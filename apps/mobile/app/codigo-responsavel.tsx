import { Lock } from 'lucide-react-native';
import { useContext, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { conferirCodigo } from '../src/bloqueio';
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

  const apertar = (t: string) => {
    setAviso(null);
    setDigitos((d) => (t === 'Apagar' ? d.slice(0, -1) : (d + t).slice(0, TAMANHO)));
  };

  const liberar = () => {
    const r = conferirCodigo(digitos);
    // 'certo' só existe quando o app do responsável estiver ligado; aí esta tela chama restaurarCelular().
    if (r === 'indisponivel') setAviso('Ainda não dá para conferir o código neste celular.');
    else if (r === 'errado') setAviso('Código errado. Tente de novo.');
  };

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
