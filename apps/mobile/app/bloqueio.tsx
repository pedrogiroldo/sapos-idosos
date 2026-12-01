import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, LockOpen, MessageSquareText } from 'lucide-react-native';
import { useCallback, useContext, useRef } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { estadoBloqueio } from '../modules/protecao-android';
import { formatarRelogio, useAgora } from '../src/agora';
import { atalhos } from '../src/atalhos';
import { Botao } from '../src/componentes/Botao';
import { CartaoPerdida, usePerdida } from '../src/componentes/CartaoPerdida';
import { FaixaCelular } from '../src/componentes/FaixaCelular';
import { useMensagemWhatsapp } from '../src/mensagensWhatsapp';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio } = senior;

// Golpe pausou o WhatsApp: o aviso de mensagem some, como o bloco da tela inicial.
function whatsappPausado(): boolean {
  try {
    return estadoBloqueio().bloqueado;
  } catch {
    return false;
  }
}

/**
 * Tela de bloqueio do launcher (quadro 7a). O vigia abre esta tela quando a tela do celular apaga;
 * ao acender, ela já está aqui. "Abrir" vai para o início, sem senha.
 */
export default function Bloqueio() {
  const agora = useAgora();
  const perdida = usePerdida();
  const temMensagem = useMensagemWhatsapp();
  const abrindo = useRef(false);
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + espaco[5];

  // O Voltar do Android não sai da tela de bloqueio.
  useFocusEffect(
    useCallback(() => {
      const assinatura = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => assinatura.remove();
    }, []),
  );

  const { hora, data } = formatarRelogio(agora);
  const mostrarWhatsapp = temMensagem && !whatsappPausado();

  // Volta ao início antes de sair: quem voltar do WhatsApp cai no início, não aqui. dismissTo (e não
  // replace) volta ao início que já existe: a tela de bloqueio abre a cada vez que a tela apaga, e a pilha não cresce.
  const abrirWhatsapp = async () => {
    if (abrindo.current) return;
    abrindo.current = true;
    try {
      router.dismissTo('/inicio');
      await atalhos.find((a) => a.id === 'whatsapp')!.abrir();
    } finally {
      abrindo.current = false;
    }
  };

  return (
    <View testID="tela-bloqueio" style={[styles.tela, { paddingTop: topo }]}>
      <View style={styles.relogio}>
        <Text style={[texto.clock, { color: cor.ink }]}>{hora}</Text>
        <Text style={[texto.body, { color: cor.ink }]}>{data}</Text>
      </View>

      <FaixaCelular />

      <View style={styles.avisos}>
        {perdida ? (
          <CartaoPerdida
            perdida={perdida}
            aoLigar={() => {
              router.dismissTo('/inicio');
              router.push({ pathname: '/ligar', params: { numero: perdida.numero } });
            }}
          />
        ) : null}
        {mostrarWhatsapp ? (
          <Pressable accessibilityRole="button" onPress={abrirWhatsapp} style={styles.whatsapp}>
            <MessageSquareText size={44} color={cor.inkInverse} strokeWidth={2} />
            <View style={styles.whatsappTextos}>
              <Text style={[texto.body, styles.whatsappTitulo]}>Há mensagens no WhatsApp</Text>
              <Text style={[texto.caption, { color: cor.inkInverse }]}>Toque para abrir</Text>
            </View>
            <ChevronRight size={28} color={cor.inkInverse} strokeWidth={2.5} />
          </Pressable>
        ) : null}
        {!perdida && !mostrarWhatsapp ? (
          <View style={styles.vazio}>
            <Text style={[texto.body, { color: cor.inkMuted }]}>Nenhum aviso novo</Text>
          </View>
        ) : null}
      </View>

      <Botao variante="escuro" altura={112} Icone={LockOpen} rotulo="Abrir" onPress={() => router.dismissTo('/inicio')} />
    </View>
  );
}

const styles = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco[4],
    paddingBottom: espaco[5],
    gap: espaco[4],
  },
  relogio: { alignItems: 'center', gap: espaco[2] },
  avisos: { flex: 1, gap: espaco[3] },
  whatsapp: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[3],
    paddingVertical: espaco[2],
    paddingHorizontal: espaco[3],
    backgroundColor: cor.fnMensagens,
    borderRadius: raio.lg,
  },
  whatsappTextos: { flex: 1 },
  whatsappTitulo: { fontFamily: texto.label.fontFamily, color: cor.inkInverse },
  vazio: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
