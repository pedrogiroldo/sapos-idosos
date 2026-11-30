// O alerta de ligação abre `saposidosos://alerta-ligacao?numero=<E.164>&tipo=<TipoGolpe>&evento=<id>`.
// A ligação aparece na ChamadaActivity (nativa), alimentada pelo ServicoChamadas; estadoChamada/aoMudarChamada seguem para quem quiser ler.
import type { Evento } from '@sapos/contratos';
import type { ResultadoVerificacao } from '@sapos/regras';

import Nativo from './src/ProtecaoAndroidModule';
import type { Alarme, Atendida, Contato, DadosMoveis, EstadoBloqueio, EstadoChamada, EstadoTrava, EstadoVigia, NumeroGolpe, RedeWifi, Regra, ResultadoDestravar, ResultadoLiberar, ResultadoSalvar, TipoGolpe } from './src/ProtecaoAndroid.types';

export type { Alarme, Atendida, Contato, DadosMoveis, EstadoBloqueio, EstadoChamada, EstadoTrava, EstadoVigia, NumeroGolpe, RedeWifi, Regra, Repeticao, ResultadoDestravar, ResultadoLiberar, ResultadoSalvar, TipoGolpe } from './src/ProtecaoAndroid.types';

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
export const contatos = (): Contato[] => Nativo.contatos();
export const gravarContatos = (lista: Contato[]): boolean => Nativo.gravarContatos(lista);
export const lanternaDisponivel = (): boolean => Nativo.lanternaDisponivel();
export const definirLanterna = (acesa: boolean): boolean => Nativo.definirLanterna(acesa);
export const nivelSinal = (): number => Nativo.nivelSinal();
export const alarmes = (): Alarme[] => Nativo.alarmes();
export const gravarAlarmes = (lista: Alarme[]): boolean => Nativo.gravarAlarmes(lista);
export const podeAgendarAlarmes = (): boolean => Nativo.podeAgendarAlarmes();
export const pararAlarme = (): void => Nativo.pararAlarme();
export const adiarAlarme = (): void => Nativo.adiarAlarme();
export const mostrarSobreBloqueio = (mostrar: boolean): Promise<void> => Nativo.mostrarSobreBloqueio(mostrar);
export const procurarRedes = (): Promise<RedeWifi[]> => Nativo.procurarRedes();
export const salvarRede = (nome: string, senha: string | null): Promise<ResultadoSalvar> =>
  Nativo.salvarRede(nome, senha);
export const redeAtual = (): string | null => Nativo.redeAtual();
// Internet do chip: o app só lê o estado; ligar e desligar é na janelinha "Internet" do Android.
export const dadosMoveis = (): DadosMoveis | null => Nativo.dadosMoveis();
export const abrirInternetDoChip = (): Promise<boolean> => Nativo.abrirInternetDoChip();
export const explicouSalvarRede = (): boolean => Nativo.explicouSalvarRede();
export const marcarExplicouSalvarRede = (): void => Nativo.marcarExplicouSalvarRede();
// Vigia: prende o celular nas telas do app (não confundir com o bloqueio de mensagens, abaixo).
export const estadoVigia = (): EstadoVigia => Nativo.estadoVigia();
export const definirVigia = (ativo: boolean): void => Nativo.definirVigia(ativo);
/** Há notificação ativa do WhatsApp (sem ler nada dela). Sem o acesso às notificações, false. */
export const temMensagemWhatsapp = (): boolean => Nativo.temMensagemWhatsapp();
export const acessoNotificacoesLigado = (): boolean => Nativo.acessoNotificacoesLigado();
export const abrirAcessoNotificacoes = (): void => Nativo.abrirAcessoNotificacoes();
export const estadoTrava = (): EstadoTrava => Nativo.estadoTrava();
/** Abre a tela de bloqueio do Android, para escolher "Nenhum". */
export const abrirTravaDoAndroid = (): void => Nativo.abrirTravaDoAndroid();
export const abrirAcessibilidade = (): void => Nativo.abrirAcessibilidade();
export const abrirInfoDoApp = (): void => Nativo.abrirInfoDoApp();
export const restaurarCelular = (): void => Nativo.restaurarCelular();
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
// Código fixo de 4 dígitos para destravar: o celular guarda só o sal e o hash, nunca o código.
export const definirCodigoDestravar = (sal: string, hash: string): void => Nativo.definirCodigoDestravar(sal, hash);
export const conferirCodigoDestravar = (codigo: string): ResultadoDestravar => Nativo.conferirCodigoDestravar(codigo);
// Configuração do responsável: a chave (base32) só existe até o primeiro código confirmar.
export const gerarSegredoTotp = (): string => Nativo.gerarSegredoTotp();
export const confirmarTotp = (codigo: string): boolean => Nativo.confirmarTotp(codigo);

// Discador padrão e assistente.
// Papel de discador = papel de Telefone (um só pedido no Kotlin): os dois nomes valem.
export const temPapelDiscador = (): boolean => Nativo.ehTelefonePadrao();
export const pedirPapelDiscador = (): Promise<boolean> => Nativo.pedirPapelTelefone();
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
