package com.saposidosos.protecao

import android.annotation.SuppressLint
import android.os.Build
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.InCallService
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import android.telecom.VideoProfile
import android.util.Log
import androidx.core.os.BundleCompat

/**
 * Serviço de ligação do app como Telefone padrão: acompanha as ligações, decide golpe nas recebidas,
 * mantém `EstadoLigacao` e abre a `ChamadaActivity`. O toque continua sendo do Android.
 * Nenhuma exceção pode escapar daqui: o idoso precisa sempre conseguir atender e desligar.
 */
class SaposInCallService : InCallService(), ControleLigacao {
  private class Info(val numero: String?) {
    var contato: Contato? = null
    var decisao: Decisao? = null
    var avaliada = false
    var inicioMs: Long? = null
  }

  // Call não sobrescreve equals: a chave é a própria instância.
  private val infos = LinkedHashMap<Call, Info>()
  private var foco: Call? = null

  private val callback = object : Call.Callback() {
    override fun onStateChanged(call: Call, state: Int) = seguro("onStateChanged") { aoMudarEstado(call, state) }
  }

  override fun onCreate() {
    super.onCreate()
    seguro("onCreate") {
      EstadoLigacao.aoErro = { msg, e -> Log.w(TAG, msg, e) }
      EstadoLigacao.controle = this
    }
  }

  override fun onDestroy() {
    seguro("onDestroy") {
      if (EstadoLigacao.controle === this) EstadoLigacao.controle = null
      infos.keys.forEach { c -> tentar("parar de acompanhar a ligação") { c.unregisterCallback(callback) } }
      infos.clear()
      foco = null
      EstadoLigacao.tela = Tela.Fechar
      EstadoLigacao.rotaAudio = CallAudioState.ROUTE_EARPIECE
      NotificacaoLigacao.cancelar(this)
    }
    super.onDestroy()
  }

  override fun onCallAdded(call: Call) = seguro("onCallAdded") {
    // Primeiro registra a ligação, sem contato: se a leitura abaixo falhar, ela continua aparecendo.
    val numero = try {
      call.details?.handle?.schemeSpecificPart
    } catch (e: Throwable) {
      Log.w(TAG, "Não foi possível ler o número", e)
      null
    }
    val info = Info(numero)
    infos[call] = info
    tentar("acompanhar a ligação") { call.registerCallback(callback) }
    tentar("ler os contatos") { info.contato = ContatosLocais.abrir(this).acharPorNumero(numero) }
    aoMudarEstado(call, estadoDe(call))
  }

  override fun onCallRemoved(call: Call) = seguro("onCallRemoved") {
    infos.remove(call)
    tentar("parar de acompanhar a ligação") { call.unregisterCallback(callback) }
    retomarEspera()
    atualizar()
  }

  @Suppress("OVERRIDE_DEPRECATION") // ainda é chamado; o substituto (CallEndpoint) é só Android 14+
  override fun onCallAudioStateChanged(audioState: CallAudioState?) = seguro("onCallAudioStateChanged") {
    if (audioState != null) EstadoLigacao.rotaAudio = audioState.route
  }

  // ---- Estado ----

  private fun aoMudarEstado(call: Call, state: Int) {
    val info = infos[call] ?: return
    when (estadoCallDe(state)) {
      EstadoCall.TOCANDO -> if (!info.avaliada) avaliarGolpe(call, info)
      EstadoCall.ATIVA -> if (info.inicioMs == null) info.inicioMs = System.currentTimeMillis()
      else -> Unit
    }
    if (state == Call.STATE_SELECT_PHONE_ACCOUNT) escolherConta(call)
    atualizar()
  }

  /** Mesma decisão da triagem (`decidir` + `BaseLocal`), uma vez por ligação recebida. */
  private fun avaliarGolpe(call: Call, info: Info) {
    info.avaliada = true
    val decisao = try {
      val base = TriagemService.base(this)
      decidir(info.numero, base.numeros(), base.regra, AlertaNotificacao.podeAvisar(this))
    } catch (e: Exception) {
      Log.w(TAG, "Falha ao decidir golpe; a ligação toca normalmente", e)
      Decisao.Permitir
    }
    info.decisao = decisao
    when (decisao) {
      is Decisao.Bloquear -> tentar("recusar ligação bloqueada") { call.reject(false, null) }
      is Decisao.Avisar -> tentar("silenciar o toque") {
        getSystemService(TelecomManager::class.java)?.silenceRinger()
      }
      Decisao.Permitir -> Unit
    }
  }

  private fun atualizar() {
    val chamadas = infos.keys.toList()
    val novoFoco = focoEntre(chamadas, { estadoCallDe(estadoDe(it)) }, ::bloqueada)
    val mudouFoco = novoFoco !== foco
    foco = novoFoco
    val anterior = EstadoLigacao.tela
    val tela = novoFoco?.let { telaDe(it, chamadas) } ?: Tela.Fechar
    EstadoLigacao.tela = tela
    if (tela == Tela.Fechar) {
      NotificacaoLigacao.cancelar(this)
      return
    }
    if (tela != anterior) NotificacaoLigacao.mostrar(this, tela)
    // Abre direto em toda tela nova (ou outra ligação); mudanças dentro da mesma tela não a trazem de volta.
    if (mudouFoco || tela::class != anterior::class) abrirTela()
  }

