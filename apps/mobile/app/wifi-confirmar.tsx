import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUp, Check } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { marcarExplicouSalvarRede } from '../modules/protecao-android';
import { Botao } from '../src/componentes/Botao';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

export default function WifiConfirmar() {
  const { nome = '', senha = '' } = useLocalSearchParams<{ nome?: string; senha?: string }>();

  const entendi = () => {
    try {
      marcarExplicouSalvarRede();
    } catch {
      // mostra de novo na próxima vez
    }
    router.replace({ pathname: '/wifi-resultado', params: { nome, senha } });
  };

  return (
    <View style={styles.tela}>
      <Text style={[texto.display, { color: cor.ink }]}>Falta só um toque</Text>
      <Text style={[texto.body, { color: cor.inkMuted }]}>
        {'O celular vai perguntar se pode guardar a internet '}
        <Text style={{ color: cor.ink, fontFamily: texto.label.fontFamily }}>{nome}</Text>
        {'. Toque em '}
        <Text style={{ color: cor.ink, fontFamily: texto.label.fontFamily }}>Salvar</Text>.
      </Text>

      <View style={styles.centro}>
        <View style={styles.exemplo} accessibilityLabel="Exemplo da pergunta que o celular vai mostrar">
          <Text style={[texto.caption, { color: cor.inkMuted }]}>Exemplo do que vai aparecer</Text>
          <Text style={[texto.body, { color: cor.ink, fontFamily: texto.label.fontFamily }]}>Salvar esta rede?</Text>
          <Text style={[texto.caption, { color: cor.inkMuted }]}>{nome}</Text>
          <View style={styles.botoesExemplo}>
            <Text style={[texto.caption, styles.cancelar, { color: cor.inkMuted }]}>Cancelar</Text>
            <View style={styles.coluna}>
              <Text style={[texto.caption, styles.salvar, { color: cor.ink, fontFamily: texto.label.fontFamily }]}>
                Salvar
              </Text>
              <ArrowUp size={34} color={cor.fnLigar} strokeWidth={2.6} />
              <Text style={[texto.caption, { color: cor.fnLigar, fontFamily: texto.label.fontFamily }]}>Toque aqui</Text>
            </View>
          </View>
        </View>
      </View>

      <Botao rotulo="Entendi" Icone={Check} onPress={entendi} />
      <Text style={[texto.caption, styles.texto, { color: cor.inkMuted }]}>Esta explicação só aparece na primeira vez.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.surface, padding: espaco[4], paddingTop: 48, gap: espaco[4] },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  exemplo: {
    width: 300,
    padding: espaco[4],
    gap: espaco[3],
    borderRadius: raio.lg,
    borderWidth: 2,
    borderColor: cor.border,
    backgroundColor: cor.surfaceRaised,
    elevation: 4,
  },
  botoesExemplo: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'flex-start', gap: espaco[3] },
  cancelar: { fontSize: 20, paddingVertical: 12, paddingHorizontal: 6 },
  coluna: { alignItems: 'center', gap: 4 },
  salvar: {
    fontSize: 20,
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderWidth: 4,
    borderColor: cor.fnLigar,
    borderRadius: raio.full,
    backgroundColor: '#E3F1E8',
    overflow: 'hidden',
  },
  texto: { textAlign: 'center' },
});
