import { Flashlight, Wifi, WifiOff } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BATERIA_FRACA, useEstadoCelular } from '../estadoCelular';
import { useLanterna } from '../lanterna';
import { senior } from '../temaSenior';
import { IconeBateria } from './IconeBateria';

const { cor, texto, espaco, raio, tamanho } = senior;

type Icone = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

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

/**
 * Faixa com bateria, internet e lanterna (tela inicial e tela de bloqueio).
 * Sem `abrirInternet`, a internet só mostra o estado.
 */
export function FaixaCelular({ abrirInternet }: { abrirInternet?: () => void }) {
  const celular = useEstadoCelular();
  const lanterna = useLanterna();
  const bateriaFraca =
    !celular.carregando && celular.bateria !== null && celular.bateria <= BATERIA_FRACA;
  const semInternet = celular.internet === 'nenhuma';

  return (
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
        onPress={abrirInternet}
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
  );
}

const styles = StyleSheet.create({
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
});
