import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Trash2 } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { gravarAlarmes } from '../modules/protecao-android';
import { horaTexto } from '../src/alarmes';
import { Botao } from '../src/componentes/Botao';
import { lerAlarmes } from '../src/listaAlarmes';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

export default function AlarmeApagar() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const lista = lerAlarmes();
  const alarme = lista.find((a) => a.id === id);
  const hora = alarme ? horaTexto(alarme.hora, alarme.minuto) : '';

  const apagar = () => {
    try {
      gravarAlarmes(lista.filter((a) => a.id !== id));
    } catch {
      // a lista volta como estava
    }
    router.replace('/alarmes');
  };

  return (
    <View style={styles.tela}>
      <View style={styles.centro}>
        <View style={styles.circulo}>
          <Trash2 size={72} color={cor.ink} strokeWidth={2.2} />
        </View>
        <Text style={[texto.display, styles.texto, { color: cor.ink }]}>{`Apagar o alarme das ${hora}?`}</Text>
        <Text style={[texto.body, styles.texto, { color: cor.inkMuted }]}>Ele some da lista e não toca mais.</Text>
      </View>
      <Botao rotulo="Sim, apagar" variante="escuro" Icone={Trash2} onPress={apagar} />
      <Botao rotulo="Não, voltar" variante="contorno" Icone={ArrowLeft} onPress={() => router.back()} />
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.surface, padding: espaco[4], paddingTop: 64, gap: espaco[3] },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: espaco[5] },
  circulo: {
    width: 148,
    height: 148,
    borderRadius: raio.full,
    backgroundColor: cor.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: { textAlign: 'center' },
});
