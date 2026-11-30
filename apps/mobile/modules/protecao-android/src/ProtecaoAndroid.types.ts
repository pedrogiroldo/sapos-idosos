export type TipoGolpe =
  | 'falso_banco'
  | 'falso_parente'
  | 'falso_inss'
  | 'pix_urgente'
  | 'codigo_verificacao'
  | 'link_falso'
  | 'outro';

export type Regra = 'avisar' | 'bloquear';

export type NumeroGolpe = { numero: string; tipo: TipoGolpe };

export type Contato = { id: string; nome: string; numero: string; relacao?: string };

/** todoDia | semana (segunda a sexta) | umaVez | dias (escolhidos, 0 = domingo … 6 = sábado). */
export type Repeticao = 'todoDia' | 'semana' | 'umaVez' | 'dias';

export type Alarme = {
  id: string;
  hora: number;
  minuto: number;
  repetir: Repeticao;
  dias: number[];
  ligado: boolean;
};

export type RedeWifi = { nome: string; nivel: 1 | 2 | 3; comSenha: boolean; atual: boolean };

export type ResultadoSalvar = 'salva' | 'cancelada' | 'falhou';

export type EstadoBloqueio = { vigiaLigado: boolean; ativo: boolean };

/** Internet do chip (dados móveis). */
export type DadosMoveis = 'ligada' | 'desligada' | 'semChip';
