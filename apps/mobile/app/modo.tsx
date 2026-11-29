import { router } from 'expo-router';
import { ChevronRight, ShieldCheck, Smartphone, Users } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { escolherModo } from '../src/modo';
import { alvo, canto, cores, espaco, texto } from '../src/temaFamilia';

export default function EscolhaModo() {
  const idoso = async () => {
    await escolherModo('idoso');
    router.replace({ pathname: '/parear', params: { primeira: '1' } });
  };
  const responsavel = async () => {
    await escolherModo('responsavel');
    router.replace('/familia/parear');
  };

  return (
    <View style={styles.tela}>
      <View style={styles.topo}>
        <View style={styles.selo}>
          <ShieldCheck size={32} color={cores.inkInverse} strokeWidth={2.2} />
        </View>
        <Text style={[texto.titulo, styles.ink]}>Quem vai usar este celular?</Text>
        <Text style={[texto.corpo, styles.muted]}>
          O mesmo app serve para os dois lados. Escolha uma vez; dá para trocar depois.
        </Text>
      </View>

      <Opcao
        titulo="Este celular é de quem vou proteger"
        detalhe="Ele vira a tela inicial simples, com aviso de golpe."
        cor={cores.fnLigar}
        Icone={Smartphone}
        aoTocar={idoso}
      />
      <Opcao
        titulo="Vou acompanhar alguém"
        detalhe="Você vê se a pessoa está protegida e ajusta o celular dela daqui."
        cor={cores.fnMensagens}
        Icone={Users}
        aoTocar={responsavel}
      />

      <Text style={[texto.legenda, styles.muted, styles.rodape]}>
        Você vê quando houve uma tentativa de golpe e de que tipo. As conversas da pessoa nunca aparecem aqui.
      </Text>
    </View>
  );
}

function Opcao(props: {
  titulo: string;
  detalhe: string;
  cor: string;
  Icone: typeof Smartphone;
  aoTocar: () => void;
}) {
  const { Icone } = props;
  return (
    <Pressable accessibilityRole="button" onPress={props.aoTocar} style={styles.cartao}>
      <View style={[styles.icone, { backgroundColor: props.cor }]}>
        <Icone size={28} color={cores.inkInverse} strokeWidth={2.2} />
      </View>
      <View style={styles.textos}>
        <Text style={[texto.destaque, styles.ink]}>{props.titulo}</Text>
        <Text style={[texto.legenda, styles.muted]}>{props.detalhe}</Text>
      </View>
      <ChevronRight size={22} color={cores.inkMuted} strokeWidth={2.4} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cores.surface,
    paddingHorizontal: espaco[4],
    paddingTop: 56,
    paddingBottom: 32,
    gap: espaco[3],
  },
  topo: { gap: espaco[2], marginBottom: espaco[3] },
  selo: {
    width: 56,
    height: 56,
    borderRadius: canto.md,
    backgroundColor: cores.fnLigar,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: espaco[3],
  },
  cartao: {
    minHeight: alvo.principal,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: espaco[4],
    backgroundColor: cores.surfaceRaised,
    borderColor: cores.border,
    borderWidth: 2,
    borderRadius: canto.lg,
  },
  icone: { width: 56, height: 56, borderRadius: canto.total, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, gap: espaco[1] },
  rodape: { marginTop: 'auto' },
  ink: { color: cores.ink },
  muted: { color: cores.inkMuted },
});
