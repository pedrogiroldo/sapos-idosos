package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences

/** Decisões puras do discador (testáveis na JVM): o serviço só traduz `Call` para estes tipos. */

/** Que ligação do fluxo desconectou. */
enum class Papel { PRIMEIRA, CONFERENCIA, FILHA_QUEM_LIGOU, ASSISTENTE, OUTRA }

/** `DisconnectCause.code` reduzido: REMOTE, LOCAL, ou qualquer outro. */
enum class Causa { REMOTA, LOCAL, OUTRA }

sealed class Desconexao {
  object Ignorar : Desconexao()
  /** Parece a junção (IMS) desfazendo a perna original: decidir de novo daqui a pouco. */
  object Esperar : Desconexao()
  object QuemLigouSaiu : Desconexao()
  /** Quem ligou continua em outra perna; `avisarFalha` = a assistente caiu no meio da conversa. */
  data class MudarLinha(val avisarFalha: Boolean) : Desconexao()
}

/**
 * Regra de ouro: nunca desligar quem ligou por engano nosso. Se sobra uma perna viva que não é
 * da assistente, quem ligou ainda está lá. A guarda da junção só vale fora de COM_IDOSO, para causa
 * com cara de junção (motivo "MERGED", ou causa não REMOTA dentro da janela da junção).
 */
fun classificarDesconexao(
  estado: Estado,
  papel: Papel,
  causa: Causa,
  motivo: String?,
  emJuncao: Boolean,
  haPernaViva: Boolean,
): Desconexao {
  if (papel == Papel.ASSISTENTE || papel == Papel.OUTRA || estado == Estado.OCIOSA) return Desconexao.Ignorar
  val motivoJuncao = motivoDeJuncao(motivo)
  if (papel == Papel.FILHA_QUEM_LIGOU) {
    return if (motivoJuncao && estado != Estado.COM_IDOSO) Desconexao.Ignorar else Desconexao.QuemLigouSaiu
  }
  if (haPernaViva) {
    return Desconexao.MudarLinha(avisarFalha = estado == Estado.CONVERSANDO && papel == Papel.CONFERENCIA)
  }
  val pareceJuncao = estado != Estado.COM_IDOSO && (motivoJuncao || (emJuncao && causa != Causa.REMOTA))
  return if (pareceJuncao) Desconexao.Esperar else Desconexao.QuemLigouSaiu
}

/** Motivo de desconexão com cara de junção (IMS: "IMS_MERGED_SUCCESSFULLY"). */
fun motivoDeJuncao(motivo: String?): Boolean = motivo?.contains("MERGED", ignoreCase = true) == true

enum class AoSumirALinha { PARAR_E_LEMBRAR, CONTINUAR }

/**
 * Em OCIOSA, durante a campainha fingida da queda segura, a linha de quem ligou sumiu. Por junção
 * tardia (a conferência chega logo depois): continua tocando, com o limite de 30 s. Senão: para e
 * lembra que a queda quis tocar, para tocar de novo se uma conferência ainda surgir.
 */
fun aoSumirALinhaNaCampainha(motivo: String?): AoSumirALinha =
  if (motivoDeJuncao(motivo)) AoSumirALinha.CONTINUAR else AoSumirALinha.PARAR_E_LEMBRAR

/** Recusar só cala a campainha se a recusada é a que está tocando, não durante a campainha fingida do fluxo. */
fun pararCampainhaAoRecusar(recusadaTocando: Boolean, fingindoTocar: Boolean): Boolean =
  recusadaTocando && !fingindoTocar

sealed class ReacaoFalha {
  /** Manda o evento de queda segura e descarta os comandos restantes. */
  data class Enviar(val evento: Evento) : ReacaoFalha()
  /** Já tocando o resumo: garante o toque e a tela de cuidado. */
  object TocarComCuidado : ReacaoFalha()
  /** Fora da fase da assistente: só registra e segue com os outros comandos. */
  object Seguir : ReacaoFalha()
}

