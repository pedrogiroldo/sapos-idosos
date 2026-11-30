import { NativeModule, requireNativeModule } from 'expo';

import type { EstadoBloqueio, NumeroGolpe, Regra, ResultadoLiberar, TipoGolpe } from './ProtecaoAndroid.types';

declare class ProtecaoAndroidModule extends NativeModule<{}> {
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
  gravarExtras(numeros: string[]): void;
  eventosPendentes(): string;
  confirmarEventos(ids: string[]): void;
  enfileirarEvento(eventoJson: string): void;
  versaoBase(): number;
  totalNumeros(): number;
  definirRegra(regra: Regra): void;
  regra(): Regra;
  encerrarChamada(): boolean;
  leitorAtivo(): boolean;
  abrirConfiguracaoAcessibilidade(): void;
  mostrarAlertaMensagem(resultadoJson: string, conversa: string): void;
  bloquear(motivo: string, frase: string, chaves: string[], conversa: string): boolean;
  estadoBloqueio(): EstadoBloqueio;
  liberar(codigo: string): ResultadoLiberar;
  temTotp(): boolean;
  gerarSegredoTotp(): string;
  confirmarTotp(codigo: string): boolean;
}

export default requireNativeModule<ProtecaoAndroidModule>('ProtecaoAndroid');