  private fun telaDe(call: Call, chamadas: List<Call>): Tela {
    val info = infos[call] ?: return Tela.Fechar
    val estado = estadoCallDe(estadoDe(call)) ?: return Tela.Fechar
    val esperando = chamadas
      .firstOrNull { it !== call && !bloqueada(it) && estadoCallDe(estadoDe(it)) == EstadoCall.ESPERA }
      ?.let { infos[it] }
      ?.let { it.contato?.nome ?: it.numero }
    return telaPara(estado, info.decisao, info.contato, info.numero, info.inicioMs, esperando)
  }

  private fun bloqueada(call: Call) = infos[call]?.decisao is Decisao.Bloquear

  private fun abrirTela() = tentar("abrir a tela da ligação") {
    startActivity(NotificacaoLigacao.intentTela(this))
  }

  /** Quando a segunda ligação termina, a primeira sai da espera sozinha. */
  private fun retomarEspera() {
    val visiveis = infos.keys.filterNot(::bloqueada)
    val estados = visiveis.map { estadoCallDe(estadoDe(it)) }
    val ocupada = estados.any { it == EstadoCall.TOCANDO || it == EstadoCall.DISCANDO || it == EstadoCall.ATIVA }
    if (ocupada) return
    val emEspera = visiveis.firstOrNull { estadoCallDe(estadoDe(it)) == EstadoCall.ESPERA } ?: return
    if (SegundaLigacao.aoTerminarSegunda(EstadoCall.ESPERA)) tentar("tirar da espera") { emEspera.unhold() }
  }

  /**
   * Com dois chips e nenhum padrão, o Android espera a tela escolher o chip. Não há essa escolha na
   * nossa tela: usa o primeiro sugerido, para a ligação não ficar parada em "Chamando…".
   */
  @SuppressLint("MissingPermission") // o Telefone padrão tem READ_PHONE_STATE; se faltar, cai no catch
  private fun escolherConta(call: Call) = tentar("escolher o chip") {
    @Suppress("DEPRECATION") // a lista ainda vem nesta chave; não há substituto público
    val chave = Call.AVAILABLE_PHONE_ACCOUNTS
    val sugeridas = listOfNotNull(call.details?.intentExtras, call.details?.extras)
      .firstNotNullOfOrNull { BundleCompat.getParcelableArrayList(it, chave, PhoneAccountHandle::class.java) }
      ?.takeIf { it.isNotEmpty() }
    val conta = sugeridas?.first()
      ?: getSystemService(TelecomManager::class.java)?.callCapablePhoneAccounts?.firstOrNull()
    if (conta != null) call.phoneAccountSelected(conta, false)
    else Log.w(TAG, "Nenhum chip para escolher; a pessoa pode desligar")
  }

  // ---- Ações pedidas pela tela e pela notificação (via EstadoLigacao) ----

  override fun atender() {
    val alvo = foco ?: return
    if (estadoCallDe(estadoDe(alvo)) != EstadoCall.TOCANDO) return
    // Primeira ainda chamando é encerrada. A ativa vai para a espera pelo próprio Telecom ao atender:
    // um hold() nosso antes do answer() só criaria uma corrida.
    infos.keys.filter { it !== alvo && !bloqueada(it) }.forEach { outra ->
      val estado = estadoCallDe(estadoDe(outra))
      if (estado == EstadoCall.ATIVA || estado == EstadoCall.DISCANDO) {
        when (SegundaLigacao.aoAtender(estado)) {
          AcaoPrimeira.ESPERA -> Unit
          AcaoPrimeira.ENCERRA -> tentar("encerrar a primeira") { outra.disconnect() }
        }
      }
    }
    tentar("atender") { alvo.answer(VideoProfile.STATE_AUDIO_ONLY) }
  }

  override fun recusar() {
    val alvo = foco ?: return
    if (estadoCallDe(estadoDe(alvo)) != EstadoCall.TOCANDO) return
    tentar("recusar") { alvo.reject(false, null) }
  }

  override fun desligar() {
    val alvo = foco ?: return
    tentar("desligar") { alvo.disconnect() }
  }

  @Suppress("DEPRECATION") // setAudioRoute/callAudioState seguem funcionando; CallEndpoint é só Android 14+
  override fun alternarVivaVoz() = tentar("trocar o viva-voz") {
    val audio = callAudioState ?: return@tentar
    setAudioRoute(proximaRota(audio.route, audio.supportedRouteMask))
  }

  // ---- Apoio ----

  @Suppress("DEPRECATION")
  private fun estadoDe(call: Call): Int =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) call.details.state else call.state

  private fun tentar(oQue: String, bloco: () -> Unit) {
    try {
      bloco()
    } catch (e: Throwable) {
      Log.w(TAG, "Não foi possível $oQue", e)
    }
  }

  // Throwable de propósito: nem um NoSuchMethodError pode derrubar o serviço no meio da ligação.
  private fun seguro(onde: String, bloco: () -> Unit) {
    try {
      bloco()
    } catch (e: Throwable) {
      Log.w(TAG, "Falha em $onde", e)
    }
  }

  companion object {
    private const val TAG = "SaposLigacao"
  }
}
