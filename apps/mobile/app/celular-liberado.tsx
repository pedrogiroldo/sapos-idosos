import { House, Lock, LockOpen } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { abrirAcessibilidade, abrirEscolhaTelaInicial } from '../modules/protecao-android';
import { reiniciarRestaurado } from '../src/bloqueio';
import { Botao } from '../src/componentes/Botao';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

export default function CelularLiberado() {
  return (
    <View style={styles.tela}>
      <View style={styles.centro}>
        <View style={styles.circulo}>
          <LockOpen size={76} color={cor.inkInverse} strokeWidth={2.2} />
        </View>
        <Text style={[texto.display, styles.texto, { color: cor.ink }]}>Celular liberado</Text>
        <Text style={[texto.body, styles.texto, { color: cor.inkMuted }]}>
          O bloqueio de telas foi desligado. O celular funciona como antes.
        </Text>
      </View>
      <Botao rotulo="Escolher a tela inicial" Icone={House} onPress={() => abrirEscolhaTelaInicial()} />
      <Botao
        rotulo="Bloquear de novo"
        variante="contorno"
        Icone={Lock}
        onPress={() => {
          reiniciarRestaurado();
          abrirAcessibilidade();
        }}
      />
      <Text style={[texto.caption, styles.texto, { color: cor.inkMuted }]}>
        "Escolher a tela inicial" abre a lista do Android para voltar à tela do fabricante.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.surface, padding: espaco[4], paddingTop: 48, gap: espaco[3] },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: espaco[5] },
  circulo: {
    width: 148,
    height: 148,
    borderRadius: raio.full,
    backgroundColor: cor.fnLigar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: { textAlign: 'center' },
});
