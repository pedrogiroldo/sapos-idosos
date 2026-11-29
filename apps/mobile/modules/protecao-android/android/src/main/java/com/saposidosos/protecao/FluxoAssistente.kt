package com.saposidosos.protecao

import android.os.Handler
import android.os.SystemClock
import android.telecom.Call
import android.telecom.DisconnectCause
import android.telecom.InCallService
import android.telecom.VideoProfile
import android.util.Log
import java.util.concurrent.ExecutorService

/** Log do discador com o tempo desde o início da ligação assistida. Números só com 4 dígitos. */
class Diario {
  var inicioMs = SystemClock.elapsedRealtime()

  fun log(mensagem: String) {
    Log.i(TAG, "[+${SystemClock.elapsedRealtime() - inicioMs} ms] $mensagem")
  }

  companion object {
    const val TAG = "ServicoChamadas"

    fun mascarar(numero: String?): String =
      numero?.filter { it.isDigit() }?.takeLast(4)?.takeIf { it.isNotEmpty() }?.let { "…$it" } ?: "oculto"
  }
}

/**
 * A ligação assistida: alimenta a [MaquinaAssistente] com eventos e executa os [Comando]s dela
 * (atender mudo, pedir a assistente, juntar na conferência, tocar, mostrar o resumo...).
 *
 * Regra de ouro: antes de o idoso entrar na conversa, qualquer falha vira "toca + tela de cuidado".
 * Tudo na main thread; rede no executor [rede] ou na [ConsultaPeriodica].
 */
