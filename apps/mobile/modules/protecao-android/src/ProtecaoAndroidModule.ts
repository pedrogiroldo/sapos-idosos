import { NativeModule, requireNativeModule } from 'expo';

import type { Alarme, Contato, DadosMoveis, EstadoBloqueio, RedeWifi, ResultadoSalvar, NumeroGolpe, Regra, TipoGolpe } from './ProtecaoAndroid.types';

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
  alarmes(): Alarme[];
  gravarAlarmes(lista: Alarme[]): boolean;
  podeAgendarAlarmes(): boolean;
  pararAlarme(): void;
  adiarAlarme(): void;
  mostrarSobreBloqueio(mostrar: boolean): Promise<void>;
  procurarRedes(): Promise<RedeWifi[]>;
  salvarRede(nome: string, senha: string | null): Promise<ResultadoSalvar>;
  redeAtual(): string | null;
  dadosMoveis(): DadosMoveis | null;
  abrirInternetDoChip(): Promise<boolean>;
  explicouSalvarRede(): boolean;
  marcarExplicouSalvarRede(): void;
  estadoBloqueio(): EstadoBloqueio;
  definirBloqueio(ativo: boolean): void;
  abrirAcessibilidade(): void;
  abrirInfoDoApp(): void;
  restaurarCelular(): void;
}

export default requireNativeModule<ProtecaoAndroidModule>('ProtecaoAndroid');
