import { Redirect, router, useFocusEffect } from 'expo-router';
import {
  AlarmClock,
  ArrowRight,
  Camera,
  Image as Foto,
  MessageCircle,
  Phone,
  Siren,
  Video,
} from 'lucide-react-native';
import { useCallback, useContext, useEffect, useRef, useState, type ComponentType } from 'react';
import { AppState, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import type { Funcao } from '@sapos/contratos';

import { estadoBloqueio, type EstadoBloqueio } from '../modules/protecao-android';
import { atalhos, type AtalhoId } from '../src/atalhos';
import { assinarConfig, lerConfigLocal } from '../src/configLocal';
import { atalhosVisiveis } from '../src/funcoesVisiveis';
import { AreaLiberar, QuadroBloqueio } from '../src/QuadroBloqueio';
import { foiRestaurado, useVigia } from '../src/vigia';
import { formatarRelogio, useAgora } from '../src/agora';
import { CartaoPerdida, usePerdida } from '../src/componentes/CartaoPerdida';
import { FaixaCelular } from '../src/componentes/FaixaCelular';
import { consumirPrimeiraVisita, proximaPendente, usePermissoes } from '../src/estadoPermissoes';
import { senior } from '../src/temaSenior';
import { lerModo, lerPareado } from '../src/modo';

const { cor, texto, espaco, raio, tamanho } = senior;

type Icone = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

const ICONES: Record<AtalhoId, Icone> = {
  ligar: Phone,
  whatsapp: MessageCircle,
  foto: Camera,
  video: Video,
  galeria: Foto,
  alarmes: AlarmClock,
};

const LIVRE: EstadoBloqueio = { bloqueado: false, motivo: null, frase: null };

function lerBloqueioMensagens(): EstadoBloqueio {
  try {
    return estadoBloqueio();
  } catch {
    return LIVRE;
  }
}

// Bloqueio de mensagens (golpe pausou WhatsApp, Facebook e SMS). Pode começar com o app em segundo plano
// (o leitor manda o idoso para a tela inicial): relê ao voltar o foco e quando o app volta ao primeiro plano.
function useBloqueioMensagens() {
  const [estado, setEstado] = useState<EstadoBloqueio>(LIVRE);
  const reler = useCallback(() => setEstado(lerBloqueioMensagens()), []);
  useFocusEffect(reler);
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') reler();
    });
    return () => assinatura.remove();
  }, [reler]);
  return { estado, reler };
}

// O launcher do idoso só existe depois de parear (mesma regra da rota inicial). Um link ou a
// pilha antiga podem abrir /inicio antes disso: aí vai para o parear da primeira vez.
function useSemParear(): boolean {
  const [semParear, setSemParear] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      (async () => (await lerModo()) === 'idoso' && !(await lerPareado()))()
        .catch(() => false)
        .then((r) => {
          if (vivo) setSemParear(r);
        });
      return () => {
        vivo = false;
      };
    }, []),
  );
  return semParear;
}

// Funções que a família ligou para esta tela (null: sem configuração, mostra tudo).
// Relê ao voltar o foco e troca na hora quando a sincronização grava uma configuração nova.
function useFuncoesDaFamilia(): readonly Funcao[] | null {
  const [funcoes, setFuncoes] = useState<readonly Funcao[] | null>(null);
  const reler = useCallback(() => {
    lerConfigLocal()
      .then((c) => setFuncoes(c?.funcoes ?? null))
      .catch(() => undefined);
  }, []);
  useFocusEffect(reler);
  useEffect(() => assinarConfig((c) => setFuncoes(c.funcoes)), []);
  return funcoes;
}

