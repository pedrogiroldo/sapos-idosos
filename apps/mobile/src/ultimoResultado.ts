import type { ResultadoVerificacao } from '@sapos/regras';

// O veredito passa de /golpe para /veredito por aqui, sem JSON na rota.
let ultimo: ResultadoVerificacao | null = null;

export const guardarResultado = (r: ResultadoVerificacao): void => {
  ultimo = r;
};

export const lerResultado = (): ResultadoVerificacao | null => ultimo;
