import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useContext, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { gravarAlarmes, type Alarme, type Repeticao } from '../modules/protecao-android';
import { NOMES_DIAS, horaTexto, periodo } from '../src/alarmes';
import { Botao } from '../src/componentes/Botao';
import { Voltar } from '../src/componentes/Voltar';
import { lerAlarmes } from '../src/listaAlarmes';
import { rascunhoAlarme } from '../src/rascunhoAlarme';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

const OPCOES: { id: Repeticao; texto: string }[] = [
  { id: 'todoDia', texto: 'Todo dia' },
  { id: 'semana', texto: 'Segunda a sexta' },
  { id: 'umaVez', texto: 'Só uma vez' },
  { id: 'dias', texto: 'Escolher os dias' },
];
const CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function salvarNaLista(lista: Alarme[], alarme: Alarme): Alarme[] {
  return lista.some((a) => a.id === alarme.id)
    ? lista.map((a) => (a.id === alarme.id ? alarme : a))
    : [...lista, alarme];
}

export default function AlarmeQuando() {
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;
  const inicial = rascunhoAlarme.atual();
  const [repetir, setRepetir] = useState<Repeticao>(inicial.repetir);
  const [dias, setDias] = useState<number[]>(inicial.dias);
  const [recusado, setRecusado] = useState(false);

  const semDia = repetir === 'dias' && dias.length === 0;
  const trocarDia = (d: number) =>
    setDias((atual) => (atual.includes(d) ? atual.filter((x) => x !== d) : [...atual, d].sort((a, b) => a - b)));

  const salvar = () => {
    const alarme: Alarme = { ...rascunhoAlarme.atual(), repetir, dias: repetir === 'dias' ? dias : [], ligado: true };
    let ok = false;
    try {
      ok = gravarAlarmes(salvarNaLista(lerAlarmes(), alarme));
    } catch {
      ok = false;
    }
    if (!ok) {
      setRecusado(true);
      return;
    }
    rascunhoAlarme.comecar();
    router.replace({ pathname: '/alarmes', params: { salvo: alarme.id } });
  };

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <Voltar />
      <View>
        <Text style={[texto.title, { color: cor.ink }]}>Quando vai tocar?</Text>
        <Text style={[texto.caption, { color: cor.inkMuted }]}>
          {`Alarme das ${horaTexto(inicial.hora, inicial.minuto)} ${periodo(inicial.hora)}`}
        </Text>
      </View>

      <View accessibilityRole="radiogroup" style={styles.opcoes}>
        {OPCOES.map((o) => {
          const marcada = repetir === o.id;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="button"
              accessibilityLabel={o.texto}
              accessibilityState={{ selected: marcada }}
              onPress={() => setRepetir(o.id)}
              style={[styles.opcao, marcada ? styles.opcaoMarcada : null]}
            >
              <View style={[styles.bolinha, marcada ? styles.bolinhaMarcada : null]}>
                {marcada ? <Check size={24} color={cor.inkInverse} strokeWidth={3.2} /> : null}
              </View>
              <Text style={[texto.label, { color: cor.ink }]}>{o.texto}</Text>
            </Pressable>
          );
        })}
      </View>

      {repetir === 'dias' ? (
        <View style={styles.dias}>
          {NOMES_DIAS.map((nome, d) => {
            const on = dias.includes(d);
            return (
              <Pressable
                key={nome}
                accessibilityRole="button"
                accessibilityLabel={nome}
                accessibilityState={{ selected: on }}
                onPress={() => trocarDia(d)}
                style={[styles.dia, on ? styles.diaMarcado : null]}
              >
                <Text style={[texto.body, { color: on ? cor.inkInverse : cor.ink, fontFamily: texto.label.fontFamily }]}>
                  {CURTOS[d]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.flex} />
      {recusado ? (
        <Text style={[texto.body, styles.centro, { color: cor.ink }]}>Este celular não deixou criar o alarme</Text>
      ) : null}
      <Botao rotulo="Salvar alarme" Icone={Check} onPress={salvar} desabilitado={semDia} />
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
  opcoes: { gap: espaco[3] },
  opcao: {
    height: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[3],
    paddingHorizontal: espaco[3],
    borderRadius: raio.lg,
    borderWidth: 2,
    borderColor: cor.border,
    backgroundColor: cor.surfaceRaised,
  },
  opcaoMarcada: { borderWidth: 4, borderColor: cor.fnAlarmes },
  bolinha: {
    width: 40,
    height: 40,
    borderRadius: raio.full,
    borderWidth: 3,
    borderColor: cor.inkMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bolinhaMarcada: { borderWidth: 0, backgroundColor: cor.fnAlarmes },
  dias: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco[2] },
  dia: {
    width: '23%',
    height: 72,
    borderRadius: raio.md,
    borderWidth: 2,
    borderColor: cor.border,
    backgroundColor: cor.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaMarcado: { backgroundColor: cor.fnAlarmes, borderColor: cor.fnAlarmes },
  centro: { textAlign: 'center' },
});
