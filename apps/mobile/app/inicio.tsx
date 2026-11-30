import { Redirect, router, useFocusEffect } from 'expo-router';
import {
  AlarmClock,
  ArrowRight,
  Camera,
  Flashlight,
  Image as Foto,
  MessageCircle,
  Phone,
  Siren,
  Video,
  Wifi,
  WifiOff,
} from 'lucide-react-native';
import { useCallback, useContext, useEffect, useRef, useState, type ComponentType } from 'react';
import { AppState, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { estadoBloqueio, perdidaDeContato, type EstadoBloqueio } from '../modules/protecao-android';
import { atalhos, type AtalhoId } from '../src/atalhos';
import { AreaLiberar, QuadroBloqueio } from '../src/QuadroBloqueio';
import { foiRestaurado, useVigia } from '../src/vigia';
import { IconeBateria } from '../src/componentes/IconeBateria';
import { BATERIA_FRACA, useEstadoCelular } from '../src/estadoCelular';
import { consumirPrimeiraVisita, proximaPendente, usePermissoes } from '../src/estadoPermissoes';
import { corDoContato, inicial } from '../src/contatos';
import { useLanterna } from '../src/lanterna';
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

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function useAgora() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    // Primeira batida no começo do próximo minuto, depois a cada 60s.
    let intervalo: ReturnType<typeof setInterval> | undefined;
    const atualizar = () => setAgora(new Date());
    const espera = 60_000 - (Date.now() % 60_000);
    const inicio = setTimeout(() => {
      atualizar();
      intervalo = setInterval(atualizar, 60_000);
    }, espera);
    return () => {
      clearTimeout(inicio);
      if (intervalo) clearInterval(intervalo);
    };
  }, []);
  return agora;
}

// Uma parte da faixa do celular. `alerta` inverte as cores (preto com texto branco).
function Parte({
  Icone,
  rotulo,
  alerta,
  fundo,
  onPress,
}: {
  Icone: Icone;
  rotulo: string;
  alerta?: boolean;
  fundo?: string;
  /** Sem onPress a parte só mostra (a bateria). */
  onPress?: () => void;
}) {
  const corTexto = alerta ? cor.inkInverse : cor.ink;
  const Caixa = onPress ? Pressable : View;
  return (
    <Caixa
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      style={[styles.parte, { backgroundColor: alerta ? cor.ink : (fundo ?? 'transparent') }]}
    >
      <Icone size={28} color={corTexto} strokeWidth={2.2} />
      <Text style={[texto.caption, { color: corTexto, fontFamily: texto.label.fontFamily }]}>
        {rotulo}
      </Text>
    </Caixa>
  );
}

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

type Perdida = { nome: string; numero: string; quantidade: number };

// Perdida mais recente de um contato da lista; sem ela (ou se o nativo falhar) não há faixa.
// Relê ao montar, ao ganhar foco e quando o app volta ao primeiro plano.
function usePerdida(): Perdida | null {
  const [perdida, setPerdida] = useState<Perdida | null>(null);
  const reler = useCallback(() => {
    try {
      setPerdida(perdidaDeContato());
    } catch {
      setPerdida(null);
    }
  }, []);
  useFocusEffect(reler);
  useEffect(() => {
    reler();
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') reler();
    });
    return () => assinatura.remove();
  }, [reler]);
  return perdida;
}

