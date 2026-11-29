// O alerta de ligação abre `saposidosos://alerta-ligacao?numero=<E.164>&tipo=<TipoGolpe>`.
// O discador abre `saposidosos://chamada` e `saposidosos://chamada-resumo?frase=&cuidado=&numero=`.
import Nativo from './src/ProtecaoAndroidModule';
import type { Atendida, EstadoChamada, NumeroGolpe, Regra, TipoGolpe } from './src/ProtecaoAndroid.types';

export type { Atendida, EstadoChamada, NumeroGolpe, Regra, TipoGolpe } from './src/ProtecaoAndroid.types';

export const temPapelTriagem = (): boolean => Nativo.temPapelTriagem();
export const pedirPapelTriagem = (): Promise<boolean> => Nativo.pedirPapelTriagem();
export const ehTelaInicialPadrao = (): boolean => Nativo.ehTelaInicialPadrao();
export const abrirEscolhaTelaInicial = (): void => Nativo.abrirEscolhaTelaInicial();
export const podeAvisar = (): boolean => Nativo.podeAvisar();
export const podeUsarTelaCheia = (): boolean => Nativo.podeUsarTelaCheia();
export const cancelarAlerta = (): void => Nativo.cancelarAlerta();
export const abrirApp = (pacote: string): boolean => Nativo.abrirApp(pacote);
export const mostrarTelaChamada = (): void => Nativo.mostrarTelaChamada();
export const gravarBase = (numeros: NumeroGolpe[], versao: number): void =>
  Nativo.gravarBase(numeros, versao);
export const adicionarNumeroTeste = (numero: string, tipo: TipoGolpe): void =>
  Nativo.adicionarNumeroTeste(numero, tipo);
export const versaoBase = (): number => Nativo.versaoBase();
export const totalNumeros = (): number => Nativo.totalNumeros();
export const definirRegra = (regra: Regra): void => Nativo.definirRegra(regra);
export const regra = (): Regra => Nativo.regra();
export const encerrarChamada = (): boolean => Nativo.encerrarChamada();

// Discador padrão e assistente.
export const temPapelDiscador = (): boolean => Nativo.temPapelDiscador();
export const pedirPapelDiscador = (): Promise<boolean> => Nativo.pedirPapelDiscador();
export const definirConexao = (url: string, token: string): void => Nativo.definirConexao(url, token);
export const definirAssistente = (c: {
  ligada: boolean;
  numeroAssistente: string | null;
  contaDeTeste: boolean;
  /** O celular liga para a assistente (em vez de receber a ligação dela). Padrão: false. */
  modoLigar?: boolean;
  /** O que discar para a assistente (pode ter 00 + operadora); sem ele, o número da assistente. */
  numeroDiscagem?: string | null;
}): void => Nativo.definirAssistente(c);
export const assistenteLigada = (): boolean => Nativo.assistenteLigada();
/**
 * Teste da instalação: depois de `POST /chamadas/teste`, atende em silêncio as duas ligações da
 * assistente e tenta juntá-las. true se a conferência surgiu; false no prazo de 40 s ou em falha.
 */
export const testarConferencia = (): Promise<boolean> => Nativo.testarConferencia();
export const estadoChamada = (): EstadoChamada => Nativo.estadoChamada();
/** Na tela de resumo da assistente vira "o idoso atendeu". */
export const atender = (): void => Nativo.atender();
/** Na tela de resumo da assistente vira "o idoso recusou". */
export const recusar = (): void => Nativo.recusar();
export const desligar = (): void => Nativo.desligar();
export const alternarMudo = (): void => Nativo.alternarMudo();
export const alternarVivaVoz = (): void => Nativo.alternarVivaVoz();
export const enviarTecla = (digito: string): void => Nativo.enviarTecla(digito);
export const ligar = (numero: string): void => Nativo.ligar(numero);
export const atendidas = (): Atendida[] => Nativo.atendidas();
/** Abre a escolha de apps padrão do Android para o usuário devolver o telefone ao discador do aparelho. */
export const devolverPapelDiscador = (): void => Nativo.devolverPapelDiscador();
/** Número do próprio aparelho em E.164, ou null se o Android não souber ou faltar permissão. */
export const numeroDoAparelho = (): string | null => Nativo.numeroDoAparelho();
export const aoMudarChamada = (ouvinte: (e: EstadoChamada) => void): { remove: () => void } =>
  Nativo.addListener('aoMudarChamada', ouvinte);
