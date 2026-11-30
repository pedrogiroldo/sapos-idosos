import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  adicionarNumeroTeste,
  definirRegra,
  gravarContatos,
  regra as lerRegra,
  restaurarCelular,
  totalNumeros,
  versaoBase,
  type Regra,
} from '../modules/protecao-android';
import { marcarRestaurado, useBloqueio } from '../src/bloqueio';
import { CONTATOS_DEMO } from '../src/contatos';
import { usePermissoes } from '../src/estadoPermissoes';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

const simNao = (v: boolean) => (v ? 'sim' : 'não');

export default function Demo() {
  const tema = useTema();
  const { estado } = usePermissoes();
  const { estado: bloqueio } = useBloqueio();
  const [regra, setRegra] = useState<Regra>(() => lerRegra());
  const [total, setTotal] = useState(() => totalNumeros());
  const [numero, setNumero] = useState('');
  const [invalido, setInvalido] = useState(false);
  const [totalContatos, setTotalContatos] = useState<number | null>(null);

  const outraRegra: Regra = regra === 'avisar' ? 'bloquear' : 'avisar';
  const trocarRegra = () => {
    definirRegra(outraRegra);
    setRegra(outraRegra);
  };
  const adicionar = () => {
    if (!numero.trim()) return;
    adicionarNumeroTeste(numero.trim(), 'falso_banco');
    const novoTotal = totalNumeros();
    // O módulo ignora o que não parece número brasileiro; o total não muda.
    const entrou = novoTotal > total;
    setInvalido(!entrou);
    setTotal(novoTotal);
    if (entrou) setNumero('');
  };

  const gravar = (lista: typeof CONTATOS_DEMO) => {
    if (gravarContatos(lista)) setTotalContatos(lista.length);
  };

  const linhas = [
    `Versão da base: ${versaoBase()}`,
    `Números na base: ${total}`,
    ...(totalContatos === null ? [] : [`Contatos: ${totalContatos}`]),
    ...(bloqueio ? [`Bloqueio: ${simNao(bloqueio.ativo && bloqueio.vigiaLigado)}`] : []),
    ...(estado
      ? [
          `Tela inicial: ${simNao(estado.telaInicial)}`,
          `Triagem de chamadas: ${simNao(estado.triagem)}`,
          `Avisos: ${simNao(estado.avisar)}`,
          `Desligar chamada: ${simNao(estado.encerrar)}`,
        ]
      : []),
  ];

  return (
    <ScrollView
      style={{ backgroundColor: tema.surfacePage }}
      contentContainerStyle={styles.conteudo}
      bounces={false}
      overScrollMode="never"
    >
      <Text style={[type.fTitle, { color: tema.ink }]}>Painel de demonstração</Text>
      {linhas.map((l) => (
        <Text key={l} style={[type.fBody, { color: tema.ink }]}>
          {l}
        </Text>
      ))}

      <Text style={[type.fBody, { color: tema.ink }]}>{`Regra: ${regra}`}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={trocarRegra}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>{`Trocar para ${outraRegra}`}</Text>
      </Pressable>

      <View style={styles.campo}>
        <TextInput
          value={numero}
          onChangeText={setNumero}
          placeholder="Número de teste"
          placeholderTextColor={tema.inkMuted}
          keyboardType="phone-pad"
          style={[type.fBody, styles.input, { color: tema.ink, backgroundColor: tema.surfaceCard }]}
        />
        <Pressable
          accessibilityRole="button"
          onPress={adicionar}
          style={[styles.botao, { backgroundColor: tema.brand }]}
        >
          <Text style={[type.pAction, { color: tema.onBrand }]}>Adicionar</Text>
        </Pressable>
        {invalido ? (
          <Text style={[type.fBody, { color: tema.dangerInk }]}>Número inválido. Use DDD + número.</Text>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => gravar(CONTATOS_DEMO)}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Colocar contatos de exemplo</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => gravar([])}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Tirar os contatos</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          // O que o código do responsável vai fazer quando existir: tira o bloqueio e o launcher.
          marcarRestaurado();
          restaurarCelular();
        }}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Voltar ao celular normal</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/codigo-responsavel')}
        style={[styles.botao, { backgroundColor: tema.brandSoft }]}
      >
        <Text style={[type.pAction, { color: tema.brandInk }]}>Digitar o código do responsável</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/inicio')}
        style={[styles.botao, { backgroundColor: tema.fill }]}
      >
        <Text style={[type.pAction, { color: tema.ink }]}>Voltar ao início</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  conteudo: { padding: space[5], paddingTop: space[12], paddingBottom: space[8], gap: space[3] },
  campo: { gap: space[3] },
  input: { minHeight: size.targetMin, borderRadius: radius.md, paddingHorizontal: space[4] },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
