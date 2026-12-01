import { router, useLocalSearchParams } from 'expo-router';
import { Bell, BellOff, Clock, Trash2 } from 'lucide-react-native';
import { useContext, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { gravarAlarmes } from '../modules/protecao-android';
import { horaTexto, periodo, proximoDisparo, textoProximo, textoRepeticao } from '../src/alarmes';
import { Botao } from '../src/componentes/Botao';
import { Voltar } from '../src/componentes/Voltar';
import { useAlarmes } from '../src/listaAlarmes';
import { rascunhoAlarme } from '../src/rascunhoAlarme';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

export default function UmAlarme() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [lista, reler] = useAlarmes();
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;
  const alarme = lista.find((a) => a.id === id);

  useEffect(() => {
    if (!alarme) router.back();
  }, [alarme]);
  if (!alarme) return <View style={styles.tela} />;

  const alternar = () => {
    try {
      if (gravarAlarmes(lista.map((a) => (a.id === alarme.id ? { ...a, ligado: !a.ligado } : a)))) reler();
    } catch {
      // fica como estava
    }
  };
  const agora = new Date();
  const quando = proximoDisparo(alarme, agora) ? textoProximo([alarme], agora) : null;

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <Voltar />
      <View style={[styles.cartao, { backgroundColor: alarme.ligado ? cor.surfaceRaised : cor.surfaceMuted }]}>
        <View style={styles.hora}>
          <Text style={[texto.clock, { color: cor.ink }]}>{horaTexto(alarme.hora, alarme.minuto)}</Text>
          <Text style={[texto.label, { color: cor.ink }]}>{periodo(alarme.hora)}</Text>
        </View>
        <Text style={[texto.body, { color: cor.inkMuted }]}>{textoRepeticao(alarme)}</Text>
        <Text
          style={[
            texto.caption,
            styles.selo,
            alarme.ligado ? styles.seloLigado : styles.seloDesligado,
            { fontFamily: texto.label.fontFamily },
          ]}
        >
          {alarme.ligado && quando ? `Ligado: toca ${quando.charAt(0).toLowerCase()}${quando.slice(1)}` : 'Desligado: não vai tocar'}
        </Text>
      </View>

      <View style={styles.flex} />
      {alarme.ligado ? (
        <Botao rotulo="Desligar este alarme" variante="contorno" Icone={BellOff} onPress={alternar} />
      ) : (
        <Botao rotulo="Ligar este alarme" Icone={Bell} onPress={alternar} />
      )}
      <Botao
        rotulo="Mudar a hora ou os dias"
        variante="contorno"
        Icone={Clock}
        onPress={() => {
          rascunhoAlarme.comecar(alarme);
          router.push('/alarme-hora');
        }}
      />
      <Botao
        rotulo="Apagar este alarme"
        variante="contorno"
        Icone={Trash2}
        onPress={() => router.push({ pathname: '/alarme-apagar', params: { id: alarme.id } })}
      />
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
  cartao: {
    gap: 10,
    paddingVertical: espaco[5],
    paddingHorizontal: espaco[4],
    borderRadius: raio.lg,
    borderWidth: 2,
    borderColor: cor.border,
  },
  hora: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  selo: { alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 14, borderRadius: raio.full, fontSize: 20, overflow: 'hidden' },
  seloLigado: { backgroundColor: cor.fnAlarmes, color: cor.inkInverse },
  seloDesligado: { borderWidth: 2, borderColor: cor.inkMuted, color: cor.inkMuted },
});
