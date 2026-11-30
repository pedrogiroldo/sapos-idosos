import type { TipoGolpe } from '@sapos/regras';

export type { TipoGolpe };

export type Regra = 'avisar' | 'bloquear';

export type NumeroGolpe = { numero: string; tipo: TipoGolpe };

export type EstadoBloqueio = { bloqueado: boolean; motivo: string | null; frase: string | null };

export type ResultadoLiberar = 'liberado' | 'codigo_errado' | 'travado';
/** Ligação que a tela do discador mostra. Sem ligação visível: `ativa: false`. */
export type EstadoChamada = {
  ativa: boolean;
  recebendo: boolean;
  numero: string | null;
  mudo: boolean;
  vivaVoz: boolean;
  cuidado: boolean;
};

/** Ligação que a assistente atendeu (lista local, a mais nova primeiro). `quando` em ms. */
export type Atendida = {
  tipo: 'golpe_barrado' | 'ligacao_aprovada' | 'desistiu';
  numero: string | null;
  frase: string | null;
  quando: number;
};

export type ConfigAssistente = {
  ligada: boolean;
  numeroAssistente: string | null;
  contaDeTeste: boolean;
  modoLigar?: boolean;
  numeroDiscagem?: string | null;
};