export default function Inicio() {
  const { estado } = usePermissoes();
  const { estado: bloqueio } = useVigia();
  const mensagens = useBloqueioMensagens();
  const bloqueado = mensagens.estado.bloqueado;
  const funcoes = useFuncoesDaFamilia();
  const perdida = usePerdida();
  const agora = useAgora();
  const semParear = useSemParear();
  const redirecionar = useRef<boolean | null>(null);
  const abrindo = useRef(false);
  // Sem provider (testes) não há recuo; no app o expo-router fornece.
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;

  // Tela inicial do celular: "voltar" não sai do app. Só vale com /inicio em foco,
  // para o "voltar" das outras telas continuar funcionando.
  useFocusEffect(
    useCallback(() => {
      const assinatura = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => assinatura.remove();
    }, []),
  );

  if (semParear) return <Redirect href="/parear?primeira=1" />;
  // A tela é sempre clara, mesmo com o celular em modo escuro.
  if (!estado) return <View testID="tela-inicio" style={styles.tela} />;
  const pendente = proximaPendente(estado) !== null;
  // Com o bloqueio ativo, o app não abre configurações do Android: o idoso se perderia nelas.
  const bloqueioAtivo = !!bloqueio?.ativo && !!bloqueio.vigiaLigado;
  if (foiRestaurado() && estado.telaInicial && !bloqueio?.ativo) return <Redirect href="/celular-liberado" />;
  if (redirecionar.current === null) redirecionar.current = consumirPrimeiraVisita() && pendente && !bloqueioAtivo;
  if (redirecionar.current && pendente && !bloqueioAtivo) return <Redirect href="/primeira-execucao" />;

  const { hora, data } = formatarRelogio(agora);

  const abrirAtalho = async (id: AtalhoId) => {
    if (abrindo.current) return; // ignora toque duplo enquanto abre
    abrindo.current = true;
    try {
      const atalho = atalhos.find((a) => a.id === id)!;
      const abriu = await atalho.abrir().catch(() => false);
      if (!abriu) router.push({ pathname: '/nao-abriu', params: { app: atalho.nomeNoAviso } });
    } finally {
      abrindo.current = false;
    }
  };

  return (
    // Rola só quando o quadro de bloqueio de mensagens aparece e a tela não cabe tudo.
    <ScrollView testID="tela-inicio" style={styles.tela} contentContainerStyle={[styles.conteudo, { paddingTop: topo }]}>
        <View>
          <Pressable onLongPress={() => router.push('/codigo-responsavel')} delayLongPress={1000}>
            <Text style={[texto.clock, { color: cor.ink }]}>{hora}</Text>
          </Pressable>
          <Text style={[texto.body, { color: cor.inkMuted }]}>{data}</Text>
        </View>

        <FaixaCelular abrirInternet={() => router.push('/internet')} />

        {pendente && bloqueioAtivo ? (
          <View style={[styles.protecao, styles.protecaoPendente]}>
            <Text style={[texto.label, { color: cor.ink }]}>Peça para a família terminar a proteção</Text>
          </View>
        ) : pendente ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/primeira-execucao')}
            style={[styles.protecao, styles.protecaoPendente]}
          >
            <Text style={[texto.label, { color: cor.ink }]}>Ativar a proteção</Text>
            <ArrowRight size={32} color={cor.ink} strokeWidth={2.5} />
          </Pressable>
        ) : perdida ? (
          <CartaoPerdida
            perdida={perdida}
            aoLigar={() => router.push({ pathname: '/ligar', params: { numero: perdida.numero } })}
          />
        ) : null}

        {bloqueado ? <QuadroBloqueio estado={mensagens.estado} /> : null}

        <View style={styles.grade}>
          {/* Durante o bloqueio de mensagens o WhatsApp some da tela inicial. */}
          {emPares(atalhosVisiveis(atalhos, funcoes, bloqueado)).map((par, i) => (
            <View key={i} style={styles.linha}>
              {par.map((atalho) => {
                const IconeAtalho = ICONES[atalho.id];
                return (
                  <Pressable
                    key={atalho.id}
                    accessibilityRole="button"
                    onPress={() => abrirAtalho(atalho.id)}
                    style={[styles.bloco, { backgroundColor: cor[atalho.cor] }]}
                  >
                    <IconeAtalho size={44} color={cor.inkInverse} strokeWidth={2.2} />
                    <Text style={[texto.label, { color: cor.inkInverse }]}>{atalho.rotulo}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Emergência"
          onPress={() => router.push('/emergencia')}
          style={styles.emergencia}
        >
          <Siren size={34} color={cor.inkInverse} strokeWidth={2.4} />
          <Text style={[texto.action, { color: cor.inkInverse }]}>Emergência</Text>
        </Pressable>

        {bloqueado ? <AreaLiberar aoLiberar={mensagens.reler} /> : null}
    </ScrollView>
  );
}

// Linhas de dois blocos; com um número ímpar, o último bloco ocupa a linha sozinho.
function emPares<T>(lista: T[]): T[][] {
  const pares: T[][] = [];
  for (let i = 0; i < lista.length; i += 2) pares.push(lista.slice(i, i + 2));
  return pares;
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.surface },
  conteudo: {
    // flexGrow (e não flex): na ScrollView a grade ocupa a tela, e rola quando o quadro de bloqueio aparece.
    flexGrow: 1,
    padding: espaco[4],
    paddingBottom: espaco[5],
    gap: espaco[3],
  },
  protecao: {
    minHeight: tamanho.alvoMin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco[2],
    borderRadius: raio.md,
  },
  protecaoPendente: { backgroundColor: cor.surfaceRaised, borderWidth: 3, borderColor: cor.ink },
  // Três linhas iguais que dividem o espaço que sobra: nada sai da tela.
  grade: { flex: 1, gap: espaco[3] },
  linha: { flex: 1, flexDirection: 'row', gap: espaco[3] },
  emergencia: {
    minHeight: tamanho.alvoMin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco[3],
    backgroundColor: cor.sos,
    borderRadius: raio.lg,
  },
  bloco: {
    flex: 1,
    borderRadius: raio.lg,
    padding: espaco[3],
    justifyContent: 'space-between',
  },
});
