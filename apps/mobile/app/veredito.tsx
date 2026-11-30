import { resultadoVerificacaoSchema, type ResultadoVerificacao, type Veredito as TipoVeredito } from '@sapos/regras';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, CircleAlert, CircleHelp, Phone, ShieldCheck } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CONTATO_AJUDA } from '../src/contatoAjuda';
import { radius, size, space, type } from '../src/theme';
import { type Tema, useTema } from '../src/useTema';

const FRASE_JA_FIZ_PIX = 'Ligue agora para o seu banco e conte o que aconteceu. Depois, avise a família.';

type Visual = { titulo: string; cor: keyof Tema; fundo: keyof Tema; tinta: keyof Tema; Icone: typeof CircleAlert };

// "Seguro" não aparece: o máximo é "Parece seguro".
const VISUAL: Record<TipoVeredito, Visual> = {
  golpe: { titulo: 'Pare. É golpe.', cor: 'danger', fundo: 'dangerSoft', tinta: 'dangerInk', Icone: CircleAlert },
  parece_seguro: { titulo: 'Parece seguro', cor: 'safe', fundo: 'safeSoft', tinta: 'safeInk', Icone: ShieldCheck },
  sem_certeza: {
    titulo: 'Não deu para ter certeza',
    cor: 'caution',
    fundo: 'cautionSoft',
    tinta: 'cautionInk',
    Icone: CircleHelp,
  },
};

// O resultado chega pelo link da notificação (saposidosos://veredito?r=<JSON>): o app pode
// ter sido aberto num processo novo, sem nada na memória.
function lerParametro(r: string | undefined): ResultadoVerificacao | null {
  if (!r) return null;
  try {
    const lido = resultadoVerificacaoSchema.safeParse(JSON.parse(r));
    // Qualquer site ou app pode abrir este link: só "golpe" é aceito (é o único que a
    // notificação manda). Um "Parece seguro" falso seria o app da família liberando o golpe.
    return lido.success && lido.data.veredito === 'golpe' ? lido.data : null;
  } catch {
    return null;
  }
}

// Veredito da mensagem (mockup IdosoVeredito), sem o aviso à família: ele ainda não existe.
export default function Veredito() {
  const tema = useTema();
  const { r } = useLocalSearchParams<{ r?: string }>();
  const resultado = useMemo(() => lerParametro(r), [r]);
  const [jaFezPix, setJaFezPix] = useState(false);

  useEffect(() => {
    if (!resultado) router.replace('/inicio');
    else if (resultado.veredito === 'golpe') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    }
  }, [resultado]);

  if (!resultado) return null;
  const visual = VISUAL[resultado.veredito];
  const ehGolpe = resultado.veredito === 'golpe';

  return (
    <ScrollView style={{ backgroundColor: tema.surfacePage }} contentContainerStyle={styles.tela}>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/inicio')} style={styles.voltar}>
        <ChevronLeft size={size.iconUi} color={tema.brandInk} strokeWidth={2.4} />
        <Text style={[type.pBody, { color: tema.brandInk }]}>Voltar ao início</Text>
      </Pressable>

      <View accessibilityLabel="Resultado" style={[styles.cartao, { backgroundColor: tema[visual.fundo] }]}>
        <View style={[styles.icone, { backgroundColor: tema[visual.cor] }]}>
          <visual.Icone size={40} color={tema.onDanger} strokeWidth={2.6} />
        </View>
        <Text accessibilityRole="header" style={[type.pVerdict, { color: tema[visual.cor] }]}>
          {visual.titulo}
        </Text>
        {resultado.motivos.map((motivo) => (
          <View key={motivo} style={styles.motivo}>
            <Text style={[type.pBody, { color: tema[visual.tinta] }]}>•</Text>
            <Text style={[type.pBody, styles.textoMotivo, { color: tema[visual.tinta] }]}>{motivo}</Text>
          </View>
        ))}
      </View>

      <Text style={[type.pBody, { color: tema.ink }]}>{jaFezPix ? FRASE_JA_FIZ_PIX : resultado.frase}</Text>

      <View style={styles.botoes}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ligar para o ${CONTATO_AJUDA.nome}`}
          onPress={() => Linking.openURL(`tel:${CONTATO_AJUDA.telefone}`).catch(() => undefined)}
          style={[styles.botao, { backgroundColor: tema.safe }]}
        >
          <Phone size={size.iconAction} color={tema.onSafe} strokeWidth={2.2} />
          <Text style={[type.pAction, { color: tema.onSafe }]}>{`Ligar para o ${CONTATO_AJUDA.nome}`}</Text>
        </Pressable>
        {ehGolpe && !jaFezPix ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setJaFezPix(true)}
            style={[styles.botao, { backgroundColor: tema.dangerSoft }]}
          >
            <Text style={[type.pAction, { color: tema.danger }]}>Já fiz o Pix</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tela: { flexGrow: 1, padding: space[5], paddingTop: space[12], paddingBottom: space[8], gap: space[4] },
  voltar: {
    alignSelf: 'flex-start',
    minHeight: size.targetProtected,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  cartao: { borderRadius: radius.lg, padding: space[5], gap: space[3] },
  motivo: { flexDirection: 'row', gap: space[2] },
  textoMotivo: { flex: 1 },
  icone: { width: 48, height: 48, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  botoes: { marginTop: 'auto', gap: space[3] },
  botao: {
    minHeight: size.targetProtected,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
});
