import type { TipoGolpe } from '@sapos/regras';

export type { TipoGolpe };

export type Regra = 'avisar' | 'bloquear';

export type NumeroGolpe = { numero: string; tipo: TipoGolpe };
