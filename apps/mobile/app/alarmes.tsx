import { router, useLocalSearchParams } from 'expo-router';
import { AlarmClock, Check, Plus } from 'lucide-react-native';
import { useContext } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { MAX_ALARMES, horaTexto, novoId, periodo, textoProximo, textoRepeticao } from '../src/alarmes';
import { Botao } from '../src/componentes/Botao';
import { Voltar } from '../src/componentes/Voltar';
import { useAlarmes } from '../src/listaAlarmes';
import { rascunhoAlarme } from '../src/rascunhoAlarme';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

export default function Alarmes() {
  const { salvo } = useLocalSearchParams<{ salvo?: string }>();
  const [lista] = useAlarmes();
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;
  const agora = new Date();

  const proximo = textoProximo(lista, agora);
  const alarmeSalvo = salvo ? lista.find((a) => a.id === salvo) : undefined;
  const textoSalvo = alarmeSalvo ? textoProximo([alarmeSalvo], agora) : null;
  const cheio = lista.length >= MAX_ALARMES;

  const novo = () => {
    rascunhoAlarme.comecar();
    rascunhoAlarme.mudar({ id: novoId(lista) });
    router.push('/alarme-hora');
  };

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <Voltar />
      <View style={styles.cabecalho}>
        <View style={styles.selo}>
          <AlarmClock size={36} color={cor.inkInverse} strokeWidth={2.3} />
        </View>
        <Text style={[texto.title, { color: cor.ink }]}>Alarmes</Text>
      </View>

      {alarmeSalvo && textoSalvo ? (
        <View style={styles.salvo}>
          <Check size={36} color={cor.inkInverse} strokeWidth={2.6} />
          <Text style={[texto.body, styles.flex, { color: cor.inkInverse, fontFamily: texto.label.fontFamily }]}>
            {`Pronto! O alarme das ${horaTexto(alarmeSalvo.hora, alarmeSalvo.minuto)} vai tocar ${textoSalvo
              .split(' às ')[0]
              .toLowerCase()}.`}
          </Text>
        </View>
      ) : proximo ? (
        <View style={styles.proximo}>
          <Text style={[texto.caption, { color: cor.inkMuted }]}>O próximo alarme toca</Text>
          <Text style={[texto.label, { color: cor.ink }]}>{proximo}</Text>
        </View>
      ) : null}

      {lista.length === 0 ? (
        <Text style={[texto.title, styles.vazio, { color: cor.ink }]}>Nenhum alarme ainda</Text>
      ) : (
        <View style={styles.lista}>
          {lista.map((a) => (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityLabel={`Alarme ${horaTexto(a.hora, a.minuto)} ${periodo(a.hora)}, ${textoRepeticao(a)}, ${
                a.ligado ? 'vai tocar' : 'desligado'
              }`}
              onPress={() => router.push({ pathname: '/alarme', params: { id: a.id } })}
              style={[styles.cartao, { backgroundColor: a.ligado ? cor.surfaceRaised : cor.surfaceMuted }]}
            >
              <View style={styles.flex}>
                <View style={styles.hora}>
                  <Text style={[texto.display, { color: cor.ink }]}>{horaTexto(a.hora, a.minuto)}</Text>
                  <Text style={[texto.label, { color: cor.ink }]}>{periodo(a.hora)}</Text>
                </View>
                <Text style={[texto.caption, styles.dias, { color: cor.inkMuted }]}>{textoRepeticao(a)}</Text>
              </View>
              <Text
                style={[
                  texto.caption,
                  styles.estado,
                  a.ligado ? styles.estadoLigado : styles.estadoDesligado,
                  { fontFamily: texto.label.fontFamily },
                ]}
              >
                {a.ligado ? 'Vai tocar' : 'Desligado'}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.flex} />
      {cheio ? (
        <Text style={[texto.caption, styles.centro, { color: cor.inkMuted }]}>
          Já tem 4 alarmes. Apague um para criar outro.
        </Text>
      ) : null}
      <Botao rotulo="Novo alarme" Icone={Plus} onPress={novo} desabilitado={cheio} />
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
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco[3] },
  selo: {
    width: 56,
    height: 56,
    borderRadius: raio.md,
    backgroundColor: cor.fnAlarmes,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salvo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[3],
    padding: espaco[3],
    borderRadius: raio.lg,
    backgroundColor: cor.fnLigar,
  },
  proximo: {
    padding: espaco[3],
    borderRadius: raio.lg,
    borderWidth: 3,
    borderColor: cor.fnAlarmes,
    backgroundColor: cor.surfaceRaised,
  },
  vazio: { textAlign: 'center', marginTop: espaco[5] },
  lista: { gap: espaco[3] },
  cartao: {
    minHeight: 116,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[3],
    padding: espaco[3],
    borderRadius: raio.lg,
    borderWidth: 2,
    borderColor: cor.border,
  },
  hora: { flexDirection: 'row', alignItems: 'baseline', gap: espaco[2] },
  dias: { fontSize: 20 },
  estado: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: raio.full, fontSize: 20, overflow: 'hidden' },
  estadoLigado: { backgroundColor: cor.fnAlarmes, color: cor.inkInverse },
  estadoDesligado: { borderWidth: 2, borderColor: cor.inkMuted, color: cor.inkMuted },
  centro: { textAlign: 'center' },
});
