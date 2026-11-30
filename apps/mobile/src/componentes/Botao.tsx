import type { ComponentType, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { senior } from '../temaSenior';

const { cor, texto, espaco, raio, tamanho } = senior;

type Icone = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

export type VarianteBotao = 'principal' | 'contorno' | 'escuro';

type Props = {
  rotulo: string;
  onPress: () => void;
  variante?: VarianteBotao;
  Icone?: Icone;
  desabilitado?: boolean;
  /** Altura; padrão 96 para principal/escuro e 72 para contorno. */
  altura?: number;
  estilo?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/** Botão de largura total do Launcher Sênior: principal (verde), contorno ou escuro (preto). */
export function Botao({ rotulo, onPress, variante = 'principal', Icone, desabilitado, altura, estilo }: Props) {
  const preenchido = variante !== 'contorno';
  const fundo = variante === 'principal' ? cor.fnLigar : variante === 'escuro' ? cor.ink : 'transparent';
  const tinta = preenchido ? cor.inkInverse : cor.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: !!desabilitado }}
      disabled={desabilitado}
      onPress={onPress}
      style={({ pressed }) => [
        styles.botao,
        {
          height: altura ?? (preenchido ? tamanho.alvoPrincipal : tamanho.alvoMin),
          backgroundColor: desabilitado && preenchido ? cor.desabilitado : fundo,
          borderWidth: preenchido ? 0 : 3,
          opacity: pressed ? 0.85 : 1,
        },
        estilo,
      ]}
    >
      {Icone ? <Icone size={preenchido ? 40 : 34} color={tinta} strokeWidth={2.5} /> : null}
      <Text
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={[preenchido ? texto.action : texto.label, styles.texto, { color: tinta }]}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  botao: {
    borderRadius: raio.lg,
    borderColor: cor.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco[3],
    paddingHorizontal: espaco[4],
  },
  texto: { textAlign: 'center', flexShrink: 1 },
});
