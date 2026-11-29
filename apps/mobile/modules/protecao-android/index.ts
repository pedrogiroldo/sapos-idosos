// O alerta de ligação abre `saposidosos://alerta-ligacao?numero=<E.164>&tipo=<TipoGolpe>`.
import Nativo from './src/ProtecaoAndroidModule';
import type { Contato, NumeroGolpe, Regra, TipoGolpe } from './src/ProtecaoAndroid.types';

export type { Contato, NumeroGolpe, Regra, TipoGolpe } from './src/ProtecaoAndroid.types';

export const temPapelTriagem = (): boolean => Nativo.temPapelTriagem();
export const pedirPapelTriagem = (): Promise<boolean> => Nativo.pedirPapelTriagem();
export const ehTelefonePadrao = (): boolean => Nativo.ehTelefonePadrao();
export const pedirPapelTelefone = (): Promise<boolean> => Nativo.pedirPapelTelefone();
export const ligarComoTelefone = (numero: string): boolean => Nativo.ligarComoTelefone(numero);
export const ehTelaInicialPadrao = (): boolean => Nativo.ehTelaInicialPadrao();
export const abrirEscolhaTelaInicial = (): void => Nativo.abrirEscolhaTelaInicial();
export const podeAvisar = (): boolean => Nativo.podeAvisar();
export const podeUsarTelaCheia = (): boolean => Nativo.podeUsarTelaCheia();
export const cancelarAlerta = (): void => Nativo.cancelarAlerta();
// Tira o nosso aviso de ligação perdida (e marca as perdidas como vistas, se o Android deixar).
export const cancelarAvisoPerdidas = (): void => Nativo.cancelarAvisoPerdidas();
// Perdida mais recente de um contato da lista e quantas são; null se não há (ou sem permissão).
export const perdidaDeContato = (): { nome: string; numero: string; quantidade: number } | null =>
  Nativo.perdidaDeContato();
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
export const contatos = (): Contato[] => Nativo.contatos();
export const gravarContatos = (lista: Contato[]): boolean => Nativo.gravarContatos(lista);
export const lanternaDisponivel = (): boolean => Nativo.lanternaDisponivel();
export const definirLanterna = (acesa: boolean): boolean => Nativo.definirLanterna(acesa);
export const nivelSinal = (): number => Nativo.nivelSinal();
