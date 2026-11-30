import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { abrirAcessibilidade, abrirInfoDoApp } from '../modules/protecao-android';
import { useBloqueio } from '../src/bloqueio';

import { executarPasso, proximaPendente, usePermissoes, type Passo } from '../src/estadoPermissoes';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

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
  'Se o celular não deixou: toque em Abrir informações, depois nos três pontinhos e em Permitir configurações restritas.';

export default function PrimeiraExecucao() {
  const tema = useTema();
  const { estado, reler } = usePermissoes();
  const { estado: bloqueio } = useBloqueio();
  const [tentouPrender, setTentouPrender] = useState(false);

  if (!estado) return <View style={[styles.tela, { backgroundColor: tema.surfacePage }]} />;
  const passo = proximaPendente(estado);
  if (!passo) {
    // Fora de ORDEM: o passo do bloqueio não mexe na faixa "Protegida".
    if (!bloqueio || bloqueio.vigiaLigado || pulouPrender) return <Redirect href="/inicio" />;
    return (
      <View style={[styles.tela, { backgroundColor: tema.surfacePage }]}>
        <View style={styles.texto}>
          <Text style={[type.pAlert, { color: tema.ink }]}>Prender o celular no app</Text>
          <Text style={[type.pBody, { color: tema.ink }]}>
            Assim o celular fica só nas telas do Sapo e ninguém se perde.
          </Text>
          {tentouPrender ? <Text style={[type.pBody, { color: tema.ink }]}>{AJUDA_RESTRITA}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setTentouPrender(true);
            abrirAcessibilidade();
          }}
          style={[styles.botao, { backgroundColor: tema.brand }]}
        >
          <Text style={[type.pAction, { color: tema.onBrand }]}>Prender o celular</Text>
        </Pressable>
        {tentouPrender ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => abrirInfoDoApp()}
            style={[styles.botao, styles.depois, { backgroundColor: tema.fill }]}
          >
            <Text style={[type.pAction, { color: tema.ink }]}>Abrir informações</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            pulouPrender = true;
            router.replace('/inicio');
          }}
          style={[styles.botao, styles.depois, { backgroundColor: tema.fill }]}
        >
          <Text style={[type.pAction, { color: tema.ink }]}>Fazer isso depois</Text>
        </Pressable>
      </View>
    );
  }

  const { frase, botao } = PASSOS[passo];
  const avancar = async () => {
    await executarPasso(passo);
    await reler();
  };

  return (
    <View style={[styles.tela, { backgroundColor: tema.surfacePage }]}>
      <View style={styles.texto}>
        <Text style={[type.pAlert, { color: tema.ink }]}>Vamos proteger seu celular</Text>
        <Text style={[type.pBody, { color: tema.ink }]}>{frase}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={avancar}
        style={[styles.botao, { backgroundColor: tema.brand }]}
      >
        <Text style={[type.pAction, { color: tema.onBrand }]}>{botao}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/inicio')}
        style={[styles.botao, styles.depois, { backgroundColor: tema.fill }]}
      >
        <Text style={[type.pAction, { color: tema.ink }]}>Fazer isso depois</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, padding: space[5], paddingTop: space[12], paddingBottom: space[8] },
  texto: { gap: space[4], marginBottom: 'auto' },
  depois: { marginTop: space[3] },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
