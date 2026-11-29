package com.saposidosos.protecao

import android.os.Handler
import android.os.Looper
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.InCallService
import android.telecom.VideoProfile
import android.util.Log
import java.util.concurrent.Executors

/** O que a tela de chamada (JS) mostra. */
data class EstadoChamada(
  val ativa: Boolean,
  val recebendo: Boolean,
  val numero: String?,
  val mudo: Boolean,
  val vivaVoz: Boolean,
  val cuidado: Boolean,
) {
  companion object {
    val NENHUMA = EstadoChamada(false, false, null, false, false, false)
  }
}

/**
 * Discador padrão (InCallService com interface e toque próprios). Ligações comuns: toca a
 * [Campainha] e abre `saposidosos://chamada`. O desconhecido que a triagem marcou vai para o
 * [FluxoAssistente], que esconde a ligação do idoso até a assistente decidir.
 *
 * Operações em [Call] só na main thread. Logcat: `adb logcat -s ServicoChamadas`.
 */
class ServicoChamadas : InCallService() {
  private val principal = Handler(Looper.getMainLooper())
  private val rede = Executors.newSingleThreadExecutor()
  private val diario = Diario()
  private val chamadas = mutableListOf<Call>()
  private val ocultas = mutableSetOf<Call>() // ligações que o idoso não vê (fase da assistente, encerrando)
  private lateinit var campainha: Campainha
  private lateinit var fluxo: FluxoAssistente
  private lateinit var telaBloqueada: TelaBloqueada
  private lateinit var teste: TesteConferencia

  private val retorno = object : Call.Callback() {
    override fun onStateChanged(call: Call, state: Int) = aoMudarEstado(call, state)
    override fun onChildrenChanged(call: Call, children: List<Call>) = mudou()
    override fun onParentChanged(call: Call, parent: Call?) = mudou()
    override fun onConferenceableCallsChanged(call: Call, calls: List<Call>) = mudou()
    override fun onDetailsChanged(call: Call, details: Call.Details) = mudou()
  }

  override fun onCreate() {
    super.onCreate()
    campainha = Campainha(this)
    fluxo = FluxoAssistente(this, principal, rede, campainha, diario, { chamadas.toList() }, ocultas, ::mudou)
    telaBloqueada = TelaBloqueada(application).also { it.registrar() }
    teste = TesteConferencia(this, principal, { chamadas.toList() }, ocultas, ::mudou).also { TesteConferencia.registrar(it) }
    atual = this
    // Processo novo: um volume que o anterior deixou no mínimo volta (só com ligação no fone de ouvido).
    fluxo.restaurarPendente()
  }

  override fun onDestroy() {
    atual = null
    teste.aoEncerrarServico() // antes de limpar a fila: o que ele posta morre junto
    principal.removeCallbacksAndMessages(null)
    fluxo.encerrar()
    campainha.parar()
    rede.shutdown() // deixa terminar os avisos já enfileirados
    telaBloqueada.desregistrar()
    TelaChamada.cancelar(this)
    publicar(EstadoChamada.NENHUMA)
    super.onDestroy()
  }

  override fun onCallAdded(call: Call) {
    chamadas += call
    call.registerCallback(retorno, principal)
    diario.log("ligação adicionada: ${Juncao.nomeEstado(estadoDe(call))} ${Diario.mascarar(FluxoAssistente.numeroBruto(call))}")
    try {
      val estado = estadoDe(call)
      when {
        // Teste de conferência da instalação: as ligações dele nunca chegam ao fluxo nem à tela.
        teste.aoAdicionar(call) -> Unit
        call.details.hasProperty(Call.Details.PROPERTY_CONFERENCE) -> fluxo.aoAdicionarConferencia(call)
        estado == Call.STATE_RINGING -> classificarRecebida(call)
        // Modo "ligar": a ligação que o próprio celular fez para a assistente (escondida).
        estado in DISCANDO && fluxo.aoAdicionarSaida(call) -> Unit
        // Uma ligação que o idoso está fazendo nunca é adotada pelo fluxo.
        estado !in DISCANDO && fluxo.aoAdicionarDuranteFluxo(call) -> Unit
        estado in DISCANDO -> TelaChamada.abrirDireto(this, TelaChamada.linkChamada()) // ligação feita pelo idoso
        else -> {
          // Ativa ou em espera ao (re)ligar o serviço: o processo anterior pode ter morrido no meio do fluxo.
          fluxo.restaurarPendente(desmutar = true)
          TelaChamada.mostrar(this, TelaChamada.linkChamada(), "Ligação em andamento", "Toque para voltar à ligação.", false)
        }
      }
    } catch (e: Exception) {
      // Na dúvida, a ligação aparece e toca como qualquer outra, mesmo silenciada pela triagem.
      diario.log("falha ao classificar: ${e.javaClass.simpleName}: ${e.message}")
      protegido("tocar após falha") {
        if (estadoDe(call) == Call.STATE_RINGING && call !in ocultas) tocarComum(call, outrasVivas(call), falhou = true)
      }
    }
    mudou()
  }

