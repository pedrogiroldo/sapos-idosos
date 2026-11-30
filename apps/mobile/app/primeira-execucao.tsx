import { Redirect, router } from 'expo-router';
import { useContext, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { abrirAcessibilidade, abrirInfoDoApp } from '../modules/protecao-android';
import { useBloqueio } from '../src/bloqueio';
import { Botao } from '../src/componentes/Botao';
import { executarPasso, ORDEM, proximaPendente, usePermissoes, type Passo } from '../src/estadoPermissoes';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

const PASSOS: Record<Passo, { frase: string; botao: string }> = {
  telaInicial: {
    frase: 'Este app vai ser a tela do seu celular. Toque no botão e escolha "App família".',
    botao: 'Usar como tela inicial',
  },
  telefone: { frase: 'Usar este app para as ligações', botao: 'Ativar' },
  triagem: {
    frase: 'Para avisar quando uma ligação for golpe, precisamos da sua permissão.',
    botao: 'Ativar aviso de golpe',
  },
  avisar: {
    frase: 'Para mostrar o aviso na tela quando o telefone tocar, permita os avisos.',
    botao: 'Permitir avisos',
  },
  encerrar: {
    frase: 'Assim você pode desligar o golpista com um toque.',
    botao: 'Permitir desligar golpista',
  },
};

// "Fazer isso depois" no passo do bloqueio vale até o app fechar.
let pulouPrender = false;
export function reiniciarPassoBloqueio() {
  pulouPrender = false;
}

const AJUDA_RESTRITA =
  'O celular não deixou? Toque em Abrir informações, depois nos três pontinhos e em Permitir configurações restritas.';

/** Layout das telas 4a e 4b do canvas: contador em cima, texto, e os botões no pé da tela. */
function Tela({ topo, titulo, frase, ajuda, children }: {
  topo: ReactNode;
  titulo: string;
  frase: string;
  ajuda?: string | null;
  children: ReactNode;
}) {
  const recuo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + espaco[5];
  return (
    <View testID="tela-protecao" style={[styles.tela, { paddingTop: recuo }]}>
      {topo}
      <View style={styles.texto}>
        <Text style={[texto.title, styles.titulo]}>{titulo}</Text>
        <Text style={[texto.body, { color: cor.ink }]}>{frase}</Text>
        {ajuda ? <Text style={[texto.body, styles.ajuda]}>{ajuda}</Text> : null}
      </View>
      <View style={styles.botoes}>{children}</View>
    </View>
  );
}

function Contador({ passo }: { passo: Passo }) {
  const i = ORDEM.indexOf(passo);
  return (
    <View style={styles.contador}>
      <Text style={[texto.label, styles.contadorTexto]}>{`Passo ${i + 1} de ${ORDEM.length}`}</Text>
      <View style={styles.tracos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {ORDEM.map((p, j) => (
          <View key={p} style={[styles.traco, { backgroundColor: j <= i ? cor.ink : cor.border }]} />
        ))}
      </View>
    </View>
  );
}

export default function PrimeiraExecucao() {
  const { estado, reler } = usePermissoes();
  const { estado: bloqueio } = useBloqueio();
  const [tentouPrender, setTentouPrender] = useState(false);

  if (!estado) return <View testID="tela-protecao" style={styles.tela} />;
  const passo = proximaPendente(estado);
  if (!passo) {
    // Fora de ORDEM: o passo do bloqueio não conta no "Passo N de 5".
    if (!bloqueio || bloqueio.vigiaLigado || pulouPrender) return <Redirect href="/inicio" />;
    return (
      <Tela
        topo={<Text style={[texto.label, styles.contadorTexto]}>Último passo</Text>}
        titulo="Prender o celular no app"
        frase="Assim o celular fica só nas telas do Sapo e ninguém se perde. Toque no botão. Na tela que abrir, toque em Aplicativos instalados, depois em App família, e ligue."
        ajuda={tentouPrender ? AJUDA_RESTRITA : null}
      >
        <Botao
          variante="escuro"
          altura={112}
          rotulo="Prender o celular"
          onPress={() => {
            setTentouPrender(true);
            abrirAcessibilidade();
          }}
        />
        {tentouPrender ? (
          <Botao variante="contorno" altura={96} rotulo="Abrir informações" onPress={() => abrirInfoDoApp()} />
        ) : null}
        <Botao
          variante="contorno"
          altura={96}
          rotulo="Fazer isso depois"
          onPress={() => {
            pulouPrender = true;
            router.replace('/inicio');
          }}
        />
      </Tela>
    );
  }

  const { frase, botao } = PASSOS[passo];
  const avancar = async () => {
    await executarPasso(passo);
    await reler();
  };

  return (
    <Tela topo={<Contador passo={passo} />} titulo="Vamos proteger seu celular" frase={frase}>
      <Botao variante="escuro" altura={112} rotulo={botao} onPress={avancar} />
      <Botao variante="contorno" altura={96} rotulo="Fazer isso depois" onPress={() => router.replace('/inicio')} />
    </Tela>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco[5],
    paddingBottom: espaco[5],
    gap: espaco[4],
  },
  contador: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco[3] },
  contadorTexto: { color: cor.ink, fontSize: 22 },
  tracos: { flexDirection: 'row', gap: espaco[2] },
  traco: { width: 28, height: 10, borderRadius: raio.full },
  texto: { gap: espaco[3] },
  titulo: { color: cor.ink, fontSize: 40, lineHeight: 44 },
  ajuda: { color: cor.ink, fontFamily: texto.label.fontFamily, fontSize: 22 },
  botoes: { marginTop: 'auto', gap: espaco[3] },
});
