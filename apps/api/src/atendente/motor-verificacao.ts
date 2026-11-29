import type { TipoGolpe } from '@sapos/regras';

export const MOTOR_VERIFICACAO = Symbol('MOTOR_VERIFICACAO');

export type ResultadoMotor = {
  veredito: 'golpe' | 'parece_seguro' | 'sem_certeza';
  tipo?: TipoGolpe;
  motivos: string[];
};

// Motor de regras que olha o que quem ligou disse. Não guarda nem registra o texto.
export interface MotorVerificacao {
  verificar(texto: string): Promise<ResultadoMotor>;
}
