import { NativeModule, requireNativeModule } from 'expo';

import type {
  Atendida,
  ConfigAssistente,
  EstadoChamada,
  NumeroGolpe,
  Regra,
  TipoGolpe,
} from './ProtecaoAndroid.types';

type Eventos = { aoMudarChamada: (estado: EstadoChamada) => void };

declare class ProtecaoAndroidModule extends NativeModule<Eventos> {
  temPapelTriagem(): boolean;
  pedirPapelTriagem(): Promise<boolean>;
  ehTelaInicialPadrao(): boolean;
  abrirEscolhaTelaInicial(): void;
  podeAvisar(): boolean;
  podeUsarTelaCheia(): boolean;
  cancelarAlerta(): void;
  abrirApp(pacote: string): boolean;
  mostrarTelaChamada(): void;
  gravarBase(numeros: NumeroGolpe[], versao: number): void;
  adicionarNumeroTeste(numero: string, tipo: TipoGolpe): void;
  versaoBase(): number;
  totalNumeros(): number;
  definirRegra(regra: Regra): void;
  regra(): Regra;
  encerrarChamada(): boolean;
  temPapelDiscador(): boolean;
  pedirPapelDiscador(): Promise<boolean>;
  definirConexao(url: string, token: string): void;
  definirAssistente(config: ConfigAssistente): void;
  assistenteLigada(): boolean;
  testarConferencia(): Promise<boolean>;
  estadoChamada(): EstadoChamada;
  atender(): void;
  recusar(): void;
  desligar(): void;
  alternarMudo(): void;
  alternarVivaVoz(): void;
  enviarTecla(digito: string): void;
  ligar(numero: string): void;
  atendidas(): Atendida[];
  devolverPapelDiscador(): void;
  numeroDoAparelho(): string | null;
}

export default requireNativeModule<ProtecaoAndroidModule>('ProtecaoAndroid');
