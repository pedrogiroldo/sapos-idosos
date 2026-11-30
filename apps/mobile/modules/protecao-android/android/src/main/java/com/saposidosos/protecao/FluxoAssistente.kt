package com.saposidosos.protecao

import android.Manifest
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.SystemClock
import android.telecom.Call
import android.telecom.DisconnectCause
import android.telecom.InCallService
import android.telecom.TelecomManager
import android.telecom.VideoProfile
import android.util.Log
import androidx.core.content.ContextCompat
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
 * Regra de ouro: antes de o idoso entrar na conversa, qualquer falha vira "toca + tela de cuidado";
 * nunca desligar quem ligou por falha nossa; nunca deixar ligação viva escondida; nunca deixar o
 * aparelho mudo ou no volume mínimo. As decisões puras estão em RegrasDiscador.kt.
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
  private val silencio = SilencioAssistente(servico, GuardaVolume.abrir(servico), diario::log)
  private val juncao = Juncao(principal, diario::log) { juntou -> aoTerminarJuncao(juntou) }
  private val consulta = ConsultaPeriodica(::cliente, principal) { enviar(it) }
  private var maquina = MaquinaAssistente(false)

  private var primeira: Call? = null
  private var assistente: Call? = null
  private var assistentePendente: Call? = null
  private var saida: Call? = null // modo "ligar": a ligação que o celular fez para a assistente
  private var modoLigar = false
  private var outraPendente: Call? = null
  private var conferencia: Call? = null
  private val surgidas = mutableSetOf<Call>() // toda conferência ou perna avulsa que surgiu durante o fluxo
  private val encerrando = mutableSetOf<Call>() // sob DesligarTudo: nunca voltam a aparecer
  private var idChamada: String? = null
  private var pedido = 0
  private var mesclou = false
  private var mescladoEmMs = 0L
  private var desligouTudoEmMs = 0L
  private var teclasRestantes = 0
  private var geracao = 0 // muda a cada fluxo zerado: o DesligarTudo atrasado de um fluxo antigo não age
  private var tocarAposMicrofone = false // os comandos em curso tocam depois de AbrirMicrofone
  private var tocouSemLinha = false // a queda segura quis tocar, mas a linha de quem ligou ainda não existia
  private var decisaoGuardada: Evento.ChegouDecisao? = null // chegou antes de a junção terminar
  private val tempoEsgotou = Runnable { enviar(Evento.TempoEsgotou) }
  private val proximaTecla = Runnable { apertarTecla() }
  private val limiteFingido = Runnable { desistirDoToqueFingido() }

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

  fun iniciar(call: Call, numero: String?, contaDeTeste: Boolean, modoLigar: Boolean = false) {
    maquina = MaquinaAssistente(contaDeTeste)
    diario.inicioMs = SystemClock.elapsedRealtime()
    zerarFluxo()
    this.modoLigar = modoLigar
    primeira = call
    this.numero = numero
    ocultas += call
    diario.log(
      "desconhecido ${Diario.mascarar(numero)} vai para a assistente (conta de teste=$contaDeTeste, modo ligar=$modoLigar)",
    )
    enviar(Evento.ChegouDesconhecida(numero))
  }

  /** Fica tocando em silêncio (sem toque nem tela) até a máquina decidir. */
  fun chegouAssistente(call: Call) {
    ocultas += call
    assistentePendente = call
    enviar(Evento.ChegouLigacaoAssistente)
  }

  /**
   * Modo "ligar": a ligação de saída para o número da assistente enquanto o fluxo pede/aguarda a
   * assistente é a perna dela. Fica escondida; quando ficar ativa vira [Evento.ChegouLigacaoAssistente].
   * Devolve false para qualquer outra ligação de saída (o idoso discando à mão é ligação comum).
   */
  fun aoAdicionarSaida(call: Call): Boolean {
    val base = TriagemService.base(servico)
    val bruto = numeroBruto(call)
    if (saida != null || !ehSaidaDaAssistente(maquina.estado, bruto, base.numeroAssistente, base.numeroDiscagem)) return false
    saida = call
    assistentePendente = call
    ocultas += call
    diario.log("ligação para a assistente ${Diario.mascarar(bruto)} adicionada: ${Juncao.nomeEstado(estadoDe(call))}")
    if (estadoDe(call) == Call.STATE_SELECT_PHONE_ACCOUNT) {
      // Dois chips: a mesma linha da primeira ligação (a operadora só junta ligações do mesmo chip).
      val conta = primeira?.details?.accountHandle
      diario.log("ligação para a assistente pede o chip; usando o da primeira (${conta != null})")
      if (conta != null) call.phoneAccountSelected(conta, false)
    }
    principal.postDelayed(conferirEspera, ESPERA_HOLD_MS)
    return true
  }

  fun chegouOutra(call: Call) {
    outraPendente = call
    enviar(Evento.ChegouOutraLigacao)
  }

  fun aoMudarEstado(call: Call, estado: Int) {
    // Ao ficar ativa o Android põe o áudio em modo ligação; o volume mínimo vale por saída, então refaz.
    if (estado == Call.STATE_ACTIVE) aoMudarAudio()
    if (call == saida) aoMudarSaida(call, estado)
    if (estado == Call.STATE_DISCONNECTED) aoDesconectar(call, primeiraVez = true)
  }

  /** Modo "ligar": a assistente atendeu a ligação do celular, ou ela caiu antes de juntar. */
  private fun aoMudarSaida(call: Call, estado: Int) {
    if (estado == Call.STATE_ACTIVE && assistentePendente == call) {
      diario.log("a assistente atendeu a ligação do celular")
      enviar(Evento.ChegouLigacaoAssistente)
    } else if (estado == Call.STATE_DISCONNECTED) {
      val causa = call.details.disconnectCause
      val emJuncao = juncao.ativa || (mesclou && SystemClock.elapsedRealtime() - mescladoEmMs < JANELA_JUNCAO_MS)
      if (saidaDaAssistenteCaiu(maquina.estado, emJuncao, causa?.reason)) {
        diario.log("ligação para a assistente caiu antes de juntar (${causa?.code}); queda segura")
        if (assistentePendente == call) assistentePendente = null
        enviar(Evento.NaoMesclou)
      }
    }
  }

  fun aoMudarAudio() {
    protegido("refazer silêncio") { silencio.aoMudarAudio(audio()) }
    restaurarPendente()
  }

  fun aoAdicionarConferencia(call: Call) {
    if (emFluxo) {
      ocultas += call
      surgidas += call
    } else if (SystemClock.elapsedRealtime() - desligouTudoEmMs < JANELA_JUNCAO_MS) {
      // Junção que terminou depois de desligarmos tudo: são as pernas do fluxo que já encerramos.
      diario.log("conferência surgiu depois do DesligarTudo; desligando")
      ocultas += call
      encerrando += call
      protegido("desligar conferência tardia") { call.disconnect() }
    } else if (primeira != null) {
      // Depois de uma queda segura (OCIOSA, a linha ainda aparece): a operadora terminou a junção tarde.
      // A conferência é a linha de quem ligou; se a queda quis tocar sem linha, toca agora.
      diario.log("conferência surgiu depois da queda segura; é a linha de quem ligou")
      surgidas += call
      if (tocouSemLinha) protegido("tocar na conferência tardia") { tocar() }
    }
  }

  /**
   * Ligação que não está tocando e surgiu durante o fluxo (a perna de quem ligou voltando avulsa ao
   * desfazer a conferência, ou recriada pelo Telecom): é do fluxo, fica escondida enquanto ele estiver
   * silencioso e entra nas quedas seguras e no DesligarTudo. Devolve false fora do fluxo.
   */
  fun aoAdicionarDuranteFluxo(call: Call): Boolean {
    if (!emFluxo) return false
    surgidas += call
    if (silencioso && !ehPernaAssistente(call)) ocultas += call
    diario.log("perna ${if (ehPernaAssistente(call)) "da assistente" else "avulsa"} surgiu durante o fluxo")
    return true
  }

  fun aoRemover(call: Call) {
    if (assistentePendente == call) assistentePendente = null
    if (outraPendente == call) outraPendente = null
    if (saida == call) saida = null
    surgidas -= call
    encerrando -= call
  }

  fun verificarJuncao() = juncao.verificar()

  /**
   * Sem nenhuma ligação: devolve o áudio, para o toque fingido e esquece o fluxo. Se a máquina não
   * percebeu o fim (p.ex. presa em COM_IDOSO), avisa que quem ligou saiu: a próxima desconhecida
   * precisa encontrar a máquina OCIOSA.
   */
  fun aoAcabarTudo() {
    protegido("restaurar áudio") { silencio.restaurar(haLigacaoViva = false) }
    principal.removeCallbacks(limiteFingido)
    if (maquina.estado != Estado.OCIOSA) {
      diario.log("todas as ligações acabaram em ${maquina.estado}")
      protegido("encerrar a máquina") { enviar(Evento.QuemLigouDesligou) }
    }
    zerarFluxo()
  }

  /** Processo novo, ou ligação sem fluxo: devolve um volume que ficou abaixado (só no fone de ouvido). */
  fun restaurarPendente(desmutar: Boolean = false) {
    if (!silencio.ativo && !emFluxo) protegido("restaurar volume pendente") { silencio.restaurarPendente(desmutar) }
  }

  fun encerrar() {
    principal.removeCallbacks(tempoEsgotou)
    principal.removeCallbacks(limiteFingido)
    pararTeclas()
    juncao.cancelar()
    consulta.encerrar()
    protegido("restaurar áudio") { silencio.restaurar(haLigacaoViva = false) }
  }

  fun ehDoFluxo(call: Call) = call == primeira || call == conferencia || call in surgidas

  fun rotulo(call: Call): String? = when {
    call == primeira -> "primeira"
    call == assistente || call == assistentePendente || call == saida -> "assistente"
    call == conferencia || call in surgidas -> "conferência"
    else -> null
  }

  /** Na tela de resumo o "Atender" é do idoso; numa ligação atendida em silêncio, devolve o áudio. */
  fun atender(chamada: Call?): Boolean {
    if (maquina.estado == Estado.TOCANDO_RESUMO) {
      enviar(Evento.IdosoAtendeu)
      return true
    }
    if (chamada == null || !fingindoTocar || !ehLinhaDoFluxo(ehDoFluxo(chamada), chamada == linha())) return false
    pararFingido()
    silencio.restaurar(haViva())
    if (estadoDe(chamada) == Call.STATE_HOLDING) chamada.unhold()
    return true
  }

  fun recusar(chamada: Call?): Boolean {
    if (maquina.estado == Estado.TOCANDO_RESUMO) {
      enviar(Evento.IdosoRecusou)
      return true
    }
    // Recusar outra ligação em espera não mexe na campainha fingida nem no limite de 30 s dela.
    if (chamada != null && ehLinhaDoFluxo(ehDoFluxo(chamada), chamada == linha())) {
      val fingia = fingindoTocar
      pararFingido()
      // "Não atender" no toque fingido: o áudio volta antes de a ligação acabar (o serviço desliga).
      if (fingia && maquina.estado == Estado.OCIOSA) protegido("restaurar áudio ao recusar") { silencio.restaurar(haViva()) }
    }
    return false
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
    val indiceMicrofone = comandos.indexOf(Comando.AbrirMicrofone)
    tocarAposMicrofone = indiceMicrofone >= 0 && comandos.indexOf(Comando.Tocar) > indiceMicrofone
    for (comando in comandos) {
      try {
        executar(comando, id)
      } catch (e: Exception) {
        diario.log("falha em ${nome(comando)} (${e.javaClass.simpleName}: ${e.message})")
        if (falhaNoComando(depois)) break
      }
    }
    if (maquina.estado == Estado.OCIOSA && silencio.ativo && !fingindoTocar) {
      // O microfone ficou mudo para um toque fingido que não aconteceu: nunca deixar o aparelho mudo.
      diario.log("silêncio adiado sem toque fingido; restaurando")
      protegido("restaurar áudio") { silencio.restaurar(haViva()) }
    }
    if (maquina.estado == Estado.OCIOSA) {
      // A tela ainda pode mostrar a linha (queda segura): primeira, número e cuidado ficam até acabar tudo.
      idChamada = null
      decisaoGuardada = null
      mesclou = false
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
  private fun falhaNoComando(estado: Estado): Boolean = when (val reacao = reagirAFalha(estado)) {
    is ReacaoFalha.Enviar -> {
      principal.post { if (maquina.estado == estado) enviar(reacao.evento) }
      true
    }
    ReacaoFalha.TocarComCuidado -> {
      protegido("tela após falha") { mostrarCuidado() }
      protegido("tocar após falha") { campainha.tocar() }
      false
    }
    ReacaoFalha.Seguir -> false
  }

  private fun executar(comando: Comando, id: String?) {
    when (comando) {
      Comando.AtenderPrimeira -> {
        linha()!!.answer(VideoProfile.STATE_AUDIO_ONLY)
        silencio.silenciar()
        if (modoLigar) discarAssistente()
      }
      is Comando.PedirAssistente -> pedir(comando.numero)
      Comando.AtenderAssistente -> atenderAssistente()
      Comando.ApertarTecla -> {
        teclasRestantes = MAX_TECLAS
        principal.postDelayed(proximaTecla, ESPERA_TECLA_MS)
      }
      Comando.Juntar -> {
        // A junção tem prazo próprio (≤ 3 s + 5 s); o tempo-limite de AGUARDANDO não a corta no meio.
        principal.removeCallbacks(tempoEsgotou)
        diario.log("tempo-limite pausado durante a junção")
        juncao.iniciar(linha()!!, assistente!!, chamadas)
      }
      Comando.AvisarMesclada -> id?.let { rede.execute { cliente()?.avisarMesclada(it) } }
      Comando.Tocar -> tocar()
      Comando.PararToque -> pararFingido()
      is Comando.MostrarResumo -> {
        cuidado = comando.cuidado
        expor()
        val link = TelaChamada.linkResumo(comando.frase, comando.cuidado, numero)
        TelaChamada.mostrar(servico, link, "A assistente atendeu", comando.frase, true, "A assistente atendeu uma ligação.")
      }
      Comando.MostrarCuidado -> mostrarCuidado()
      Comando.AbrirMicrofone -> {
        val linha = linha()
        val atendida = linha != null && estadoDe(linha) != Call.STATE_RINGING
        if (abrirMicrofoneAgora(atendida, tocarAposMicrofone)) {
          silencio.restaurar(haViva())
        } else {
          diario.log("toque fingido numa linha já atendida: o áudio segue mudo até o idoso atender")
        }
      }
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

  private fun tocar() {
    expor()
    val linha = linha()
    if (linha == null) {
      diario.log("Tocar sem linha viva de quem ligou; não toca")
      tocouSemLinha = maquina.estado == Estado.OCIOSA
      return
    }
    tocouSemLinha = false
    val fingido = estadoDe(linha) != Call.STATE_RINGING
    if (fingido) {
      // Linha já atendida: quem ligou não ouve o idoso nem o idoso a quem ligou até ele tocar "Atender".
      protegido("silenciar o toque fingido") { silencio.silenciar() }
      fingindoTocar = true
      principal.removeCallbacks(limiteFingido)
      principal.postDelayed(limiteFingido, LIMITE_FINGIDO_MS)
    }
    campainha.tocar()
    val audio = servico.getSystemService(AudioManager::class.java)
    diario.log(
      "tocando ${rotulo(linha)}=${Juncao.nomeEstado(estadoDe(linha))} (fingido=$fingido, silêncio=${silencio.ativo}, " +
        "campainha=${campainha.tocando}, modo de toque=${audio?.ringerMode}, modo de áudio=${audio?.mode})",
    )
  }

  private fun pararFingido() {
    campainha.parar()
    fingindoTocar = false
    principal.removeCallbacks(limiteFingido)
  }

  /** Queda segura sem ninguém atender: depois de 30 s vira ligação perdida, como num discador comum. */
  private fun desistirDoToqueFingido() = protegido("desistir do toque") {
    if (!fingindoTocar || maquina.estado != Estado.OCIOSA) return@protegido
    diario.log("ninguém atendeu em $LIMITE_FINGIDO_MS ms; ligação perdida")
    pararFingido()
    silencio.restaurar(haViva())
    linha()?.disconnect()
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

  /**
   * Modo "ligar": depois de atender a primeira (mudo), o celular liga para a assistente. Espera a
   * primeira ficar ativa (até 2 s) e então a capacidade de espera (até 2 s, ver
   * [deveLigarParaAssistente]); sem ela liga mesmo assim. Falha = queda segura. A ligação de saída
   * chega por [aoAdicionarSaida].
   */
  private fun discarAssistente() {
    val base = TriagemService.base(servico)
    val numero = numeroParaDiscar(base.numeroDiscagem, base.numeroAssistente)
      ?: throw IllegalStateException("sem número da assistente para discar")
    val minha = geracao
    val inicio = SystemClock.elapsedRealtime()
    var ativaDesde: Long? = null
    val passo = object : Runnable {
      override fun run() {
        if (minha != geracao || maquina.estado != Estado.AGUARDANDO_ASSISTENTE || saida != null) return
        try {
          val linha = linha() ?: throw IllegalStateException("sem a linha de quem ligou")
          val agora = SystemClock.elapsedRealtime()
          val esperou = agora - inicio
          if (estadoDe(linha) != Call.STATE_ACTIVE) {
            if (esperou < ESPERA_PRIMEIRA_MS) return reagendar()
            throw IllegalStateException("a primeira não ficou ativa em $esperou ms (${Juncao.nomeEstado(estadoDe(linha))})")
          }
          val desde = ativaDesde ?: agora.also { ativaDesde = it }
          val podeEspera = podeFicarEmEspera(linha)
          if (deveLigarParaAssistente(podeEspera, agora - desde) == AcaoDiscagem.ESPERAR) return reagendar()
          if (!podeEspera) diario.log("sem capacidade de espera declarada; ligando mesmo assim")
          ligarParaAssistente(numero, linha, esperou, agora - desde)
        } catch (e: Exception) {
          diario.log("falha ao ligar para a assistente: ${e.javaClass.simpleName}: ${e.message}")
          falhaNoComando(maquina.estado)
        }
      }

      private fun reagendar() {
        principal.postDelayed(this, PASSO_MS)
      }
    }
    passo.run()
  }

  private fun podeFicarEmEspera(linha: Call): Boolean =
    linha.details.can(Call.Details.CAPABILITY_HOLD) || linha.details.can(Call.Details.CAPABILITY_SUPPORT_HOLD)

  private fun ligarParaAssistente(numero: String, linha: Call, esperou: Long, ativaHaMs: Long) {
    diario.log(
      "ligando para a assistente ${Diario.mascarar(numero)} após $esperou ms (ativa há $ativaHaMs ms); " +
        "primeira=${Juncao.nomeEstado(estadoDe(linha))} " +
        "capacidades=${Call.Details.capabilitiesToString(linha.details.callCapabilities)}",
    )
    if (ContextCompat.checkSelfPermission(servico, Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
      throw SecurityException("sem a permissão CALL_PHONE (o app é o discador padrão?)")
    }
    val extras = Bundle()
    // A mesma linha (chip) da primeira: a operadora só junta ligações do mesmo chip.
    linha.details.accountHandle?.let { extras.putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, it) }
    servico.getSystemService(TelecomManager::class.java).placeCall(Uri.fromParts("tel", numero, null), extras)
    diario.log("placeCall feito (chip da primeira=${linha.details.accountHandle != null})")
  }

  /** O Android costuma pôr a primeira em espera ao discar; se não pôs, põe (com log). */
  private val conferirEspera = Runnable {
    protegido("conferir espera da primeira") {
      if (saida == null || maquina.estado != Estado.AGUARDANDO_ASSISTENTE || juncao.ativa) return@protegido
      val linha = linha() ?: return@protegido
      if (estadoDe(linha) == Call.STATE_ACTIVE) {
        diario.log("a primeira continua ativa com a ligação para a assistente; hold()")
        linha.hold()
      } else {
        diario.log("primeira=${Juncao.nomeEstado(estadoDe(linha))} com a ligação para a assistente")
      }
    }
  }

  /** Atende a assistente só depois de a primeira ficar ativa (corrida: as duas chegam juntas). */
  private fun atenderAssistente() {
    val chamada = assistentePendente!!
    assistentePendente = null
    assistente = chamada
    if (chamada == saida) {
      // Modo "ligar": a ligação foi feita pelo celular e já está ativa; não há o que atender.
      diario.log("assistente: ligação feita pelo celular, já ${Juncao.nomeEstado(estadoDe(chamada))}")
      return
    }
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
      mescladoEmMs = SystemClock.elapsedRealtime()
      conferencia = chamadas().firstOrNull {
        estadoDe(it) != Call.STATE_DISCONNECTED && it.details.hasProperty(Call.Details.PROPERTY_CONFERENCE)
      } ?: primeira?.parent
      conferencia?.let {
        ocultas += it
        surgidas += it
      }
    }
    enviar(if (juntou) Evento.Mesclou else Evento.NaoMesclou)
  }

  private fun aoDesconectar(call: Call, primeiraVez: Boolean) {
    val causaAndroid = call.details.disconnectCause
    val papel = papel(call)
    val emJuncao = juncao.ativa || (mesclou && SystemClock.elapsedRealtime() - mescladoEmMs < JANELA_JUNCAO_MS)
    val decisao = classificarDesconexao(
      estado = maquina.estado,
      papel = papel,
      causa = when (causaAndroid?.code) {
        DisconnectCause.REMOTE -> Causa.REMOTA
        DisconnectCause.LOCAL -> Causa.LOCAL
        else -> Causa.OUTRA
      },
      motivo = if (primeiraVez) causaAndroid?.reason else null,
      // Na reavaliação o motivo já não vale; só segura enquanto a junção ainda corre.
      emJuncao = if (primeiraVez) emJuncao else juncao.ativa,
      haPernaViva = linha(ignorar = call) != null,
    )
    if (papel != Papel.OUTRA) diario.log("desconexão de ${papel.name.lowercase()} em ${maquina.estado}: ${decisao.javaClass.simpleName}")
    when (decisao) {
      Desconexao.Ignorar -> if (maquina.estado == Estado.OCIOSA && fingindoTocar && linha() == null) {
        when (aoSumirALinhaNaCampainha(causaAndroid?.reason)) {
          AoSumirALinha.CONTINUAR -> diario.log("linha sumiu por junção durante a campainha; continua tocando")
          AoSumirALinha.PARAR_E_LEMBRAR -> {
            // Quem ligou desistiu durante a campainha; se uma conferência ainda surgir, toca nela.
            diario.log("quem ligou saiu durante a campainha; parando")
            pararFingido()
            protegido("restaurar áudio") { silencio.restaurar(haViva()) }
            tocouSemLinha = true
          }
        }
      }
      Desconexao.Esperar -> principal.postDelayed({
        protegido("reavaliar desconexão") { aoDesconectar(call, primeiraVez = false) }
        mudou()
      }, ESPERA_JUNCAO_MS)
      Desconexao.QuemLigouSaiu -> {
        if (linha() == null) pararFingido()
        enviar(Evento.QuemLigouDesligou)
      }
      is Desconexao.MudarLinha -> {
        val nova = linha()
        if (nova != null && nova != primeira && nova.details.hasProperty(Call.Details.PROPERTY_CONFERENCE)) {
          conferencia = nova
          surgidas += nova
        }
        diario.log("quem ligou segue em ${nova?.let { rotulo(it) }}")
        if (!silencioso) expor()
        if (decisao.avisarFalha) enviar(Evento.ConsultaFalhou)
      }
    }
  }

  private fun papel(call: Call): Papel = when {
    call == primeira -> Papel.PRIMEIRA
    call == conferencia || call in surgidas -> Papel.CONFERENCIA
    ehPernaAssistente(call) -> Papel.ASSISTENTE
    call == outraPendente -> Papel.OUTRA
    numero != null && Numero.mesmoNumero(numero, numeroBruto(call)) -> Papel.FILHA_QUEM_LIGOU
    else -> Papel.OUTRA
  }

  private fun desligarAssistente() {
    val alvo = assistente?.takeIf { estadoDe(it) != Call.STATE_DISCONNECTED }
      ?: chamadas().firstOrNull {
        it != primeira && it !in surgidas && estadoDe(it) != Call.STATE_DISCONNECTED && ehPernaAssistente(it)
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
    val minha = geracao
    val alvos = (listOfNotNull(primeira, assistente, conferencia, assistentePendente) + surgidas).toSet()
    ocultas += alvos
    encerrando += alvos
    desligouTudoEmMs = SystemClock.elapsedRealtime()
    principal.postDelayed({
      // Um fluxo novo começou depois que este acabou: nada daqui vale para ele.
      if (minha != geracao) return@postDelayed
      // O volume volta antes de a ligação acabar, ainda na saída em que foi abaixado.
      protegido("restaurar áudio") { silencio.restaurar(haViva()) }
      val vivas = alvos + surgidas // inclui conferência surgida durante a despedida
      for (chamada in vivas) {
        if (estadoDe(chamada) != Call.STATE_DISCONNECTED) protegido("desligar") { chamada.disconnect() }
      }
      desligouTudoEmMs = SystemClock.elapsedRealtime()
    }, aposMs)
  }

  private fun mostrarCuidado() {
    cuidado = true
    expor()
    diario.log("tela de cuidado (linha=${linha()?.let { rotulo(it) }})")
    TelaChamada.mostrar(servico, TelaChamada.linkChamada(), "Atenda com cuidado", "Não passe senha nem código.", true)
  }

  private fun recusarOuDesligar(chamada: Call) {
    if (estadoDe(chamada) == Call.STATE_RINGING) chamada.reject(false, null) else chamada.disconnect()
  }

  private fun ehPernaAssistente(call: Call): Boolean {
    if (call == assistente || call == assistentePendente || call == saida) return true
    val base = TriagemService.base(servico)
    return ehNumeroDaAssistente(numeroBruto(call), base.numeroAssistente, base.numeroDiscagem)
  }

  /**
   * A linha de quem ligou: a primeira, a conferência reconhecida, qualquer ligação que surgiu no
   * fluxo, qualquer conferência viva ou qualquer ligação com o número de quem ligou — nessa ordem —,
   * sem a perna da assistente nem as que estão sendo encerradas.
   */
  private fun linha(ignorar: Call? = null): Call? {
    if (primeira == null) return null // sem fluxo: nenhuma ligação é "de quem ligou"
    val quem = numero
    val candidatas = (listOfNotNull(primeira, conferencia) + surgidas +
      chamadas().filter {
        it.details.hasProperty(Call.Details.PROPERTY_CONFERENCE) ||
          (quem != null && Numero.mesmoNumero(quem, numeroBruto(it)))
      }).distinct()
    val pernas = candidatas.map { chamada ->
      val pai = chamada.parent
      Perna(
        chave = chamada,
        viva = estadoDe(chamada) != Call.STATE_DISCONNECTED,
        excluida = ehPernaAssistente(chamada) || chamada == outraPendente || chamada in encerrando,
        temPai = pai != null && pai != ignorar && estadoDe(pai) != Call.STATE_DISCONNECTED,
      )
    }
    return linhaDeQuemLigou(pernas, ignorar)
  }

  /** Queda segura: toda ligação viva do fluxo volta a aparecer, menos a perna da assistente. */
  private fun expor() {
    ocultas.removeAll {
      estadoDe(it) != Call.STATE_DISCONNECTED && !ehPernaAssistente(it) && it !in encerrando && it != outraPendente
    }
  }

  private fun zerarFluxo() {
    geracao++
    tocouSemLinha = false
    primeira = null
    assistente = null
    assistentePendente = null
    saida = null
    modoLigar = false
    principal.removeCallbacks(conferirEspera)
    conferencia = null
    surgidas.clear()
    encerrando.clear()
    idChamada = null
    decisaoGuardada = null
    numero = null
    mesclou = false
    cuidado = false
    fingindoTocar = false
  }

  private fun haViva(): Boolean = chamadas().any { estadoDe(it) != Call.STATE_DISCONNECTED }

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
    private const val ESPERA_HOLD_MS = 1_500L
    private const val ESPERA_JUNCAO_MS = 1_500L
    private const val JANELA_JUNCAO_MS = 5_000L
    private const val LIMITE_FINGIDO_MS = 30_000L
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
