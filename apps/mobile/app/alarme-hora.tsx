import { router } from 'expo-router';
import { ArrowRight, Minus, Plus } from 'lucide-react-native';
import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { horaTexto, periodo } from '../src/alarmes';
import { Botao } from '../src/componentes/Botao';
import { Voltar } from '../src/componentes/Voltar';
import { rascunhoAlarme } from '../src/rascunhoAlarme';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;
const DIA = 24 * 60;

export default function AlarmeHora() {
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;
  const inicial = rascunhoAlarme.atual();
  const [minutos, setMinutos] = useState(inicial.hora * 60 + inicial.minuto);
  const hora = Math.floor(minutos / 60);
  const minuto = minutos % 60;

  const somar = (d: number) => () =>
    setMinutos((m) => {
      const novo = (((m + d) % DIA) + DIA) % DIA;
      rascunhoAlarme.mudar({ hora: Math.floor(novo / 60), minuto: novo % 60 });
      return novo;
    });

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <Voltar />
      <Text style={[texto.title, { color: cor.ink }]}>Que horas vai tocar?</Text>
      <View style={styles.relogio} accessibilityLiveRegion="polite">
        <Text style={[texto.clock, { color: cor.ink }]}>{horaTexto(hora, minuto)}</Text>
        <Text style={[texto.label, { color: cor.inkMuted }]}>{periodo(hora)}</Text>
      </View>

      <Text style={[texto.label, { color: cor.ink }]}>Hora</Text>
      <View style={styles.linha}>
        <Botao rotulo="Mais cedo" variante="contorno" Icone={Minus} altura={96} onPress={somar(-60)} estilo={styles.metade} />
        <Botao rotulo="Mais tarde" variante="contorno" Icone={Plus} altura={96} onPress={somar(60)} estilo={styles.metade} />
      </View>
      <Text style={[texto.label, { color: cor.ink }]}>Minutos</Text>
      <View style={styles.linha}>
        <Botao rotulo="Menos 5 minutos" variante="contorno" Icone={Minus} altura={96} onPress={somar(-5)} estilo={styles.metade} />
        <Botao rotulo="Mais 5 minutos" variante="contorno" Icone={Plus} altura={96} onPress={somar(5)} estilo={styles.metade} />
      </View>

      <View style={styles.flex} />
      <Botao rotulo="Continuar" Icone={ArrowRight} onPress={() => router.push('/alarme-quando')} />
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
  relogio: {
    height: 140,
    borderRadius: raio.lg,
    borderWidth: 3,
    borderColor: cor.fnAlarmes,
    backgroundColor: cor.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  linha: { flexDirection: 'row', gap: espaco[3] },
  metade: { flex: 1, paddingHorizontal: espaco[2] },
});
