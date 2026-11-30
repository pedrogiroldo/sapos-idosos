package com.saposidosos.protecao

import android.os.Build
import android.os.Handler
import android.os.SystemClock
import android.telecom.Call

/** Estado da ligação; `Call.getState()` ficou obsoleto no API 31 em favor de `details.state`. */
fun estadoDe(call: Call): Int =
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) call.details.state else @Suppress("DEPRECATION") call.state

/**
 * Junta a ligação de quem ligou com a da assistente na conferência da operadora.
 *
 * A documentação do Android não diz como a conferência GSM/IMS aparece, então isto é defensivo e
 * registra tudo: espera a ligação da assistente ficar ativa (até 3 s), loga estado, capacidades e
 * `conferenceableCalls` de cada uma, tenta `conference()`, e 1,5 s depois, se nada surgiu,
 * `mergeConference()` em quem tiver a capacidade. Termina com sucesso quando [juntou] (ver lá);
 * sem isso em 5 s após a primeira tentativa, termina com falha. Só na main thread.
 */
class Juncao(
  private val principal: Handler,
  private val log: (String) -> Unit,
  private val aoTerminar: (juntou: Boolean) -> Unit,
) {
  private var primeira: Call? = null
  private var assistente: Call? = null
  private var todas: () -> List<Call> = { emptyList() }
  private var inicioMs = 0L
  var ativa = false
    private set

  private val esperarAtiva = object : Runnable {
    override fun run() = protegido {
      val segunda = assistente ?: return@protegido
      if (estadoDe(segunda) == Call.STATE_ACTIVE || decorrido() >= ESPERA_ATIVA_MS) {
        tentarConferencia()
      } else {
        principal.postDelayed(this, PASSO_MS)
      }
    }
  }
  private val tentarMesclar = Runnable { protegido { mesclar() } }
  private val desistir = Runnable {
    protegido {
      // Se no prazo existe uma conferência viva, a junção aconteceu de um jeito que não reconhecemos:
      // tratar como juntada; senão a queda segura deixaria essa conferência escondida.
      if (conferenciaViva() != null) {
        terminar(true, "conferência viva no prazo")
      } else {
        terminar(false, "sem conferência em ${TEMPO_LIMITE_MS} ms")
      }
    }
  }

  fun iniciar(primeira: Call, assistente: Call, todas: () -> List<Call>) {
    cancelar()
    this.primeira = primeira
    this.assistente = assistente
    this.todas = todas
    inicioMs = SystemClock.elapsedRealtime()
    ativa = true
    log("junção: início")
    registrar("antes")
    esperarAtiva.run()
  }

  /** O serviço chama a cada mudança em qualquer ligação. */
  fun verificar() {
    if (!ativa) return
    val motivo = juntou() ?: return
    terminar(true, motivo)
  }

  fun cancelar() {
    ativa = false
    principal.removeCallbacks(esperarAtiva)
    principal.removeCallbacks(tentarMesclar)
    principal.removeCallbacks(desistir)
  }

  private fun tentarConferencia() {
    val p = primeira ?: return
    val a = assistente ?: return
    registrar("tentando conference()")
    when {
      p.conferenceableCalls.contains(a) -> {
        log("junção: primeira.conference(assistente)")
        p.conference(a)
      }
      a.conferenceableCalls.contains(p) -> {
        log("junção: assistente.conference(primeira)")
        a.conference(p)
      }
      else -> {
        log("junção: nenhuma lista a outra como conferenciável; tentando primeira.conference(assistente) assim mesmo")
        p.conference(a)
      }
    }
    principal.postDelayed(tentarMesclar, ESPERA_MESCLAR_MS)
    principal.postDelayed(desistir, TEMPO_LIMITE_MS)
    verificar()
  }

  private fun mesclar() {
    if (!ativa) return
    registrar("conference() sem efeito em ${ESPERA_MESCLAR_MS} ms")
    val candidatas = todas().filter { it.details.can(Call.Details.CAPABILITY_MERGE_CONFERENCE) }
    if (candidatas.isEmpty()) log("junção: nenhuma ligação com CAPABILITY_MERGE_CONFERENCE")
    for (chamada in candidatas) {
      log("junção: mergeConference() em ${rotulo(chamada)}")
      chamada.mergeConference()
    }
  }

  /**
   * Devolve o motivo se a conferência existe: (1) alguma ligação com 2+ filhas; (2) as duas têm o
   * mesmo pai; (3) surgiu uma ligação de conferência e as duas originais acabaram (IMS: as pernas
   * originais desconectam com "IMS_MERGED_SUCCESSFULLY" e a operadora pode não informar filhas).
   */
  private fun juntou(): String? {
    val p = primeira ?: return null
    val a = assistente ?: return null
    val ligacoes = todas()
    ligacoes.firstOrNull { it.children.size >= 2 }?.let { return "conferência com ${it.children.size} filhas" }
    if (p.parent != null && p.parent == a.parent) return "as duas com o mesmo pai"
    val conferencia = conferenciaViva()
    val originaisAcabaram = estadoDe(p) == Call.STATE_DISCONNECTED && estadoDe(a) == Call.STATE_DISCONNECTED
    if (conferencia != null && originaisAcabaram) return "conferência nova e pernas originais encerradas"
    return null
  }

  private fun conferenciaViva(): Call? = todas().firstOrNull {
    it != primeira && it != assistente && estadoDe(it) != Call.STATE_DISCONNECTED &&
      it.details.hasProperty(Call.Details.PROPERTY_CONFERENCE)
  }

  private fun terminar(ok: Boolean, motivo: String) {
    if (!ativa) return
    registrar(if (ok) "juntou" else "não juntou")
    cancelar()
    log("junção: ${if (ok) "JUNTOU" else "NÃO JUNTOU"} em ${decorrido()} ms ($motivo)")
    aoTerminar(ok)
  }

  private fun registrar(momento: String) {
    log("junção [$momento] +${decorrido()} ms")
    for (chamada in todas()) {
      val detalhes = chamada.details
      log(
        "  ${rotulo(chamada)} estado=${nomeEstado(estadoDe(chamada))} " +
          "capacidades=${Call.Details.capabilitiesToString(detalhes.callCapabilities)} " +
          "propriedades=${Call.Details.propertiesToString(detalhes.callProperties)} " +
          "conferenciáveis=${chamada.conferenceableCalls.map { rotulo(it) }} " +
          "filhas=${chamada.children.size} pai=${chamada.parent?.let { rotulo(it) }} " +
          "desconexão=${detalhes.disconnectCause?.let { "${it.code}/${it.reason}" }}",
      )
    }
  }

  private fun rotulo(chamada: Call): String = when (chamada) {
    primeira -> "primeira"
    assistente -> "assistente"
    else -> "outra#${System.identityHashCode(chamada).toString(16)}"
  }

  private fun decorrido() = SystemClock.elapsedRealtime() - inicioMs

  private inline fun protegido(bloco: () -> Unit) {
    try {
      bloco()
    } catch (e: Exception) {
      log("junção: exceção ${e.javaClass.simpleName}: ${e.message}")
      terminar(false, "exceção")
    }
  }

  companion object {
    private const val PASSO_MS = 250L
    private const val ESPERA_ATIVA_MS = 3_000L
    private const val ESPERA_MESCLAR_MS = 1_500L
    private const val TEMPO_LIMITE_MS = 5_000L

    fun nomeEstado(estado: Int): String = when (estado) {
      Call.STATE_NEW -> "NEW"
      Call.STATE_RINGING -> "RINGING"
      Call.STATE_DIALING -> "DIALING"
      Call.STATE_ACTIVE -> "ACTIVE"
      Call.STATE_HOLDING -> "HOLDING"
      Call.STATE_DISCONNECTED -> "DISCONNECTED"
      Call.STATE_CONNECTING -> "CONNECTING"
      Call.STATE_DISCONNECTING -> "DISCONNECTING"
      Call.STATE_SELECT_PHONE_ACCOUNT -> "SELECT_PHONE_ACCOUNT"
      Call.STATE_PULLING_CALL -> "PULLING_CALL"
      Call.STATE_AUDIO_PROCESSING -> "AUDIO_PROCESSING"
      Call.STATE_SIMULATED_RINGING -> "SIMULATED_RINGING"
      else -> estado.toString()
    }
  }
}