/** Exceção ao executar um comando: a queda segura depende do estado em que a máquina ficou. */
fun reagirAFalha(estado: Estado): ReacaoFalha = when (estado) {
  Estado.PEDINDO -> ReacaoFalha.Enviar(Evento.ApiFalhou)
  Estado.AGUARDANDO_ASSISTENTE -> ReacaoFalha.Enviar(Evento.NaoMesclou)
  Estado.CONVERSANDO -> ReacaoFalha.Enviar(Evento.ConsultaFalhou)
  Estado.TOCANDO_RESUMO -> ReacaoFalha.TocarComCuidado
  Estado.OCIOSA, Estado.COM_IDOSO -> ReacaoFalha.Seguir
}

/** Uma ligação vista pelas regras. `excluida` = perna da assistente ou ligação alheia ao fluxo. */
data class Perna<T>(val chave: T, val viva: Boolean, val excluida: Boolean, val temPai: Boolean)

/** A primeira perna viva (na ordem dada) que pode ser a de quem ligou; filhas contam pelo pai. */
fun <T> linhaDeQuemLigou(pernas: List<Perna<T>>, ignorar: T? = null): T? =
  pernas.firstOrNull { it.viva && !it.excluida && !it.temPai && it.chave != ignorar }?.chave

/**
 * A ligação em que o idoso tocou "Atender"/"Recusar" é a de quem ligou no fluxo: uma perna do fluxo
 * ou a linha atual (que pode ser uma conferência que surgiu depois da queda segura).
 */
fun ehLinhaDoFluxo(ehDoFluxo: Boolean, ehLinha: Boolean): Boolean = ehDoFluxo || ehLinha

// ---- Modo "ligar": o celular liga para o número da assistente e junta com quem ligou ----

/** O que discar para a assistente: o número de discagem (pode ter 00 + operadora), senão o da assistente. */
fun numeroParaDiscar(numeroDiscagem: String?, numeroAssistente: String?): String? =
  numeroDiscagem?.takeIf { it.isNotBlank() } ?: numeroAssistente?.takeIf { it.isNotBlank() }

/**
 * A ligação é com a assistente: o número de onde ela liga ou o que o celular disca. Discado com
 * 00 + operadora (internacional), compara pelos 10 últimos dígitos.
 */
fun ehNumeroDaAssistente(numero: String?, numeroAssistente: String?, numeroDiscagem: String?): Boolean =
  listOfNotNull(numeroAssistente, numeroDiscagem).any { alvo ->
    Numero.mesmoNumero(numero, alvo) || mesmosUltimosDezCom00(numero, alvo)
  }

private fun mesmosUltimosDezCom00(a: String?, b: String?): Boolean {
  val da = a?.filter { it.isDigit() } ?: return false
  val db = b?.filter { it.isDigit() } ?: return false
  if (!da.startsWith("00") && !db.startsWith("00")) return false
  if (da.length < 10 || db.length < 10) return false
  return da.takeLast(10) == db.takeLast(10)
}

/** Ligação de saída que é a perna da assistente: só enquanto o fluxo pede ou aguarda a assistente. */
fun ehSaidaDaAssistente(estado: Estado, numero: String?, numeroAssistente: String?, numeroDiscagem: String?): Boolean =
  (estado == Estado.PEDINDO || estado == Estado.AGUARDANDO_ASSISTENTE) &&
    ehNumeroDaAssistente(numero, numeroAssistente, numeroDiscagem)

/**
 * A ligação que o celular fez para a assistente caiu (ou falhou) antes de juntar: queda segura já,
 * sem esperar o tempo-limite. Durante a junção, ou com motivo de junção, é a operadora mexendo nas pernas.
 */
fun saidaDaAssistenteCaiu(estado: Estado, emJuncao: Boolean, motivo: String?): Boolean =
  estado == Estado.AGUARDANDO_ASSISTENTE && !emJuncao && !motivoDeJuncao(motivo)

enum class AcaoDiscagem { ESPERAR, LIGAR }

/** Quanto esperar, com a primeira ACTIVE, que o Android declare que ela pode ficar em espera. */
const val ESPERA_CAPACIDADE_HOLD_MS = 2_000L

