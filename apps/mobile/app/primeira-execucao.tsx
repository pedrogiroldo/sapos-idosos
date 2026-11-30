import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useContext, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import {
  abrirAcessibilidade,
  abrirAcessoNotificacoes,
  abrirInfoDoApp,
  abrirTravaDoAndroid,
  acessoNotificacoesLigado,
  confirmarTotp,
  estadoTrava,
  gerarSegredoTotp,
  numeroDoAparelho,
} from '../modules/protecao-android';
import { Botao } from '../src/componentes/Botao';
import { configurarAssistente, type ResultadoAssistente } from '../src/configurarAssistente';
import { executarPasso, ORDEM, proximaPendente, usePermissoes, type Passo, type PassoProtecao } from '../src/estadoPermissoes';
import { senior } from '../src/temaSenior';
import { useVigia } from '../src/vigia';

const { cor, texto, espaco, raio } = senior;

const PASSOS: Record<Exclude<Passo, 'assistente'>, { frase: string; botao: string }> = {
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

// "Fazer isso depois" nos passos opcionais (assistente e vigia) vale até o app fechar.
let pulouPrender = false;
let pulouAssistente = false;
let pulouMensagens = false;
export function reiniciarPassoBloqueio() {
  pulouPrender = false;
  pulouAssistente = false;
  pulouMensagens = false;
}

// Tela de bloqueio: a trava do Android precisa ficar em "Nenhum". Se não der para ler, não trava o preparo.
function senhaPendente(): boolean {
  try {
    const trava = estadoTrava();
    return !!trava && (trava.comSenha || trava.viuTrava);
  } catch {
    return false;
  }
}

function avisoMensagensLigado(): boolean {
  try {
    return acessoNotificacoesLigado();
  } catch {
    return true;
  }
}

const FALHA_ASSISTENTE = 'Não deu para ligar a assistente agora. As outras proteções continuam.';
const CHIP_NAO_PERMITE = 'Neste chip a assistente não funciona. As outras proteções continuam.';
// O teste da instalação leva até 40 s: sem este aviso parece que o app travou.
const TESTANDO = 'Testando… o celular vai receber duas ligações. Não precisa atender.';

// Lê o número do próprio aparelho para a família só confirmar; sem ele o campo começa vazio.
function lerNumeroDoAparelho(): string {
  try {
    return numeroDoAparelho() ?? '';
  } catch {
    return '';
  }
}

const AJUDA_RESTRITA =
  'O celular não deixou? Toque em Abrir informações, depois nos três pontinhos e em Permitir configurações restritas.';

/** Layout das telas 4a e 4b do canvas: contador em cima, texto (rola se for longo) e os botões no pé da tela. */
function Tela({ topo, titulo, children, botoes }: {
  topo: ReactNode;
  titulo: string;
  children: ReactNode;
  botoes: ReactNode;
}) {
  const recuo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + espaco[5];
  return (
    <View testID="tela-protecao" style={[styles.tela, { paddingTop: recuo }]}>
      {topo}
      <ScrollView style={styles.rolagem} contentContainerStyle={styles.texto} keyboardShouldPersistTaps="handled">
        <Text style={[texto.title, styles.titulo]}>{titulo}</Text>
        {children}
      </ScrollView>
      <View style={styles.botoes}>{botoes}</View>
    </View>
  );
}

function Contador({ passo }: { passo: PassoProtecao }) {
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

const Frase = ({ children, forte }: { children: ReactNode; forte?: boolean }) => (
  <Text style={[texto.body, forte ? styles.forte : null, { color: cor.ink }]}>{children}</Text>
);

const Depois = () => (
  <Botao variante="contorno" altura={96} rotulo="Fazer isso depois" onPress={() => router.replace('/inicio')} />
);

export default function PrimeiraExecucao() {
  const { estado, reler } = usePermissoes();
  const { estado: vigia } = useVigia();
  const [tentouPrender, setTentouPrender] = useState(false);
  const [tentouMensagens, setTentouMensagens] = useState(false);
  // Força reler a trava e o aviso depois de "Fazer isso depois" (o vigia relê ao voltar ao app).
  const [, setPulou] = useState(0);
  // Depois do primeiro toque o passo da assistente fica na tela até dar certo (ou a pessoa sair).
  const [naAssistente, setNaAssistente] = useState(false);
  // Vindo do painel de demo, o passo da assistente aparece direto.
  const { passo: passoPedido } = useLocalSearchParams<{ passo?: string }>();

  if (passoPedido === 'assistente') {
    return <PassoAssistente aoTerminar={async (ficar) => { if (!ficar) router.replace('/inicio'); }} />;
  }
  if (!estado) return <View testID="tela-protecao" style={styles.tela} />;
  const passo = proximaPendente(estado);
  // Depois das proteções, a assistente (opcional) e, por fim, prender o celular.
  if (!passo && (naAssistente || (!estado.assistente && !pulouAssistente))) {
    return (
      <PassoAssistente
        aoTerminar={async (ficar) => {
          setNaAssistente(ficar);
          await reler();
        }}
        aoPular={() => {
          pulouAssistente = true;
          setNaAssistente(false);
          reler();
        }}
      />
    );
  }
  if (!passo) {
    // Fora de ORDEM: o passo do vigia não conta no "Passo N de M".
    if (!vigia || vigia.vigiaLigado || pulouPrender) return <Redirect href="/inicio" />;
    // Tela de bloqueio: antes de prender, porque depois o app não abre configurações do Android.
    if (senhaPendente()) {
      return (
        <Tela
          topo={<Text style={[texto.label, styles.contadorTexto]}>Tela de bloqueio</Text>}
          titulo="Tirar a senha da tela"
          botoes={
            <Botao variante="escuro" altura={112} rotulo="Abrir a tela de bloqueio" onPress={() => abrirTravaDoAndroid()} />
          }
        >
          <Frase>Assim o celular abre com um toque. Na próxima tela, escolha Nenhum.</Frase>
        </Tela>
      );
    }
    if (!pulouMensagens && !avisoMensagensLigado()) {
      return (
        <Tela
          topo={<Text style={[texto.label, styles.contadorTexto]}>Tela de bloqueio</Text>}
          titulo="Avisar das mensagens"
          botoes={
            <>
              <Botao
                variante="escuro"
                altura={112}
                rotulo="Ligar o aviso"
                onPress={() => {
                  setTentouMensagens(true);
                  abrirAcessoNotificacoes();
                }}
              />
              {tentouMensagens ? (
                <Botao variante="contorno" altura={96} rotulo="Abrir informações" onPress={() => abrirInfoDoApp()} />
              ) : null}
              <Botao
                variante="contorno"
                altura={96}
                rotulo="Fazer isso depois"
                onPress={() => {
                  pulouMensagens = true;
                  setPulou((n) => n + 1);
                }}
              />
            </>
          }
        >
          <Frase>
            Para a tela de bloqueio dizer quando chegar mensagem no WhatsApp. Ligue o App família na próxima tela.
          </Frase>
          {tentouMensagens ? <Frase forte>{AJUDA_RESTRITA}</Frase> : null}
        </Tela>
      );
    }
    return (
      <Tela
        topo={<Text style={[texto.label, styles.contadorTexto]}>Último passo</Text>}
        titulo="Prender o celular no app"
        botoes={
          <>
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
          </>
        }
      >
        <Frase>
          Assim o celular fica só nas telas do Sapo e ninguém se perde. Toque no botão. Na tela que abrir, toque em
          Aplicativos instalados, depois em App família: prender o celular, e ligue.
        </Frase>
        {tentouPrender ? <Frase forte>{AJUDA_RESTRITA}</Frase> : null}
      </Tela>
    );
  }

  const { frase, botao } = PASSOS[passo];
  if (passo === 'responsavel') return <PassoResponsavel frase={frase} aoConcluir={reler} />;
  const avancar = async () => {
    await executarPasso(passo);
    await reler();
  };

  return (
    <Tela
      topo={<Contador passo={passo} />}
      titulo="Vamos proteger seu celular"
      botoes={
        <>
          <Botao variante="escuro" altura={112} rotulo={botao} onPress={avancar} />
          <Depois />
        </>
      }
    >
      <Frase>{frase}</Frase>
    </Tela>
  );
}

// `ficar`: o passo continua na tela (falhou, ou o chip não junta ligações) para a pessoa ler a frase.
function PassoAssistente({
  aoTerminar,
  aoPular,
}: {
  aoTerminar: (ficar: boolean) => Promise<void>;
  aoPular?: () => void;
}) {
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
  const sair = aoPular ?? (() => router.replace('/inicio'));

  return (
    <Tela
      topo={<Text style={[texto.label, styles.contadorTexto]}>Passo extra</Text>}
      titulo="Deixar a assistente atender desconhecidos"
      botoes={
        chip ? (
          <Botao variante="escuro" altura={112} rotulo="Continuar" onPress={sair} />
        ) : (
          <>
            <Botao variante="escuro" altura={112} rotulo={ocupado ? 'Ligando…' : 'Ligar a assistente'} onPress={ligar} desabilitado={ocupado} />
            <Botao variante="contorno" altura={96} rotulo="Fazer isso depois" onPress={sair} />
          </>
        )
      }
    >
      <Frase>Quando um número que você não conhece ligar, a assistente atende e avisa você.</Frase>
      <Frase forte>Seu número de celular</Frase>
      <TextInput
        accessibilityLabel="Seu número de celular"
        keyboardType="phone-pad"
        value={telefone}
        onChangeText={setTelefone}
        style={[texto.body, styles.campoTexto]}
      />
      <Frase forte>Como chamar a pessoa</Frase>
      <TextInput
        accessibilityLabel="Como chamar a pessoa"
        placeholder="dona Maria"
        placeholderTextColor={cor.inkMuted}
        value={tratamento}
        onChangeText={setTratamento}
        style={[texto.body, styles.campoTexto]}
      />
      {testando ? (
        <Text accessibilityLiveRegion="polite" style={[texto.body, styles.forte, { color: cor.ink }]}>
          {TESTANDO}
        </Text>
      ) : null}
      {resultado === 'falhou' ? <Text style={[texto.body, styles.forte, { color: cor.sos }]}>{FALHA_ASSISTENTE}</Text> : null}
      {chip ? <Frase forte>{CHIP_NAO_PERMITE}</Frase> : null}
    </Tela>
  );
}

const emGrupos = (chave: string) => chave.match(/.{1,4}/g)?.join(' ') ?? chave;

// Cadastro do responsável: a chave é digitada no Google Authenticator dele (sem QR code)
// e o primeiro código confirma. Depois de confirmada, a chave não aparece mais.
function PassoResponsavel({ frase, aoConcluir }: { frase: string; aoConcluir: () => Promise<void> }) {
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
    <Tela
      topo={<Contador passo="responsavel" />}
      titulo="Quem pode liberar o WhatsApp"
      botoes={
        <>
          <Botao variante="escuro" altura={112} rotulo="Confirmar" onPress={confirmar} />
          <Depois />
        </>
      }
    >
      {/* O aviso vem antes de tudo: sem o Google Authenticator no celular do responsável, ninguém libera. */}
      <Text style={[texto.body, styles.aviso]}>{frase}</Text>
      <Frase>
        1. No celular do responsável, abra o Google Authenticator, toque em + e depois em Inserir chave de configuração.
      </Frase>
      <Frase>2. Digite a chave abaixo.</Frase>
      <Text selectable style={[texto.action, styles.chave]}>
        {emGrupos(chave)}
      </Text>
      <Text style={[texto.body, { color: cor.inkMuted }]}>Conta: App família</Text>
      <Text style={[texto.body, { color: cor.inkMuted }]}>Tipo: baseada em tempo</Text>
      <Frase>3. Digite aqui o código de 6 números que aparecer.</Frase>
      <TextInput
        accessibilityLabel="Primeiro código de 6 números"
        value={codigo}
        onChangeText={setCodigo}
        keyboardType="number-pad"
        maxLength={6}
        style={[texto.action, styles.campo]}
      />
      {errou ? (
        <Text style={[texto.body, styles.forte, { color: cor.sos }]}>
          Esse código não bateu. Confira a chave e digite o código que aparece agora.
        </Text>
      ) : null}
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
  rolagem: { flex: 1 },
  texto: { gap: espaco[3] },
  titulo: { color: cor.ink, fontSize: 40, lineHeight: 44 },
  forte: { fontFamily: texto.label.fontFamily, fontSize: 22 },
  aviso: {
    color: cor.ink,
    backgroundColor: cor.surfaceRaised,
    borderWidth: 3,
    borderColor: cor.ink,
    borderRadius: raio.lg,
    padding: espaco[4],
  },
  chave: {
    color: cor.ink,
    backgroundColor: cor.surfaceRaised,
    borderWidth: 2,
    borderColor: cor.border,
    borderRadius: raio.md,
    padding: espaco[4],
    textAlign: 'center',
    fontFamily: 'monospace',
  },
  campo: {
    minHeight: 72,
    color: cor.ink,
    backgroundColor: cor.surfaceRaised,
    borderWidth: 3,
    borderColor: cor.ink,
    borderRadius: raio.md,
    paddingHorizontal: espaco[4],
    letterSpacing: 8,
  },
  campoTexto: {
    minHeight: 72,
    color: cor.ink,
    backgroundColor: cor.surfaceRaised,
    borderWidth: 3,
    borderColor: cor.ink,
    borderRadius: raio.md,
    paddingHorizontal: espaco[4],
  },
  botoes: { gap: espaco[3] },
});
