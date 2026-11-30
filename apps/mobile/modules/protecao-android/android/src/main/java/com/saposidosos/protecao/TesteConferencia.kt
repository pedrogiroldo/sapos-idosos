package com.saposidosos.protecao

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.telecom.Call
import android.telecom.InCallService
import android.telecom.VideoProfile

/**
 * Teste de conferência da instalação. Por até 40 s, as ligações do número da assistente são do
 * teste: atendidas em silêncio ([SilencioAssistente]) e juntadas com a mesma [Juncao] do fluxo.
 * Termina com a conferência (passou), no prazo, numa falha ou quando chega qualquer outra ligação
 * (que segue tocando como uma ligação comum). No fim sempre devolve o áudio e desliga as ligações
 * do teste. As decisões estão em ProvaConferencia.kt.
 *
 * O pedido (prazo e resposta para o JS) vive no companion, porque o serviço só existe enquanto há
 * ligação; cada [ServicoChamadas] ligado cria uma instância que executa o teste nas ligações dele.
 * Tudo na main thread. Logcat: `adb logcat -s ServicoChamadas` (linhas "teste: ...").
 */
class TesteConferencia(
  private val servico: InCallService,
  private val principal: Handler,
  private val chamadas: () -> List<Call>,
  private val ocultas: MutableSet<Call>,
  private val mudou: () -> Unit,
) {
  private val silencio = SilencioAssistente(servico, GuardaVolume.abrir(servico), ::log)
  private val juncao = Juncao(principal, ::log) { juntou ->
    pedido?.prova?.juncaoTerminou(juntou)?.let { terminar(it, if (it) "juntou" else "não juntou") }
  }
  private val pernas = mutableListOf<Call>() // as duas ligações do teste e a conferência
  private val encerrando = mutableSetOf<Call>() // do teste, já sendo desligadas

  /** Teste rodando, ou ligações dele ainda vivas: a assistente não entra e outras ligações são comuns. */
  val ocupado: Boolean
    get() = pedido != null || (pernas + encerrando).any { estadoDe(it) != Call.STATE_DISCONNECTED }

  fun ehDoTeste(call: Call) = call in pernas || call in encerrando

  /** Devolve true se a ligação é do teste (o serviço não a classifica). */
  fun aoAdicionar(call: Call): Boolean {
    val p = pedido ?: return false
    return try {
      val estado = estadoDe(call)
      val chegada = chegadaNoTeste(
        tocando = estado == Call.STATE_RINGING,
        discando = estado in DISCANDO,
        daAssistente = Numero.mesmoNumero(p.numeroAssistente, FluxoAssistente.numeroBruto(call)),
      )
      when (p.prova.chegou(chegada)) {
        NoTeste.ATENDER -> {
          adotar(call)
          log("teste: ligação 1/2 da assistente; atendendo em silêncio")
          call.answer(VideoProfile.STATE_AUDIO_ONLY)
          silencio.silenciar()
          true
        }
        NoTeste.ATENDER_E_JUNTAR -> {
          adotar(call)
          val primeira = pernas.first()
          log(
            "teste: ligação 2/2 da assistente; atendendo em silêncio e juntando (primeira=" +
              "${Juncao.nomeEstado(estadoDe(primeira))} pode-ficar-em-espera=${primeira.details.can(Call.Details.CAPABILITY_HOLD)})",
          )
          call.answer(VideoProfile.STATE_AUDIO_ONLY)
          silencio.silenciar()
          // Só as ligações do teste: o mergeConference nunca alcança uma ligação de verdade.
          juncao.iniciar(primeira, call) { pernas.toList() }
          true
        }
        NoTeste.ADOTAR -> {
          adotar(call)
          log("teste: ligação de conferência surgiu (${Juncao.nomeEstado(estado)})")
          true
        }
        NoTeste.RECUSAR -> {
          ocultas += call
          encerrando += call
          log("teste: mais uma ligação da assistente; recusando")
          desligar(call)
          true
        }
        NoTeste.COMUM -> {
          log("teste: outra ligação (${chegada.name.lowercase()}) durante o teste; o teste para e ela segue normal")
          terminar(false, "outra ligação")
          false
        }
      }
    } catch (e: Exception) {
      log("teste: falha ao tratar ligação: ${e.javaClass.simpleName}: ${e.message}")
      p.prova.falhou()?.let { terminar(it, "exceção") }
      ehDoTeste(call)
    }
  }

  fun aoMudarEstado(call: Call, estado: Int) = protegido("tratar estado") {
    if (estado == Call.STATE_ACTIVE) silencio.aoMudarAudio(audio()) // o volume mínimo vale por saída
    if (estado == Call.STATE_DISCONNECTED && call in pernas) {
      val causa = call.details.disconnectCause
      log("teste: ligação do teste desconectou: ${causa?.code}/${causa?.reason}")
      pedido?.prova?.pernaCaiu()?.let { terminar(it, "ligação do teste caiu antes da segunda") }
    }
  }

  /** Devolve true enquanto o silêncio do teste vale: o serviço não deixa o fluxo mexer no volume. */
  fun aoMudarAudio(): Boolean {
    if (!silencio.ativo && pedido == null) return false
    protegido("refazer silêncio") { silencio.aoMudarAudio(audio()) }
    return true
  }

  fun verificar() = juncao.verificar()

  fun aoRemover(call: Call) {
    pernas -= call
    encerrando -= call
  }

  /** O serviço vai embora: sem ligações não há teste. */
  fun aoEncerrarServico() {
    if (pedido != null) terminar(false, "serviço encerrado")
    protegido("restaurar áudio") { silencio.restaurar(haLigacaoViva = false) }
    if (ligada === this) ligada = null
  }

  /** Fim do teste: o áudio volta antes de desligar (ainda na saída em que foi abaixado). */
  private fun limpar() {
    juncao.cancelar()
    val alvos = pernas.toList()
    pernas.clear()
    ocultas += alvos
    encerrando += alvos
    protegido("restaurar áudio") { silencio.restaurar(haLigacaoViva = chamadas().any { estadoDe(it) != Call.STATE_DISCONNECTED }) }
    val vivas = alvos.filter { estadoDe(it) != Call.STATE_DISCONNECTED }
    log("teste: desligando ${vivas.size} ligação(ões) do teste")
    for (chamada in vivas) protegido("desligar") { desligar(chamada) }
    principal.post(mudou)
  }

  private fun adotar(call: Call) {
    ocultas += call
    pernas += call
  }

  private fun desligar(chamada: Call) {
    if (estadoDe(chamada) == Call.STATE_RINGING) chamada.reject(false, null) else chamada.disconnect()
  }

  // callAudioState está obsoleto no API 34; segue válido e cobre o 29+ (ver SilencioAssistente).
  @Suppress("DEPRECATION")
  private fun audio() = servico.callAudioState

  private inline fun protegido(oQue: String, bloco: () -> Unit) {
    try {
      bloco()
    } catch (e: Exception) {
      log("teste: falha ao $oQue: ${e.javaClass.simpleName}: ${e.message}")
    }
  }

  /** O pedido do JS: número da assistente, a prova, o prazo e a resposta. */
  private class Pedido(
    val numeroAssistente: String,
    val prova: ProvaConferencia,
    val prazo: Runnable,
    val aoTerminar: (Boolean) -> Unit,
  )

  companion object {
    const val PRAZO_MS = 40_000L
    private val DISCANDO = setOf(Call.STATE_DIALING, Call.STATE_CONNECTING, Call.STATE_SELECT_PHONE_ACCOUNT, Call.STATE_NEW)
    private val main = Handler(Looper.getMainLooper())
    private val diario = Diario()
    private var pedido: Pedido? = null
    private var ligada: TesteConferencia? = null

    private fun log(mensagem: String) = diario.log(mensagem)

    val rodando: Boolean get() = pedido != null

    /** O serviço que acabou de ligar passa a executar o teste nas ligações dele. */
    fun registrar(instancia: TesteConferencia) {
      ligada = instancia
    }

    /**
     * Começa o teste e responde `aoTerminar` uma vez só (true se as duas ligações viraram uma
     * conferência). Sem número da assistente, com teste rodando ou com o serviço ocupado: false na hora.
     * Só na main thread.
     */
    fun iniciar(numeroAssistente: String?, servicoOcupado: Boolean, aoTerminar: (Boolean) -> Unit) {
      diario.inicioMs = SystemClock.elapsedRealtime()
      val motivo = motivoParaNaoTestar(numeroAssistente, rodando, servicoOcupado)
      if (motivo != null) {
        log("teste: não começou ($motivo)")
        aoTerminar(false)
        return
      }
      val prova = ProvaConferencia()
      val prazo = Runnable { prova.prazo()?.let { terminar(it, "prazo de $PRAZO_MS ms") } }
      pedido = Pedido(numeroAssistente!!, prova, prazo, aoTerminar)
      main.postDelayed(prazo, PRAZO_MS)
      log("teste: início; esperando duas ligações da assistente ${Diario.mascarar(numeroAssistente)} por $PRAZO_MS ms")
    }

    private fun terminar(passou: Boolean, motivo: String) {
      val p = pedido ?: return
      pedido = null
      main.removeCallbacks(p.prazo)
      log("teste: ${if (passou) "PASSOU" else "NÃO PASSOU"} ($motivo)")
      try {
        ligada?.limpar()
      } catch (e: Exception) {
        log("teste: falha ao encerrar: ${e.javaClass.simpleName}: ${e.message}")
      }
      try {
        p.aoTerminar(passou)
      } catch (e: Exception) {
        log("teste: falha ao responder: ${e.javaClass.simpleName}: ${e.message}")
      }
    }
  }
}
