import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { confirmarTotp, gerarSegredoTotp, numeroDoAparelho } from '../modules/protecao-android';
import { configurarAssistente, type ResultadoAssistente } from '../src/configurarAssistente';
import { executarPasso, proximoPasso, usePermissoes, type Passo } from '../src/estadoPermissoes';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

const FALHA_ASSISTENTE = 'Não deu para ligar a assistente agora. As outras proteções continuam.';
const CHIP_NAO_PERMITE = 'Neste chip a assistente não funciona. As outras proteções continuam.';
// O teste da instalação leva até 40 s: sem este aviso parece que o app travou.
const TESTANDO = 'Testando… o celular vai receber duas ligações. Não precisa atender.';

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
  leitorWhatsapp: {
    frase:
      'Para avisar quando uma mensagem do WhatsApp for golpe, o app precisa ver a tela do WhatsApp. Ele só olha o WhatsApp. As mensagens não saem do celular, a não ser as suspeitas, e mesmo essas vão sem CPF, telefone, cartão ou e-mail. Se aparecer um golpe, o app pausa o WhatsApp, o Facebook e o SMS até o responsável liberar.',
    botao: 'Ativar proteção do WhatsApp',
  },
  responsavel: {
    frase:
      'O responsável precisa ter o Google Authenticator instalado no celular dele. É com esse app que ele libera o WhatsApp, o Facebook e o SMS se aparecer um golpe. Ele é grátis, na Play Store e na App Store.',
    botao: 'Confirmar',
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

// `ficar`: o passo continua na tela (falhou, ou o chip não junta ligações) para a pessoa ler a frase.
function PassoAssistente({ aoTerminar }: { aoTerminar: (ficar: boolean) => Promise<void> }) {
  const tema = useTema();
  const [telefone, setTelefone] = useState(lerNumeroDoAparelho);
  const [tratamento, setTratamento] = useState('');
  const [resultado, setResultado] = useState<ResultadoAssistente | null>(null);
  const [testando, setTestando] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const ligar = async () => {
    if (ocupado) return;
    setOcupado(true);
    setResultado(null);
    try {
      await executarPasso('assistente');
      const r = await configurarAssistente({ telefone, tratamento, aoTestar: () => setTestando(true) });
      setTestando(false);
      setResultado(r);
      await aoTerminar(r === 'falhou' || r === 'chip_nao_permite');
    } catch {
      setTestando(false);
      setResultado('falhou');
    } finally {
      setOcupado(false);
    }
  };
  const chip = resultado === 'chip_nao_permite';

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
        {testando ? (
          <Text accessibilityLiveRegion="polite" style={[type.pBody, { color: tema.ink }]}>
            {TESTANDO}
          </Text>
        ) : null}
        {resultado === 'falhou' ? <Text style={[type.pBody, { color: tema.dangerInk }]}>{FALHA_ASSISTENTE}</Text> : null}
        {chip ? <Text style={[type.pBody, { color: tema.ink }]}>{CHIP_NAO_PERMITE}</Text> : null}
      </View>
      {chip ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace('/inicio')}
          style={[styles.botao, { backgroundColor: tema.brand }]}
        >
          <Text style={[type.pAction, { color: tema.onBrand }]}>Continuar</Text>
        </Pressable>
      ) : (
        <>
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
        </>
      )}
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
        aoTerminar={async (ficar) => {
          if (!ficar) router.replace('/inicio');
        }}
      />
    );
  }
  if (passo === 'assistente' || naAssistente) {
    return (
      <PassoAssistente
        aoTerminar={async (ficar) => {
          setNaAssistente(ficar);
          await reler();
        }}
      />
    );
  }
  if (!passo) return <Redirect href="/inicio" />;

  const { frase, botao } = PASSOS[passo];
  if (passo === 'responsavel') {
    return <PassoResponsavel frase={frase} aoConcluir={reler} />;
  }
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
  aviso: { padding: space[4], borderRadius: radius.md },
  chave: { fontFamily: 'monospace', padding: space[4], borderRadius: radius.md, textAlign: 'center' },
  campoCodigo: { minHeight: size.targetProtected, borderRadius: radius.md, paddingHorizontal: space[4], letterSpacing: 8 },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const emGrupos = (chave: string) => chave.match(/.{1,4}/g)?.join(' ') ?? chave;

// Cadastro do responsável: a chave é digitada no Google Authenticator dele (sem QR code)
// e o primeiro código confirma. Depois de confirmada, a chave não aparece mais.
function PassoResponsavel({ frase, aoConcluir }: { frase: string; aoConcluir: () => Promise<void> }) {
  const tema = useTema();
  const [chave] = useState(gerarSegredoTotp);
  const [codigo, setCodigo] = useState('');
  const [errou, setErrou] = useState(false);

  const confirmar = async () => {
    if (confirmarTotp(codigo.trim())) {
      await aoConcluir();
      return;
    }
    setErrou(true);
    setCodigo('');
  };

  return (
    <View style={[styles.tela, { backgroundColor: tema.surfacePage }]}>
      <View style={styles.texto}>
        <Text style={[type.pAlert, { color: tema.ink }]}>Quem pode liberar o WhatsApp</Text>
        {/* O aviso vem antes de tudo: sem o Google Authenticator no celular do responsável, ninguém libera. */}
        <Text style={[type.pBody, styles.aviso, { color: tema.cautionInk, backgroundColor: tema.cautionSoft }]}>
          {frase}
        </Text>
        <Text style={[type.pBody, { color: tema.ink }]}>
          1. No celular do responsável, abra o Google Authenticator, toque em + e depois em Inserir chave de
          configuração.
        </Text>
        <Text style={[type.pBody, { color: tema.ink }]}>2. Digite a chave abaixo.</Text>
        <Text selectable style={[type.pAction, styles.chave, { color: tema.ink, backgroundColor: tema.surfaceCard }]}>
          {emGrupos(chave)}
        </Text>
        <Text style={[type.pBody, { color: tema.inkMuted }]}>Conta: App família</Text>
        <Text style={[type.pBody, { color: tema.inkMuted }]}>Tipo: baseada em tempo</Text>
        <Text style={[type.pBody, { color: tema.ink }]}>3. Digite aqui o código de 6 números que aparecer.</Text>
        <TextInput
          accessibilityLabel="Primeiro código de 6 números"
          value={codigo}
          onChangeText={setCodigo}
          keyboardType="number-pad"
          maxLength={6}
          style={[styles.campoCodigo, type.pAction, { color: tema.ink, backgroundColor: tema.surfaceCard }]}
        />
        {errou ? (
          <Text style={[type.pBody, { color: tema.dangerInk }]}>
            Esse código não bateu. Confira a chave e digite o código que aparece agora.
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Confirmar"
        onPress={confirmar}
        style={[styles.botao, { backgroundColor: tema.brand }]}
      >
        <Text style={[type.pAction, { color: tema.onBrand }]}>Confirmar</Text>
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