function FaixaPerdida({ perdida }: { perdida: Perdida }) {
  const { nome, numero, quantidade } = perdida;
  return (
    <View style={styles.perdida}>
      <View style={styles.perdidaQuem}>
        <View style={[styles.perdidaInicial, { backgroundColor: corDoContato(numero) }]}>
          <Text style={[texto.label, { color: cor.inkInverse }]}>{inicial(nome)}</Text>
        </View>
        <View style={styles.perdidaTextos}>
          <Text numberOfLines={1} style={[texto.body, styles.perdidaNome]}>
            {nome} ligou
          </Text>
          <Text style={[texto.caption, { color: cor.inkMuted }]}>
            {quantidade > 1 ? `Você perdeu ${quantidade} ligações` : 'Você perdeu uma ligação'}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ligar de volta para ${nome}`}
        onPress={() => router.push({ pathname: '/ligar', params: { numero } })}
        style={styles.perdidaBotao}
      >
        <Phone size={28} color={cor.inkInverse} strokeWidth={2.2} />
        <Text style={styles.perdidaBotaoTexto}>Ligar de volta</Text>
      </Pressable>
    </View>
  );
}

export default function Inicio() {
  const { estado } = usePermissoes();
  const { estado: bloqueio } = useVigia();
  const mensagens = useBloqueioMensagens();
  const bloqueado = mensagens.estado.bloqueado;
  const perdida = usePerdida();
  const agora = useAgora();
  const celular = useEstadoCelular();
  const lanterna = useLanterna();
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

  const hora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const data = maiuscula(
    agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }),
  );

  const bateriaFraca =
    !celular.carregando && celular.bateria !== null && celular.bateria <= BATERIA_FRACA;
  const semInternet = celular.internet === 'nenhuma';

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

        <View style={styles.faixa}>
          <Parte
            Icone={({ color }) => (
              <IconeBateria
                porcentagem={celular.bateria}
                carregando={celular.carregando}
                cor={color ?? cor.ink}
                corRaio={bateriaFraca ? cor.ink : cor.surface}
                largura={36}
              />
            )}
            rotulo={
              celular.carregando
                ? 'Carregando'
                : bateriaFraca
                  ? 'Carregar'
                  : celular.bateria === null
                    ? 'Bateria'
                    : `${celular.bateria}%`
            }
            alerta={bateriaFraca}
          />
          <Parte
            Icone={semInternet ? WifiOff : Wifi}
            rotulo={semInternet ? 'Sem internet' : 'Internet'}
            alerta={semInternet}
            onPress={() => router.push('/internet')}
          />
          {lanterna.disponivel ? (
            <Parte
              Icone={Flashlight}
              rotulo={lanterna.acesa ? 'Acesa' : 'Lanterna'}
              fundo={lanterna.acesa ? cor.lanternaAcesa : undefined}
              onPress={lanterna.alternar}
            />
          ) : null}
        </View>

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
          <FaixaPerdida perdida={perdida} />
        ) : null}

        {bloqueado ? <QuadroBloqueio estado={mensagens.estado} /> : null}

        <View style={styles.grade}>
          {/* Durante o bloqueio de mensagens o WhatsApp some da tela inicial. */}
          {emPares(atalhos.filter((a) => !(bloqueado && a.id === 'whatsapp'))).map((par, i) => (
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
  faixa: {
    minHeight: tamanho.alvoMin + 4,
    flexDirection: 'row',
    backgroundColor: cor.surfaceRaised,
    borderWidth: 2,
    borderColor: cor.border,
    borderRadius: raio.md,
    overflow: 'hidden',
  },
  parte: {
    flex: 1,
    minHeight: tamanho.alvoMin,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco[2],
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
  perdida: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[3],
    padding: espaco[3],
    backgroundColor: cor.surfaceRaised,
    borderWidth: 3,
    borderColor: cor.ink,
    borderRadius: raio.lg,
  },
  perdidaQuem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: espaco[3] },
  perdidaInicial: {
    width: 52,
    height: 52,
    borderRadius: raio.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  perdidaTextos: { flex: 1 },
  perdidaNome: { fontFamily: texto.label.fontFamily, fontSize: 24, color: cor.ink },
  perdidaBotao: {
    minHeight: tamanho.alvoMin,
    maxWidth: 130,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco[2],
    paddingHorizontal: espaco[3],
    backgroundColor: cor.fnLigar,
    borderRadius: raio.md,
  },
  perdidaBotaoTexto: {
    flexShrink: 1,
    fontFamily: texto.label.fontFamily,
    fontSize: 20,
    lineHeight: 22,
    color: cor.inkInverse,
  },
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