  override fun onCallRemoved(call: Call) {
    call.unregisterCallback(retorno)
    chamadas -= call
    ocultas -= call
    teste.aoRemover(call)
    fluxo.aoRemover(call)
    FilaAssistente.esquecerSilenciada(Numero.normalizar(FluxoAssistente.numeroBruto(call)))
    if (chamadas.isEmpty()) {
      campainha.parar()
      fluxo.aoAcabarTudo()
      TelaChamada.cancelar(this)
    }
    mudou()
  }

  @Deprecated("Obsoleto no API 34; continua sendo chamado e cobre o API 29+.")
  override fun onCallAudioStateChanged(audioState: CallAudioState?) {
    // Durante o teste o silêncio é dele; o fluxo não devolve o volume pendente no meio.
    if (!teste.aoMudarAudio()) fluxo.aoMudarAudio()
    mudou()
  }

  override fun onBringToForeground(showDialpad: Boolean) {
    if (foco() != null) TelaChamada.abrirDireto(this, TelaChamada.linkChamada())
  }

  private fun classificarRecebida(call: Call) {
    val bruto = FluxoAssistente.numeroBruto(call)
    val numero = Numero.normalizar(bruto)
    val base = TriagemService.base(this)
    if (Numero.mesmoNumero(base.numeroAssistente, bruto)) return fluxo.chegouAssistente(call)
    // Com o teste de conferência em curso a assistente não entra: a ligação toca como comum.
    if (teste.ocupado) {
      FilaAssistente.consumir(numero)
      return tocarComum(call, outrasVivas(call), falhou = false)
    }
    if (fluxo.emFluxo) {
      FilaAssistente.consumir(numero)
      return fluxo.chegouOutra(call)
    }
    val outras = outrasVivas(call)
    // Com outra ligação em curso a assistente não entra: atender mudo poria a outra em espera.
    if (FilaAssistente.consumir(numero) && !outras && fluxo.estado == Estado.OCIOSA) {
      return fluxo.iniciar(call, numero, base.contaDeTeste, base.modoLigar)
    }
    fluxo.restaurarPendente()
    tocarComum(call, outras, falhou = false)
  }

  // As ligações do teste (escondidas, sendo desligadas) não calam a campainha de uma ligação de verdade.
  private fun outrasVivas(call: Call) =
    chamadas.any { it != call && !teste.ehDoTeste(it) && estadoDe(it) != Call.STATE_DISCONNECTED }

  /**
   * C1: se fomos nós que silenciamos para a assistente e o fluxo não começou, o pedido de silêncio
   * do Android não vale: toca com tela cheia (ver [toqueComum]).
   */
  private fun tocarComum(call: Call, outrasVivas: Boolean, falhou: Boolean) {
    val silencioPedido = call.details.extras?.getBoolean(Call.EXTRA_SILENT_RINGING_REQUESTED) == true
    val nossa = FilaAssistente.silenciadaPorNos(Numero.normalizar(FluxoAssistente.numeroBruto(call)))
    val toque = toqueComum(silencioPedido, nossa, outrasVivas, falhou)
    diario.log(
      "ligação comum (silêncio pedido=$silencioPedido, silenciada por nós=$nossa, outras=$outrasVivas, " +
        "falhou=$falhou): tocar=${toque.tocar} tela cheia=${toque.telaCheia}",
    )
    if (toque.tocar) campainha.tocar()
    TelaChamada.mostrar(this, TelaChamada.linkChamada(), "Ligação", "Toque para ver quem é.", toque.telaCheia)
  }

  private fun aoMudarEstado(call: Call, estado: Int) {
    diario.log("${rotulo(call)} -> ${Juncao.nomeEstado(estado)}")
    if (estado == Call.STATE_DISCONNECTED) {
      val causa = call.details.disconnectCause
      diario.log("${rotulo(call)} desconectou: ${causa?.code}/${causa?.reason}")
    }
    if (teste.ehDoTeste(call)) teste.aoMudarEstado(call, estado) else fluxo.aoMudarEstado(call, estado)
    if (estado != Call.STATE_RINGING && !fluxo.fingindoTocar && fluxo.estado != Estado.TOCANDO_RESUMO &&
      chamadas.none { it !in ocultas && estadoDe(it) == Call.STATE_RINGING }
    ) {
      campainha.parar()
    }
    mudou()
  }

  // ---- Ações da tela (JS) ----

  fun atender() {
    val chamada = foco()
    if (fluxo.atender(chamada)) return mudou()
    chamada ?: return
    campainha.parar()
    if (estadoDe(chamada) == Call.STATE_RINGING) chamada.answer(VideoProfile.STATE_AUDIO_ONLY)
    mudou()
  }

