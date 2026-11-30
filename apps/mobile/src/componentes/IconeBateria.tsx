import Svg, { Path, Rect } from 'react-native-svg';

const MIOLO_MAX = 19;

/** Largura do miolo no viewBox 30×16: proporcional à porcentagem, entre 0 e 19. */
export function larguraMiolo(porcentagem: number | null): number {
  if (porcentagem === null) return 0;
  const p = Math.min(100, Math.max(0, porcentagem));
  return Math.round(((MIOLO_MAX * p) / 100) * 100) / 100;
}

type Props = {
  porcentagem: number | null;
  carregando: boolean;
  cor: string;
  /** Cor do raio, desenhado por cima do miolo. */
  corRaio: string;
  largura?: number;
};

export function IconeBateria({ porcentagem, carregando, cor, corRaio, largura = 44 }: Props) {
  return (
    <Svg width={largura} height={(largura * 16) / 30} viewBox="0 0 30 16" fill="none">
      <Rect x={1} y={1} width={24} height={14} rx={3.5} stroke={cor} strokeWidth={2} />
      <Rect x={26} y={5} width={3} height={6} rx={1} fill={cor} />
      <Rect x={3.5} y={3.5} width={larguraMiolo(porcentagem)} height={9} rx={1.5} fill={cor} />
      {carregando ? (
        <Path
          testID="raio-bateria"
          d="M15 2.5 10 8.6h4.2L11.6 13.5"
          stroke={corRaio}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </Svg>
  );
}
