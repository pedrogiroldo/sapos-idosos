import { Flashlight, Signal, SignalLow, SignalZero, Wifi, WifiOff } from 'lucide-react-native';
import { router } from 'expo-router';
import { useContext, type ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { IconeBateria } from '../src/componentes/IconeBateria';
import { Voltar } from '../src/componentes/Voltar';
import { BATERIA_FRACA, useEstadoCelular } from '../src/estadoCelular';
import { useLanterna } from '../src/lanterna';
import { senior } from '../src/temaSenior';

const { cor, texto, espaco, raio, tamanho } = senior;

type Icone = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

const NAO_VIU = 'Não deu para ver agora';

function Cartao({
  Icone,
  titulo,
  frase,
  onPress,
}: {
  Icone: Icone;
  titulo: string;
  frase: string;
  onPress?: () => void;
}) {
  const Caixa = onPress ? Pressable : View;
  return (
    <Caixa
      testID="cartao"
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      style={styles.cartao}
    >
      <Icone size={52} color={cor.ink} strokeWidth={2.2} />
      <View style={styles.cartaoTexto}>
        <Text
          testID="cartao-titulo"
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[texto.title, { color: cor.ink }]}
        >
          {titulo}
        </Text>
        <Text
          testID="cartao-frase"
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.9}
          style={[texto.caption, styles.frase, { color: cor.inkMuted }]}
        >
          {frase}
        </Text>
      </View>
    </Caixa>
  );
}

export default function MeuCelular() {
  const { bateria, carregando, internet, sinal } = useEstadoCelular();
  const lanterna = useLanterna();
  // Sem provider (testes) não há recuo; no app o expo-router fornece.
  const topo = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 8;

  const fraca = bateria !== null && bateria <= BATERIA_FRACA;
  const cartaoBateria =
    bateria === null
      ? { titulo: 'Bateria', frase: NAO_VIU }
      : {
          titulo: `Bateria ${bateria}%`,
          frase: carregando
            ? 'Está carregando'
            : fraca
              ? 'Coloque o celular para carregar'
              : 'Não precisa carregar agora',
        };

  const cartaoSinal =
    sinal === null
      ? { Icone: Signal, titulo: 'Sinal', frase: NAO_VIU }
      : sinal >= 3
        ? { Icone: Signal, titulo: 'Sinal bom', frase: 'Dá para ligar e receber ligações' }
        : sinal >= 1
          ? { Icone: SignalLow, titulo: 'Sinal fraco', frase: 'A ligação pode falhar' }
          : { Icone: SignalZero, titulo: 'Sem sinal', frase: 'Não dá para ligar agora' };

  const cartaoInternet =
    internet === 'nenhuma'
      ? { Icone: WifiOff, titulo: 'Sem internet', frase: 'Mensagens e vídeos não vão chegar' }
      : internet === null
        ? { Icone: Wifi, titulo: 'Internet', frase: NAO_VIU }
        : {
            Icone: Wifi,
            titulo: 'Internet ligada',
            frase: internet === 'wifi' ? 'Pelo Wi-Fi' : 'Pelos dados do celular',
          };

  return (
    <View style={[styles.tela, { paddingTop: topo }]}>
      <View style={styles.cartoes}>
        <Cartao
          Icone={() => (
            <IconeBateria porcentagem={bateria} carregando={carregando} cor={cor.ink} corRaio={cor.surfaceRaised} largura={52} />
          )}
          {...cartaoBateria}
        />
        <Cartao {...cartaoSinal} />
        <Cartao {...cartaoInternet} onPress={() => router.push('/wifi')} />
      </View>

      {lanterna.disponivel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ checked: lanterna.acesa }}
          onPress={lanterna.alternar}
          style={[
            styles.lanterna,
            { backgroundColor: lanterna.acesa ? cor.lanternaAcesa : cor.ink },
          ]}
        >
          <Flashlight
            size={40}
            color={lanterna.acesa ? cor.ink : cor.inkInverse}
            strokeWidth={2.2}
          />
          <Text style={[texto.action, { color: lanterna.acesa ? cor.ink : cor.inkInverse }]}>
            {lanterna.acesa ? 'Apagar lanterna' : 'Acender lanterna'}
          </Text>
        </Pressable>
      ) : null}

      <Voltar />
    </View>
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
  cartoes: { flex: 1, gap: espaco[3] },
  cartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco[4],
    backgroundColor: cor.surfaceRaised,
    borderWidth: 2,
    borderColor: cor.border,
    borderRadius: raio.lg,
    padding: 16,
    flex: 1,
  },
  cartaoTexto: { flex: 1, gap: espaco[2] },
  frase: { fontSize: 20 },
  lanterna: {
    height: tamanho.alvoPrincipal,
    borderRadius: raio.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco[3],
  },
});
