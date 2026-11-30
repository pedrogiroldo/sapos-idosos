import { Redirect, router, useFocusEffect } from 'expo-router';
import { Camera, Image as Foto, MessageCircle, Phone, ShieldCheck } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { estadoBloqueio, type EstadoBloqueio } from '../modules/protecao-android';
import { atalhos, type AtalhoId } from '../src/atalhos';
import { AreaLiberar, QuadroBloqueio } from '../src/QuadroBloqueio';
import { consumirPrimeiraVisita, proximaPendente, usePermissoes } from '../src/estadoPermissoes';
import { radius, size, space, type } from '../src/theme';
import { useTema } from '../src/useTema';

const ICONES: Record<AtalhoId, typeof Phone> = {
  ligar: Phone,
  whatsapp: MessageCircle,
  camera: Camera,
  fotos: Foto,
};
const COR_ICONE: Record<AtalhoId, 'safe' | 'brand'> = {
  ligar: 'safe',
  whatsapp: 'safe',
  camera: 'brand',
  fotos: 'brand',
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

const LIVRE: EstadoBloqueio = { bloqueado: false, motivo: null, frase: null };

function lerBloqueio(): EstadoBloqueio {
  try {
    return estadoBloqueio();
  } catch {
    return LIVRE;
  }
}

// O bloqueio pode começar com o app em segundo plano (o serviço manda o idoso para a tela inicial):
// relê ao voltar o foco e sempre que o app volta ao primeiro plano.
function useBloqueio() {
  const [estado, setEstado] = useState<EstadoBloqueio>(LIVRE);
  const reler = useCallback(() => setEstado(lerBloqueio()), []);
  useFocusEffect(reler);
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') reler();
    });
    return () => assinatura.remove();
  }, [reler]);
  return { estado, reler };
}

export default function Inicio() {
  const tema = useTema();
  const { estado } = usePermissoes();
  const agora = useAgora();
  const redirecionar = useRef<boolean | null>(null);
  const bloqueio = useBloqueio();
  const bloqueado = bloqueio.estado.bloqueado;

  // Tela inicial do celular: "voltar" não sai do app. Só vale com /inicio em foco,
  // para o "voltar" das outras telas continuar funcionando.
  useFocusEffect(
    useCallback(() => {
      const assinatura = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => assinatura.remove();
    }, []),
  );

  if (!estado) return <View style={[styles.tela, { backgroundColor: tema.surfacePage }]} />;
  const pendente = proximaPendente(estado) !== null;
  if (redirecionar.current === null) redirecionar.current = consumirPrimeiraVisita() && pendente;
  if (redirecionar.current && pendente) return <Redirect href="/primeira-execucao" />;

  const hora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const data = maiuscula(
    agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }),
  );

  // Rola quando o quadro de bloqueio aparece e a tela não cabe tudo.
  return (
    <ScrollView
      style={{ backgroundColor: tema.surfacePage }}
      testID="tela-inicial"
      contentContainerStyle={styles.conteudo}
    >
      <View style={styles.cabecalho}>
        <Pressable onLongPress={() => router.push('/demo')} delayLongPress={1000}>
          <Text style={[type.pClock, { color: tema.ink }]}>{hora}</Text>
        </Pressable>
        <Text style={[type.pBody, { color: tema.inkMuted }]}>{data}</Text>
        <View style={[styles.selo, { backgroundColor: tema.safeSoft }]}>
          <ShieldCheck size={20} color={tema.safeInk} strokeWidth={2.2} />
          <Text style={[type.pLabel, { color: tema.safeInk }]}>Protegida</Text>
        </View>
      </View>

      {pendente ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/primeira-execucao')}
          style={[styles.aviso, { backgroundColor: tema.cautionSoft }]}
        >
          <Text style={[type.pLabel, { color: tema.cautionInk }]}>Falta ativar a proteção</Text>
        </Pressable>
      ) : null}

      {bloqueado ? <QuadroBloqueio estado={bloqueio.estado} /> : null}

      <View style={styles.grade}>
        {/* Durante o bloqueio o WhatsApp some da tela inicial. */}
        {atalhos.filter((a) => !(bloqueado && a.id === 'whatsapp')).map((atalho) => {
          const Icone = ICONES[atalho.id];
          return (
            <Pressable
              key={atalho.id}
              accessibilityRole="button"
              onPress={() => atalho.abrir().catch(() => undefined)}
              style={[styles.tile, { backgroundColor: tema.surfaceCard }]}
            >
              <View style={[styles.icone, { backgroundColor: tema[COR_ICONE[atalho.id]] }]}>
                <Icone size={30} color={tema.onBrand} strokeWidth={2.2} />
              </View>
              <Text style={[type.pAction, { color: tema.ink }]}>{atalho.rotulo}</Text>
            </Pressable>
          );
        })}
      </View>

      {bloqueado ? <AreaLiberar aoLiberar={bloqueio.reler} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, padding: space[5], paddingTop: space[12], paddingBottom: space[8], gap: space[5] },
  // Na ScrollView o conteúdo cresce (flexGrow) em vez de ficar preso à altura da tela (flex: 1),
  // senão nada rola e o que não cabe fica cortado.
  conteudo: { flexGrow: 1, padding: space[5], paddingTop: space[12], paddingBottom: space[8], gap: space[5] },
  cabecalho: { gap: space[1] },
  selo: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: space[2],
    borderRadius: radius.full,
    paddingVertical: 6,
    paddingLeft: 10,
    paddingRight: 14,
  },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  tile: {
    width: '48%',
    flexGrow: 1,
    height: size.tileHeight,
    borderRadius: radius.xl,
    padding: space[4],
    justifyContent: 'space-between',
  },
  icone: {
    width: size.iconTile,
    height: size.iconTile,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aviso: {
    minHeight: size.targetProtected,
    borderRadius: radius.md,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    justifyContent: 'center',
  },
});
