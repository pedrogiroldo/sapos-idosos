import type { TipoGolpe } from '@sapos/regras';

export type { TipoGolpe };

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

/** Vigia (acessibilidade) que prende o celular nas telas do app. */
export type EstadoVigia = { vigiaLigado: boolean; ativo: boolean };

/** Trava do Android: `comSenha` (PIN, senha ou padrão) e `viuTrava` (o vigia viu "Deslizar" ao acender). */
export type EstadoTrava = { comSenha: boolean; viuTrava: boolean };

/** Internet do chip (dados móveis). */
export type DadosMoveis = 'ligada' | 'desligada' | 'semChip';

/** Bloqueio de mensagens: golpe pausou WhatsApp, Facebook e SMS até o responsável liberar. */
export type EstadoBloqueio = { bloqueado: boolean; motivo: string | null; frase: string | null };

export type ResultadoLiberar = 'liberado' | 'codigo_errado' | 'travado';
export type ResultadoDestravar = 'certo' | 'errado' | 'travado' | 'sem_codigo';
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
