import { definirAssistente } from '../modules/protecao-android';

type Config = {
  numeroAssistente: string | null;
  contaDeTeste: boolean;
  modoLigar?: boolean;
  numeroDiscagem?: string | null;
};

let ultimaConfig: Config = { numeroAssistente: null, contaDeTeste: false };

// A configuração vem da API (Task 12); o painel de demo só liga e desliga.
export const lembrarConfig = (c: Config): void => {
  ultimaConfig = c;
};

export const alternarAssistente = (ligada: boolean): void =>
  definirAssistente({ ligada, ...ultimaConfig });
