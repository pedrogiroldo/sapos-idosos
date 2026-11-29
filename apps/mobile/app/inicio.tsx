import { Redirect, router, useFocusEffect } from 'expo-router';
import {
  AlarmClock,
  ArrowRight,
  Battery,
  BatteryLow,
  Camera,
  Flashlight,
  FlashlightOff,
  Image as Foto,
  MessageCircle,
  Phone,
  ShieldCheck,
  Video,
  Wifi,
  WifiOff,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { atalhos, type AtalhoId } from '../src/atalhos';
import { BATERIA_FRACA, useEstadoCelular } from '../src/estadoCelular';
import { consumirPrimeiraVisita, proximaPendente, usePermissoes } from '../src/estadoPermissoes';
import { useLanterna } from '../src/lanterna';
import { senior } from '../src/temaSenior';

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
  onPress: () => void;
}) {
  const corTexto = alerta ? cor.inkInverse : cor.ink;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.parte, { backgroundColor: alerta ? cor.ink : (fundo ?? 'transparent') }]}
    >
      <Icone size={32} color={corTexto} strokeWidth={2.2} />
      <Text style={[texto.label, { color: corTexto }]}>{rotulo}</Text>
    </Pressable>
  );
}

export default function Inicio() {
  const { estado } = usePermissoes();
  const agora = useAgora();
  const celular = useEstadoCelular();
  const lanterna = useLanterna();
  const redirecionar = useRef<boolean | null>(null);

  // Tela inicial do celular: "voltar" não sai do app. Só vale com /inicio em foco,
  // para o "voltar" das outras telas continuar funcionando.
  useFocusEffect(
    useCallback(() => {
      const assinatura = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => assinatura.remove();
    }, []),
  );

  // A tela é sempre clara, mesmo com o celular em modo escuro.
  if (!estado) return <View testID="tela-inicio" style={styles.tela} />;
  const pendente = proximaPendente(estado) !== null;
  if (redirecionar.current === null) redirecionar.current = consumirPrimeiraVisita() && pendente;
  if (redirecionar.current && pendente) return <Redirect href="/primeira-execucao" />;

  const hora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const data = maiuscula(
    agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }),
  );

  const bateriaFraca = celular.bateria !== null && celular.bateria <= BATERIA_FRACA;
  const semInternet = celular.internet === 'nenhuma';
  const abrirMeuCelular = () => router.push('/meu-celular');

  const abrirAtalho = async (id: AtalhoId, rotulo: string) => {
    const atalho = atalhos.find((a) => a.id === id)!;
    const abriu = await atalho.abrir().catch(() => false);
    if (!abriu && id !== 'ligar') {
      router.push({ pathname: '/nao-abriu', params: { app: rotulo } });
    }
  };

  return (
    <View testID="tela-inicio" style={styles.tela}>
      <ScrollView contentContainerStyle={styles.conteudo}>
        <View>
          <Pressable onLongPress={() => router.push('/demo')} delayLongPress={1000}>
            <Text style={[texto.clock, { color: cor.ink }]}>{hora}</Text>
          </Pressable>
          <Text style={[texto.body, { color: cor.inkMuted }]}>{data}</Text>
        </View>

        <View style={styles.faixa}>
          <Parte
            Icone={bateriaFraca ? BatteryLow : Battery}
            rotulo={
              bateriaFraca ? 'Carregar' : celular.bateria === null ? 'Bateria' : `${celular.bateria}%`
            }
            alerta={bateriaFraca}
            onPress={abrirMeuCelular}
          />
          <Parte
            Icone={semInternet ? WifiOff : Wifi}
            rotulo={semInternet ? 'Sem internet' : 'Internet'}
            alerta={semInternet}
            onPress={abrirMeuCelular}
          />
          {lanterna.disponivel ? (
            <Parte
              Icone={lanterna.acesa ? Flashlight : FlashlightOff}
              rotulo={lanterna.acesa ? 'Acesa' : 'Lanterna'}
              fundo={lanterna.acesa ? cor.lanternaAcesa : undefined}
              onPress={lanterna.alternar}
            />
          ) : null}
        </View>

        {pendente ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/primeira-execucao')}
            style={[styles.protecao, styles.protecaoPendente]}
          >
            <Text style={[texto.label, { color: cor.ink }]}>Ativar a proteção</Text>
            <ArrowRight size={32} color={cor.ink} strokeWidth={2.5} />
          </Pressable>
        ) : (
          <View style={[styles.protecao, { backgroundColor: cor.surfaceMuted }]}>
            <ShieldCheck size={32} color={cor.fnLigar} strokeWidth={2.2} />
            <Text style={[texto.label, { color: cor.ink }]}>Protegida</Text>
          </View>
        )}

        <View style={styles.grade}>
          {atalhos.map((atalho) => {
            const IconeAtalho = ICONES[atalho.id];
            return (
              <Pressable
                key={atalho.id}
                accessibilityRole="button"
                onPress={() => abrirAtalho(atalho.id, atalho.rotulo)}
                style={[styles.bloco, { backgroundColor: cor[atalho.cor] }]}
              >
                <IconeAtalho size={44} color={cor.inkInverse} strokeWidth={2.2} />
                <Text style={[texto.label, { color: cor.inkInverse }]}>{atalho.rotulo}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/golpe')}
          style={styles.golpe}
        >
          <Text style={[texto.action, { color: cor.ink }]}>Isso é golpe?</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.surface },
  conteudo: {
    flexGrow: 1,
    padding: espaco[4],
    paddingTop: 48,
    paddingBottom: espaco[5],
    gap: espaco[3],
  },
  faixa: {
    height: tamanho.alvoMin,
    flexDirection: 'row',
    backgroundColor: cor.surfaceRaised,
    borderWidth: 2,
    borderColor: cor.border,
    borderRadius: raio.md,
    overflow: 'hidden',
  },
  parte: {
    flex: 1,
    flexDirection: 'row',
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
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco[3] },
  bloco: {
    width: '48%',
    flexGrow: 1,
    height: tamanho.bloco,
    borderRadius: raio.lg,
    padding: espaco[3],
    justifyContent: 'space-between',
  },
  golpe: {
    marginTop: 'auto',
    minHeight: tamanho.alvoMin,
    borderWidth: 3,
    borderColor: cor.ink,
    borderRadius: raio.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
