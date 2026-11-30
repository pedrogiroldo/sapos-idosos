// O alerta de ligação abre `saposidosos://alerta-ligacao?numero=<E.164>&tipo=<TipoGolpe>`.
import type { ResultadoVerificacao } from '@sapos/regras';

import Nativo from './src/ProtecaoAndroidModule';
import type { EstadoBloqueio, NumeroGolpe, Regra, ResultadoLiberar, TipoGolpe } from './src/ProtecaoAndroid.types';

export type { EstadoBloqueio, NumeroGolpe, Regra, ResultadoLiberar, TipoGolpe } from './src/ProtecaoAndroid.types';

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
export const leitorAtivo = (): boolean => Nativo.leitorAtivo();
export const abrirConfiguracaoAcessibilidade = (): void => Nativo.abrirConfiguracaoAcessibilidade();
// Só os campos do veredito vão para o link da notificação: nunca o texto da mensagem.
export const mostrarAlertaMensagem = (r: ResultadoVerificacao, conversa: string): void =>
  Nativo.mostrarAlertaMensagem(
    JSON.stringify({ veredito: r.veredito, tipo: r.tipo, frase: r.frase, motivos: r.motivos, origem: r.origem }),
    conversa,
  );
// Golpe (das regras ou da IA): pausa WhatsApp, Facebook e SMS. Sem chave do responsável, não bloqueia (devolve false).
// `chaves`: as mensagens (texto + horário) que causaram o golpe. O leitor guarda só o hash delas e as tira das próximas leituras.
// `conversa`: hash do título. Logo depois de liberar, a mesma conversa tem 5 min sem bloqueio.
export const bloquear = (r: ResultadoVerificacao, chaves: string[], conversa: string): boolean =>
  Nativo.bloquear(r.motivos[0] ?? '', r.frase, chaves, conversa);
export const estadoBloqueio = (): EstadoBloqueio => Nativo.estadoBloqueio();
export const liberar = (codigo: string): ResultadoLiberar => Nativo.liberar(codigo);
export const temTotp = (): boolean => Nativo.temTotp();
// Configuração do responsável: a chave (base32) só existe até o primeiro código confirmar.
export const gerarSegredoTotp = (): string => Nativo.gerarSegredoTotp();
export const confirmarTotp = (codigo: string): boolean => Nativo.confirmarTotp(codigo);
