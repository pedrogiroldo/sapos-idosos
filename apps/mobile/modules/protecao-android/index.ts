// O alerta de ligação abre `saposidosos://alerta-ligacao?numero=<E.164>&tipo=<TipoGolpe>&evento=<id>`.
// O discador abre `saposidosos://chamada` e `saposidosos://chamada-resumo?frase=&cuidado=&numero=`.
import type { Evento } from '@sapos/contratos';
import type { ResultadoVerificacao } from '@sapos/regras';

import Nativo from './src/ProtecaoAndroidModule';
import type {
  Atendida,
  EstadoBloqueio,
  EstadoChamada,
  NumeroGolpe,
  Regra,
  ResultadoLiberar,
  TipoGolpe,
} from './src/ProtecaoAndroid.types';

export type {
  Atendida,
  EstadoBloqueio,
  EstadoChamada,
  NumeroGolpe,
  Regra,
  ResultadoLiberar,
  TipoGolpe,
} from './src/ProtecaoAndroid.types';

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
export const gravarExtras = (numeros: string[]): void => Nativo.gravarExtras(numeros);
// O Kotlin guarda e devolve os eventos como texto JSON.
export const eventosPendentes = (): Evento[] => {
  try {
    const lista: unknown = JSON.parse(Nativo.eventosPendentes());
    return Array.isArray(lista) ? (lista as Evento[]) : [];
  } catch {
    return [];
  }
};
export const confirmarEventos = (ids: string[]): void => Nativo.confirmarEventos(ids);
export const enfileirarEvento = (evento: Evento): void => Nativo.enfileirarEvento(JSON.stringify(evento));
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
