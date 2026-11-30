import type { TipoGolpe } from '@sapos/regras';

export type { TipoGolpe };

export type Regra = 'avisar' | 'bloquear';

export type NumeroGolpe = { numero: string; tipo: TipoGolpe };

export type EstadoBloqueio = { bloqueado: boolean; motivo: string | null; frase: string | null };

export type ResultadoLiberar = 'liberado' | 'codigo_errado' | 'travado';
