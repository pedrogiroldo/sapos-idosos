import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { numeroDoAparelho } from '../modules/protecao-android';
import { configurarAssistente } from '../src/configurarAssistente';
import { executarPasso, proximoPasso, usePermissoes, type Passo } from '../src/estadoPermissoes';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

const FALHA_ASSISTENTE = 'Não deu para ligar a assistente agora. As outras proteções continuam.';

const PASSOS: Record<Exclude<Passo, 'assistente'>, { frase: string; botao: string }> = {
  telaInicial: {
    frase: 'Este app vai ser a tela do seu celular. Toque no botão e escolha "App família".',
    botao: 'Usar como tela inicial',
  },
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

// Lê o número do próprio aparelho para a família só confirmar; sem ele o campo começa vazio.
function lerNumeroDoAparelho(): string {
  try {
    return numeroDoAparelho() ?? '';
  } catch {
    return '';
  }
}

function PassoAssistente({ aoTerminar }: { aoTerminar: (falhou: boolean) => Promise<void> }) {
  const tema = useTema();
  const [telefone, setTelefone] = useState(lerNumeroDoAparelho);
  const [tratamento, setTratamento] = useState('');
  const [falhou, setFalhou] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const ligar = async () => {
    if (ocupado) return;
    setOcupado(true);
    setFalhou(false);
    try {
      await executarPasso('assistente');
      const resultado = await configurarAssistente({ telefone, tratamento });
      setFalhou(resultado === 'falhou');
      await aoTerminar(resultado === 'falhou');
    } catch {
      setFalhou(true);
    } finally {
      setOcupado(false);
    }
  };

  const campo = [styles.campo, { backgroundColor: tema.surfaceCard, borderColor: tema.lineStrong, color: tema.ink }];
  return (
    <ScrollView
      style={{ backgroundColor: tema.surfacePage }}
      contentContainerStyle={styles.tela}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.texto}>
        <Text style={[type.pAlert, { color: tema.ink }]}>Deixar a assistente atender desconhecidos</Text>
        <Text style={[type.pBody, { color: tema.ink }]}>
          Quando um número que você não conhece ligar, a assistente atende e avisa você.
        </Text>
        <Text style={[type.pBody, { color: tema.ink }]}>Seu número de celular</Text>
        <TextInput
          accessibilityLabel="Seu número de celular"
          keyboardType="phone-pad"
          value={telefone}
          onChangeText={setTelefone}
          style={[type.pBody, ...campo]}
        />
        <Text style={[type.pBody, { color: tema.ink }]}>Como chamar a pessoa</Text>
        <TextInput
          accessibilityLabel="Como chamar a pessoa"
          placeholder="dona Maria"
          placeholderTextColor={tema.inkMuted}
          value={tratamento}
          onChangeText={setTratamento}
          style={[type.pBody, ...campo]}
        />
        {falhou ? <Text style={[type.pBody, { color: tema.dangerInk }]}>{FALHA_ASSISTENTE}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={ligar}
        style={[styles.botao, { backgroundColor: tema.brand }]}
      >
        <Text style={[type.pAction, { color: tema.onBrand }]}>Ligar a assistente</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/inicio')}
        style={[styles.botao, styles.depois, { backgroundColor: tema.fill }]}
      >
        <Text style={[type.pAction, { color: tema.ink }]}>Fazer isso depois</Text>
      </Pressable>
    </ScrollView>
  );
}

export default function PrimeiraExecucao() {
  const tema = useTema();
  const { estado, reler } = usePermissoes();
  const { passo: passoPedido } = useLocalSearchParams<{ passo?: string }>();
  // Depois do primeiro toque o passo fica na tela até dar certo, mesmo se o papel já foi concedido.
  const [naAssistente, setNaAssistente] = useState(false);

  // Vindo do painel de demo, o passo da assistente aparece direto, com ou sem o papel de discador.
  const soAssistente = passoPedido === 'assistente';
  if (!estado && !soAssistente) return <View style={[styles.tela, { backgroundColor: tema.surfacePage }]} />;
  const passo = estado ? proximoPasso(estado) : null;

  if (soAssistente) {
    return (
      <PassoAssistente
        aoTerminar={async (falhou) => {
          if (!falhou) router.replace('/inicio');
        }}
      />
    );
  }
  if (passo === 'assistente' || naAssistente) {
    return (
      <PassoAssistente
        aoTerminar={async (falhou) => {
          setNaAssistente(falhou);
          await reler();
        }}
      />
    );
  }
  if (!passo) return <Redirect href="/inicio" />;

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
  campo: {
    minHeight: size.targetProtected,
    borderWidth: 2,
    borderRadius: radius.md,
    paddingHorizontal: space[4],
  },
  depois: { marginTop: space[3] },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
