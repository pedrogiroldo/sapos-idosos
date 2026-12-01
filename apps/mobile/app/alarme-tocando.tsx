import { router, useLocalSearchParams } from 'expo-router';
import { AlarmClock, Check, RotateCcw } from 'lucide-react-native';
import { useEffect } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';

import { adiarAlarme, mostrarSobreBloqueio, pararAlarme } from '../modules/protecao-android';
import { horaTexto, periodo } from '../src/alarmes';
import { Botao } from '../src/componentes/Botao';
import { lerAlarmes } from '../src/listaAlarmes';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function AlarmeTocando() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const alarme = lerAlarmes().find((a) => a.id === id);
  const agora = new Date();
  const hora = alarme?.hora ?? agora.getHours();
  const minuto = alarme?.minuto ?? agora.getMinutes();
  const data = maiuscula(agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));

  // "Voltar" não fecha a tela sem desligar: o som continuaria tocando sem explicação.
  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => s.remove();
  }, []);

  // Aparece por cima da tela de bloqueio do Android (e acende a tela) só enquanto o alarme está aberto.
  useEffect(() => {
    const sobre = (v: boolean) => {
      try {
        Promise.resolve(mostrarSobreBloqueio(v)).catch(() => undefined);
      } catch {
        // sem o módulo nativo
      }
    };
    sobre(true);
    return () => sobre(false);
  }, []);

  const acao = (f: () => void) => () => {
    try {
      f();
    } catch {
      // o serviço já parou
    }
    router.replace('/inicio');
  };

  return (
    <View style={styles.tela}>
      <View style={styles.centro}>
        <View style={styles.circulo}>
          <AlarmClock size={72} color={cor.inkInverse} strokeWidth={2.2} />
        </View>
        <Text style={[texto.action, { color: cor.ink }]}>Hora do alarme</Text>
        <Text style={[texto.clock, styles.grande, { color: cor.ink }]}>{horaTexto(hora, minuto)}</Text>
        <Text style={[texto.action, { color: cor.ink }]}>{periodo(hora)}</Text>
        <Text style={[texto.body, { color: cor.inkMuted }]}>{data}</Text>
      </View>
      <Botao rotulo="Desligar" Icone={Check} altura={112} onPress={acao(pararAlarme)} />
      <Botao rotulo="Tocar de novo em 10 minutos" variante="contorno" Icone={RotateCcw} onPress={acao(adiarAlarme)} />
      <Text style={[texto.caption, styles.dica, { color: cor.inkMuted }]}>Toque uma vez. Não precisa arrastar.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.surface, padding: espaco[4], paddingTop: 56, gap: espaco[3] },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: espaco[3] },
  circulo: {
    width: 128,
    height: 128,
    borderRadius: raio.full,
    backgroundColor: cor.fnAlarmes,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  grande: { fontSize: 112, lineHeight: 112 },
  dica: { textAlign: 'center', fontSize: 20 },
});