  fun recusar() {
    val chamada = foco()
    if (fluxo.recusar(chamada)) return
    chamada ?: return
    val tocando = estadoDe(chamada) == Call.STATE_RINGING
    if (pararCampainhaAoRecusar(tocando, fluxo.fingindoTocar)) campainha.parar()
    if (tocando) chamada.reject(false, null) else chamada.disconnect()
  }

  fun desligar() = recusar()

  fun alternarMudo() {
    if (fluxo.audioSilenciado) return
    setMuted(!(audio()?.isMuted ?: false))
  }

  @Suppress("DEPRECATION") // setAudioRoute: ver SilencioAssistente.rotear
  fun alternarVivaVoz() {
    if (fluxo.audioSilenciado) return
    val noViva = audio()?.route == CallAudioState.ROUTE_SPEAKER
    setAudioRoute(if (noViva) CallAudioState.ROUTE_WIRED_OR_EARPIECE else CallAudioState.ROUTE_SPEAKER)
  }

  fun enviarTecla(digito: Char) {
    val chamada = foco() ?: return
    chamada.playDtmfTone(digito)
    principal.postDelayed({ runCatching { chamada.stopDtmfTone() } }, DURACAO_TECLA_MS)
  }

  // ---- Estado para a tela ----

  private fun foco(): Call? {
    if (fluxo.silencioso) return null
    val vivas = chamadas.filter { estadoDe(it) != Call.STATE_DISCONNECTED && it !in ocultas && it.parent == null }
    return vivas.firstOrNull { estadoDe(it) == Call.STATE_RINGING } ?: vivas.firstOrNull()
  }

  private fun mudou() {
    teste.verificar()
    fluxo.verificarJuncao()
    val chamada = foco()
    // Por cima do bloqueio só enquanto há uma ligação visível para o idoso.
    telaBloqueada.definir(chamada != null)
    if (chamada == null) {
      TelaChamada.esconderSeVisivel(this)
      return publicar(EstadoChamada.NENHUMA)
    }
    val doFluxo = fluxo.ehDoFluxo(chamada)
    val audio = audio()
    val recebendo = estadoDe(chamada) == Call.STATE_RINGING ||
      (doFluxo && (fluxo.fingindoTocar || fluxo.estado == Estado.TOCANDO_RESUMO))
    // Atendida (pela tela ou pela notificação): os botões Atender/Recusar saem da notificação.
    if (!recebendo) TelaChamada.emAndamento(this)
    publicar(
      EstadoChamada(
        ativa = true,
        recebendo = recebendo,
        numero = if (doFluxo) fluxo.numero else FluxoAssistente.numeroBruto(chamada)?.let { Numero.normalizar(it) ?: it },
        mudo = audio?.isMuted ?: false,
        vivaVoz = audio?.route == CallAudioState.ROUTE_SPEAKER,
        cuidado = doFluxo && fluxo.cuidado,
      ),
    )
  }

  private fun publicar(estado: EstadoChamada) {
    if (estado == ultimoEstado) return
    ultimoEstado = estado
    try {
      ouvinte?.invoke(estado)
    } catch (e: Exception) {
      Log.w(Diario.TAG, "Falha ao avisar a tela", e)
    }
  }

  // callAudioState está obsoleto no API 34 (onCallEndpointChanged/onMuteStateChanged); segue válido e cobre o 29+.
  @Suppress("DEPRECATION")
  private fun audio(): CallAudioState? = callAudioState

  private inline fun protegido(oQue: String, bloco: () -> Unit) {
    try {
      bloco()
    } catch (e: Exception) {
      diario.log("falha ao $oQue: ${e.javaClass.simpleName}: ${e.message}")
    }
  }

  private fun rotulo(call: Call): String =
    fluxo.rotulo(call) ?: "ligação#${System.identityHashCode(call).toString(16)}"

  companion object {
    private const val DURACAO_TECLA_MS = 250L
    private val DISCANDO = setOf(Call.STATE_DIALING, Call.STATE_CONNECTING, Call.STATE_SELECT_PHONE_ACCOUNT, Call.STATE_NEW)

    @Volatile private var atual: ServicoChamadas? = null
    @Volatile var ouvinte: ((EstadoChamada) -> Unit)? = null
    @Volatile var ultimoEstado: EstadoChamada = EstadoChamada.NENHUMA
      private set

    /** Há ligação viva ou o fluxo da assistente não está ocioso (o teste de conferência não começa). Main thread. */
    fun ocupado(): Boolean {
      val servico = atual ?: return false
      return servico.fluxo.estado != Estado.OCIOSA ||
        servico.chamadas.any { estadoDe(it) != Call.STATE_DISCONNECTED }
    }

    /** Executa uma ação da tela na main thread, se o serviço estiver ligado (há ligação). */
    fun executar(acao: ServicoChamadas.() -> Unit) {
      val servico = atual ?: return
      servico.principal.post {
        try {
          servico.acao()
        } catch (e: Exception) {
          Log.w(Diario.TAG, "Falha na ação da tela", e)
        }
      }
    }
  }
}