class FluxoAssistente(
  private val servico: InCallService,
  private val principal: Handler,
  private val rede: ExecutorService,
  private val campainha: Campainha,
  private val diario: Diario,
  private val chamadas: () -> List<Call>,
  private val ocultas: MutableSet<Call>,
  private val mudou: () -> Unit,
) {
  private val silencio = SilencioAssistente(servico, diario::log)
  private val juncao = Juncao(principal, diario::log) { juntou -> aoTerminarJuncao(juntou) }
  private val consulta = ConsultaPeriodica(::cliente, principal) { enviar(it) }
  private var maquina = MaquinaAssistente(false)

  private var primeira: Call? = null
  private var assistente: Call? = null
  private var assistentePendente: Call? = null
  private var outraPendente: Call? = null
  private var conferencia: Call? = null
  private var idChamada: String? = null
  private var pedido = 0
  private var mesclou = false
  private var teclasRestantes = 0
  private var decisaoGuardada: Evento.ChegouDecisao? = null // chegou antes de a junção terminar
  private val tempoEsgotou = Runnable { enviar(Evento.TempoEsgotou) }
  private val proximaTecla = Runnable { apertarTecla() }

  var numero: String? = null
    private set
  var cuidado = false
    private set
  var fingindoTocar = false // tocando para o idoso uma ligação já atendida em silêncio
    private set

  val estado: Estado get() = maquina.estado
  val emFluxo: Boolean get() = maquina.estado in FLUXO
  val silencioso: Boolean get() = maquina.estado in SILENCIOSOS
  val audioSilenciado: Boolean get() = silencio.ativo

  // ---- Entradas vindas do serviço ----

  fun iniciar(call: Call, numero: String?, contaDeTeste: Boolean) {
    maquina = MaquinaAssistente(contaDeTeste)
    diario.inicioMs = SystemClock.elapsedRealtime()
    primeira = call
    assistente = null
    assistentePendente = null
    conferencia = null
    idChamada = null
    decisaoGuardada = null
    this.numero = numero
    mesclou = false
    cuidado = false
    fingindoTocar = false
    ocultas += call
    diario.log("desconhecido ${Diario.mascarar(numero)} vai para a assistente (conta de teste=$contaDeTeste)")
    enviar(Evento.ChegouDesconhecida(numero))
  }

  /** Fica tocando em silêncio (sem toque nem tela) até a máquina decidir. */
  fun chegouAssistente(call: Call) {
    ocultas += call
    assistentePendente = call
    enviar(Evento.ChegouLigacaoAssistente)
  }

  fun chegouOutra(call: Call) {
    outraPendente = call
    enviar(Evento.ChegouOutraLigacao)
  }

  fun aoMudarEstado(call: Call, estado: Int) {
    // Ao ficar ativa o Android põe o áudio em modo ligação; o volume mínimo vale por saída, então refaz.
    if (estado == Call.STATE_ACTIVE) protegido("refazer silêncio") { silencio.aoMudarAudio(audio()) }
    if (estado == Call.STATE_DISCONNECTED) aoDesconectar(call)
  }

  fun aoMudarAudio() = protegido("refazer silêncio") { silencio.aoMudarAudio(audio()) }

  fun aoAdicionarConferencia(call: Call) {
    if (emFluxo) ocultas += call
  }

  fun aoRemover(call: Call) {
    if (assistentePendente == call) assistentePendente = null
    if (outraPendente == call) outraPendente = null
  }

  fun verificarJuncao() = juncao.verificar()

  /** Sem nenhuma ligação: devolve o áudio e para o toque fingido. */
  fun aoAcabarTudo() {
    fingindoTocar = false
    protegido("restaurar áudio") { silencio.restaurar() }
  }

  fun encerrar() {
    principal.removeCallbacks(tempoEsgotou)
    pararTeclas()
    juncao.cancelar()
    consulta.encerrar()
    protegido("restaurar áudio") { silencio.restaurar() }
  }

  fun ehDoFluxo(call: Call) = call == primeira || call == conferencia

  fun ehAssistente(call: Call) = call == assistente || call == assistentePendente

  fun rotulo(call: Call): String? = when (call) {
    primeira -> "primeira"
    assistente, assistentePendente -> "assistente"
    conferencia -> "conferência"
    else -> null
  }

  /** Na tela de resumo o "Atender" é do idoso; numa ligação atendida em silêncio, devolve o áudio. */
  fun atender(chamada: Call?): Boolean {
    if (maquina.estado == Estado.TOCANDO_RESUMO) {
      enviar(Evento.IdosoAtendeu)
      return true
    }
    if (chamada == null || !fingindoTocar || !ehDoFluxo(chamada)) return false
    campainha.parar()
    fingindoTocar = false
    silencio.restaurar()
    if (estadoDe(chamada) == Call.STATE_HOLDING) chamada.unhold()
    return true
  }

  fun recusar(): Boolean {
    fingindoTocar = false
    if (maquina.estado != Estado.TOCANDO_RESUMO) return false
    enviar(Evento.IdosoRecusou)
    return true
  }

  // ---- Máquina ----

  private fun enviar(evento: Evento) {
    val antes = maquina.estado
    // A consulta para depois da decisão; se ela vier antes de "Mesclou", guarda para não perdê-la.
    if (evento is Evento.ChegouDecisao && antes == Estado.AGUARDANDO_ASSISTENTE) {
      diario.log("decisão chegou antes da junção; guardada")
      decisaoGuardada = evento
      return
    }
    val comandos = maquina.receber(evento)
    val depois = maquina.estado
    diario.log("evento ${nome(evento)} em $antes: ${comandos.map { nome(it) }}")
    if (depois != antes) {
      diario.log("estado: $antes -> $depois")
      principal.removeCallbacks(tempoEsgotou)
      maquina.tempoLimiteMs()?.let { principal.postDelayed(tempoEsgotou, it) }
      if (depois != Estado.AGUARDANDO_ASSISTENTE) {
        juncao.cancelar()
        pararTeclas()
      }
      if (depois != Estado.AGUARDANDO_ASSISTENTE && depois != Estado.CONVERSANDO) consulta.parar()
    }
    if (evento == Evento.AssistenteConectou) pararTeclas()
    val id = idChamada
    for (comando in comandos) {
      try {
        executar(comando, id)
      } catch (e: Exception) {
        diario.log("falha em ${nome(comando)} (${e.javaClass.simpleName}: ${e.message})")
        if (falhaNoComando(depois)) break
      }
    }
    if (maquina.estado == Estado.OCIOSA) {
      idChamada = null
      decisaoGuardada = null
    }
    if (maquina.estado == Estado.CONVERSANDO) {
      decisaoGuardada?.let { guardada ->
        decisaoGuardada = null
        principal.post { if (maquina.estado == Estado.CONVERSANDO) enviar(guardada) }
      }
    }
    mudou()
  }

  /** Converte a falha em queda segura. Devolve true se os comandos restantes devem ser descartados. */
  private fun falhaNoComando(estado: Estado): Boolean {
    val evento = when (estado) {
      Estado.PEDINDO -> Evento.ApiFalhou
      Estado.AGUARDANDO_ASSISTENTE -> Evento.NaoMesclou
      Estado.CONVERSANDO -> Evento.ConsultaFalhou
      Estado.TOCANDO_RESUMO -> {
        protegido("tocar após falha") { campainha.tocar() }
        protegido("tela após falha") { mostrarCuidado() }
        return false
      }
      Estado.OCIOSA, Estado.COM_IDOSO -> return false
    }
    principal.post { if (maquina.estado == estado) enviar(evento) }
    return true
  }

  private fun executar(comando: Comando, id: String?) {
    when (comando) {
      Comando.AtenderPrimeira -> {
        linha()!!.answer(VideoProfile.STATE_AUDIO_ONLY)
        silencio.silenciar()
      }
      is Comando.PedirAssistente -> pedir(comando.numero)
      Comando.AtenderAssistente -> atenderAssistente()
      Comando.ApertarTecla -> {
        teclasRestantes = MAX_TECLAS
        principal.postDelayed(proximaTecla, ESPERA_TECLA_MS)
      }
      Comando.Juntar -> juncao.iniciar(linha()!!, assistente!!, chamadas)
      Comando.AvisarMesclada -> id?.let { rede.execute { cliente()?.avisarMesclada(it) } }
      Comando.Tocar -> {
        expor()
        if (linha()?.let { estadoDe(it) } != Call.STATE_RINGING) fingindoTocar = true
        campainha.tocar()
      }
      Comando.PararToque -> {
        campainha.parar()
        fingindoTocar = false
      }
      is Comando.MostrarResumo -> {
        cuidado = comando.cuidado
        expor()
        val link = TelaChamada.linkResumo(comando.frase, comando.cuidado, numero)
        TelaChamada.mostrar(servico, link, "A assistente atendeu", comando.frase, true)
      }
      Comando.MostrarCuidado -> mostrarCuidado()
      Comando.AbrirMicrofone -> silencio.restaurar()
      Comando.DesligarAssistente -> desligarAssistente()
      Comando.RecusarAssistente -> {
        assistentePendente?.let { recusarOuDesligar(it) }
        assistentePendente = null
      }
      Comando.RecusarOutra -> {
        outraPendente?.let { recusarOuDesligar(it) }
        outraPendente = null
      }
      is Comando.DesligarTudo -> desligarTudo(comando.aposMs)
      is Comando.AvisarResultado -> id?.let { rede.execute { cliente()?.avisarResultado(it, comando.resultado) } }
      is Comando.Registrar -> {
        val agora = System.currentTimeMillis()
        rede.execute { RegistroLocal.abrir(servico).adicionar(comando.tipo, comando.numero, comando.frase, agora) }
      }
    }
  }

  private fun pedir(numero: String?) {
    val meu = ++pedido
    val cliente = cliente()
    if (cliente == null) {
      diario.log("sem URL/token da API")
      principal.post { if (meu == pedido && maquina.estado == Estado.PEDINDO) enviar(Evento.ApiFalhou) }
      return
    }
    rede.execute {
      val t0 = SystemClock.elapsedRealtime()
      val id = cliente.pedir(numero)
      diario.log("POST /chamadas em ${SystemClock.elapsedRealtime() - t0} ms: ${if (id != null) "aceitou" else "falhou"}")
      principal.post {
        if (meu != pedido || maquina.estado != Estado.PEDINDO) {
          // Resposta depois do tempo: a chamada da assistente ficaria órfã na API.
          if (id != null) rede.execute { cliente.avisarResultado(id, Resultado.FALHOU) }
          diario.log("resposta da API chegou tarde; ignorada")
        } else if (id == null) {
          enviar(Evento.ApiFalhou)
        } else {
          idChamada = id
          consulta.iniciar(id)
          enviar(Evento.ApiAceitou(id))
        }
      }
    }
  }

  /** Atende a assistente só depois de a primeira ficar ativa (corrida: as duas chegam juntas). */
  private fun atenderAssistente() {
    val chamada = assistentePendente!!
    assistentePendente = null
    assistente = chamada
    val inicio = SystemClock.elapsedRealtime()
    val passo = object : Runnable {
      override fun run() {
        if (maquina.estado != Estado.AGUARDANDO_ASSISTENTE) return
        val linha = linha()
        val esperou = SystemClock.elapsedRealtime() - inicio
        if (linha != null && estadoDe(linha) != Call.STATE_ACTIVE && esperou < ESPERA_PRIMEIRA_MS) {
          principal.postDelayed(this, PASSO_MS)
          return
        }
        try {
          diario.log(
            "atendendo a assistente após $esperou ms; primeira=${linha?.let { Juncao.nomeEstado(estadoDe(it)) }} " +
              "pode-ficar-em-espera=${linha?.details?.can(Call.Details.CAPABILITY_HOLD)}",
          )
          chamada.answer(VideoProfile.STATE_AUDIO_ONLY)
        } catch (e: Exception) {
          diario.log("falha ao atender a assistente: ${e.javaClass.simpleName}: ${e.message}")
          falhaNoComando(maquina.estado)
        }
      }
    }
    passo.run()
  }

  /** Conta de teste da Twilio: o aviso em inglês espera uma tecla. Repete até a API dizer "conectada". */
  private fun apertarTecla(): Unit = protegido("apertar tecla") {
    val chamada = assistente ?: return@protegido
    if (teclasRestantes <= 0 || maquina.estado != Estado.AGUARDANDO_ASSISTENTE) return@protegido
    if (estadoDe(chamada) == Call.STATE_ACTIVE) {
      teclasRestantes--
      diario.log("DTMF 1 para a assistente")
      chamada.playDtmfTone('1')
      principal.postDelayed({ protegido("soltar tecla") { chamada.stopDtmfTone() } }, DURACAO_TECLA_MS)
    }
    principal.postDelayed(proximaTecla, INTERVALO_TECLA_MS)
  }

  private fun pararTeclas() {
    teclasRestantes = 0
    principal.removeCallbacks(proximaTecla)
  }

  private fun aoTerminarJuncao(juntou: Boolean) {
    if (juntou) {
      mesclou = true
      conferencia = chamadas().firstOrNull {
        estadoDe(it) != Call.STATE_DISCONNECTED && it.details.hasProperty(Call.Details.PROPERTY_CONFERENCE)
      } ?: primeira?.parent
      conferencia?.let { ocultas += it }
    }
    enviar(if (juntou) Evento.Mesclou else Evento.NaoMesclou)
  }

  private fun aoDesconectar(call: Call) {
    val causa = call.details.disconnectCause
    val doFluxo = ehDoFluxo(call) ||
      (mesclou && call != assistente && Numero.mesmoNumero(numero, numeroBruto(call)))
    if (!doFluxo) return
    fingindoTocar = false
    // IMS: ao juntar, as pernas originais "desconectam" (motivo IMS_MERGED_SUCCESSFULLY) e surge a
    // conferência. Não é quem ligou saindo; tratar como tal desligaria a ligação por engano nosso.
    val fusao = causa?.reason?.contains("MERGED", ignoreCase = true) == true ||
      ((juncao.ativa || mesclou) && causa?.code != DisconnectCause.REMOTE)
    if (call == primeira && fusao) {
      diario.log("primeira saiu da lista na junção (${causa?.code}/${causa?.reason}); quem ligou segue na conferência")
      return
    }
    enviar(Evento.QuemLigouDesligou)
  }

  private fun desligarAssistente() {
    val numeroAssistente = TriagemService.base(servico).numeroAssistente
    val alvo = assistente?.takeIf { estadoDe(it) != Call.STATE_DISCONNECTED }
      ?: chamadas().firstOrNull {
        it != primeira && it != conferencia && estadoDe(it) != Call.STATE_DISCONNECTED &&
          Numero.mesmoNumero(numeroAssistente, numeroBruto(it))
      }
    if (alvo == null) {
      diario.log("perna da assistente não encontrada; a API encerra ao receber o resultado")
    } else {
      diario.log("desligando a assistente: ${Call.Details.capabilitiesToString(alvo.details.callCapabilities)}")
      alvo.disconnect()
    }
    // Se a linha de quem ligou ficou em espera ao sair da conferência, tira da espera (o idoso atendeu).
    principal.postDelayed({
      protegido("tirar da espera") {
        val linha = linha()
        if (maquina.estado == Estado.COM_IDOSO && linha != null && estadoDe(linha) == Call.STATE_HOLDING) {
          diario.log("linha de quem ligou em espera; unhold()")
          linha.unhold()
        }
      }
    }, ESPERA_UNHOLD_MS)
  }

  private fun desligarTudo(aposMs: Long) {
    val alvos = listOfNotNull(primeira, assistente, conferencia, assistentePendente).toSet()
    ocultas += alvos
    principal.postDelayed({
      for (chamada in alvos) {
        if (estadoDe(chamada) != Call.STATE_DISCONNECTED) protegido("desligar") { chamada.disconnect() }
      }
    }, aposMs)
  }

  private fun mostrarCuidado() {
    cuidado = true
    expor()
    TelaChamada.mostrar(servico, TelaChamada.linkChamada(), "Atenda com cuidado", "Não passe senha nem código.", true)
  }

  private fun recusarOuDesligar(chamada: Call) {
    if (estadoDe(chamada) == Call.STATE_RINGING) chamada.reject(false, null) else chamada.disconnect()
  }

  /** A linha de quem ligou: a própria ligação ou a conferência que a contém. */
  private fun linha(): Call? = primeira?.takeIf { estadoDe(it) != Call.STATE_DISCONNECTED }
    ?: conferencia?.takeIf { estadoDe(it) != Call.STATE_DISCONNECTED }

  private fun expor() {
    primeira?.let { ocultas -= it }
    conferencia?.let { ocultas -= it }
  }

  private fun cliente(): ClienteChamadas? {
    val base = TriagemService.base(servico)
    val url = base.urlApi ?: return null
    val token = base.tokenApi ?: return null
    return ClienteChamadas(url, token)
  }

  // callAudioState está obsoleto no API 34 (onCallEndpointChanged/onMuteStateChanged); segue válido e cobre o 29+.
  @Suppress("DEPRECATION")
  private fun audio() = servico.callAudioState

  private inline fun protegido(oQue: String, bloco: () -> Unit) {
    try {
      bloco()
    } catch (e: Exception) {
      diario.log("falha ao $oQue: ${e.javaClass.simpleName}: ${e.message}")
    }
  }

  companion object {
    private const val MAX_TECLAS = 5
    private const val ESPERA_TECLA_MS = 1_000L
    private const val INTERVALO_TECLA_MS = 3_000L
    private const val DURACAO_TECLA_MS = 300L
    private const val ESPERA_UNHOLD_MS = 1_000L
    private const val ESPERA_PRIMEIRA_MS = 2_000L
    private const val PASSO_MS = 100L
    private val FLUXO = setOf(Estado.PEDINDO, Estado.AGUARDANDO_ASSISTENTE, Estado.CONVERSANDO, Estado.TOCANDO_RESUMO)
    private val SILENCIOSOS = setOf(Estado.PEDINDO, Estado.AGUARDANDO_ASSISTENTE, Estado.CONVERSANDO)

    fun numeroBruto(call: Call): String? = call.details.handle?.schemeSpecificPart

    /** Nome para o log, sem número nem frase. */
    private fun nome(objeto: Any): String = when (objeto) {
      is Evento.ChegouDesconhecida -> "ChegouDesconhecida"
      is Evento.ApiAceitou -> "ApiAceitou"
      is Evento.ChegouDecisao -> "ChegouDecisao(${objeto.tipo})"
      is Comando.PedirAssistente -> "PedirAssistente"
      is Comando.MostrarResumo -> "MostrarResumo(cuidado=${objeto.cuidado})"
      is Comando.Registrar -> "Registrar(${objeto.tipo})"
      is Comando.DesligarTudo -> "DesligarTudo(${objeto.aposMs})"
      is Comando.AvisarResultado -> "AvisarResultado(${objeto.resultado})"
      else -> objeto.javaClass.simpleName
    }
  }
}
