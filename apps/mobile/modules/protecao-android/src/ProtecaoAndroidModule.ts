import { NativeModule, requireNativeModule } from 'expo';

import type { Contato, NumeroGolpe, Regra, TipoGolpe } from './ProtecaoAndroid.types';

declare class ProtecaoAndroidModule extends NativeModule<{}> {
  temPapelTriagem(): boolean;
  pedirPapelTriagem(): Promise<boolean>;
  ehTelefonePadrao(): boolean;
  pedirPapelTelefone(): Promise<boolean>;
  ligarComoTelefone(numero: string): boolean;
  ehTelaInicialPadrao(): boolean;
  abrirEscolhaTelaInicial(): void;
  podeAvisar(): boolean;
  podeUsarTelaCheia(): boolean;
  cancelarAlerta(): void;
  cancelarAvisoPerdidas(): void;
  perdidaDeContato(): { nome: string; numero: string; quantidade: number } | null;
  abrirApp(pacote: string): boolean;
  mostrarTelaChamada(): void;
  gravarBase(numeros: NumeroGolpe[], versao: number): void;
  adicionarNumeroTeste(numero: string, tipo: TipoGolpe): void;
  versaoBase(): number;
  totalNumeros(): number;
  definirRegra(regra: Regra): void;
  regra(): Regra;
  encerrarChamada(): boolean;
  contatos(): Contato[];
  gravarContatos(lista: Contato[]): boolean;
  lanternaDisponivel(): boolean;
  definirLanterna(acesa: boolean): boolean;
  nivelSinal(): number;
}

export default requireNativeModule<ProtecaoAndroidModule>('ProtecaoAndroid');