/**
 * Modo "ligar", com a primeira já ACTIVE: liga assim que ela puder ficar em espera. No IMS (A55/Claro)
 * a capacidade chega centenas de ms depois do ACTIVE; sem ela em [ESPERA_CAPACIDADE_HOLD_MS], liga
 * mesmo assim (o Telecom põe a ativa em espera ao fazer a nova ligação). `esperouMs` conta do ACTIVE.
 */
fun deveLigarParaAssistente(temCapacidadeDeEspera: Boolean, esperouMs: Long): AcaoDiscagem =
  if (temCapacidadeDeEspera || esperouMs >= ESPERA_CAPACIDADE_HOLD_MS) AcaoDiscagem.LIGAR else AcaoDiscagem.ESPERAR

/**
 * Queda segura com toque fingido numa linha que já atendemos: o microfone (e a rota e o volume)
 * só voltam quando o idoso tocar "Atender"; antes disso quem ligou não pode ouvi-lo nem ele a quem ligou.
 */
fun abrirMicrofoneAgora(linhaJaAtendida: Boolean, vaiTocarFingido: Boolean): Boolean =
  !(linhaJaAtendida && vaiTocarFingido)

/** Como uma ligação comum aparece: com campainha e/ou com tela cheia. */
data class ToqueComum(val tocar: Boolean, val telaCheia: Boolean)

/**
 * Ligação comum (fora do fluxo da assistente). O pedido de silêncio do Android só vale se não fomos
 * nós que silenciamos para a assistente (o fluxo não começou: a ligação precisa tocar) e se a
 * classificação não falhou (na dúvida, toca). Com outra ligação em curso não há campainha por cima
 * da conversa, mas a tela/notificação aparece.
 */
fun toqueComum(silencioPedido: Boolean, silenciadaPorNos: Boolean, outrasVivas: Boolean, falhou: Boolean): ToqueComum {
  val respeitarSilencio = silencioPedido && !silenciadaPorNos && !falhou
  return ToqueComum(tocar = !respeitarSilencio && !outrasVivas, telaCheia = !respeitarSilencio)
}

/**
 * Volume da ligação de antes do silêncio, em disco: se o processo morrer com o volume no mínimo
 * (o InCallService divide o processo com o React Native), o próximo início devolve o volume.
 */
class GuardaVolume(private val prefs: SharedPreferences) {
  /** Guarda só se não houver um pendente: o original do idoso nunca é trocado pelo mínimo. */
  fun guardar(volume: Int, rota: Int?) {
    if (pendente() != null) return
    val editor = prefs.edit().putInt(CHAVE_VOLUME, volume)
    if (rota != null) editor.putInt(CHAVE_ROTA, rota) else editor.remove(CHAVE_ROTA)
    editor.commit()
  }

  fun pendente(): Int? = if (prefs.contains(CHAVE_VOLUME)) prefs.getInt(CHAVE_VOLUME, 0) else null

  fun rota(): Int? = if (prefs.contains(CHAVE_ROTA)) prefs.getInt(CHAVE_ROTA, 0) else null

  /**
   * O volume a devolver de um silêncio que não terminou (processo morreu, ligação acabou antes):
   * só se o volume atual ainda está no mínimo; se o idoso já mexeu, vale o dele.
   */
  fun aRestaurar(atual: Int, minimo: Int): Int? {
    val volume = pendente() ?: return null
    return if (atual <= minimo) volume else null
  }

  fun limpar() {
    prefs.edit().remove(CHAVE_VOLUME).remove(CHAVE_ROTA).commit()
  }

  companion object {
    private const val ARQUIVO = "protecao_audio"

    /**
     * O volume é por saída: só dá para confiar que voltou (e tirar o pendente do disco) se foi
     * gravado no fone do aparelho, onde foi abaixado, com uma ligação ainda viva.
     */
    fun podeLimparAoRestaurar(rotaFone: Boolean, haLigacaoViva: Boolean): Boolean = rotaFone && haLigacaoViva
    private const val CHAVE_VOLUME = "volume_anterior"
    private const val CHAVE_ROTA = "rota_anterior"

    fun abrir(context: Context) = GuardaVolume(context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE))
  }
}
