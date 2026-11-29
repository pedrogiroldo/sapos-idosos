// callAudioState/setAudioRoute estão obsoletos no API 34, mas seguem válidos e cobrem o API 29+ (ver rotear).
@file:Suppress("DEPRECATION")

package com.saposidosos.protecao

import android.media.AudioManager
import android.telecom.CallAudioState
import android.telecom.InCallService

/**
 * Enquanto a assistente conversa, o idoso não pode ouvir nem ser ouvido: microfone mudo,
 * áudio no fone de ouvido (não no viva-voz nem no Bluetooth) e volume da ligação no mínimo.
 * [restaurar] devolve tudo como estava. O volume de antes fica em disco ([GuardaVolume]) para
 * voltar mesmo se o processo morrer no meio. Só na main thread.
 */
class SilencioAssistente(
  private val servico: InCallService,
  private val guarda: GuardaVolume,
  private val log: (String) -> Unit,
) {
  var ativo = false
    private set
  private var volumeAnterior: Int? = null
  private var rotaAnterior: Int? = null

  fun silenciar() {
    if (!ativo) {
      ativo = true
      val rota = servico.callAudioState?.route
      val volume = audio()?.getStreamVolume(AudioManager.STREAM_VOICE_CALL)
      // Com um pendente (o processo morreu abaixado), o atual é o mínimo: vale o guardado.
      if (volume != null) guarda.guardar(volume, rota)
      volumeAnterior = guarda.pendente() ?: volume
      rotaAnterior = rota // a rota é desta ligação; a de uma ligação antiga não vale aqui
    }
    servico.setMuted(true)
    rotear(CallAudioState.ROUTE_EARPIECE)
    volumeMinimo()
    log("áudio silenciado: rota anterior=${nomeRota(rotaAnterior)} volume anterior=$volumeAnterior")
  }

  /** O Android pode mudar a rota sozinho (fone Bluetooth ligou); enquanto ativo, refaz o silêncio. */
  fun aoMudarAudio(estado: CallAudioState?) {
    if (!ativo || estado == null) return
    if (!estado.isMuted) servico.setMuted(true)
    if (estado.route != CallAudioState.ROUTE_EARPIECE) rotear(CallAudioState.ROUTE_EARPIECE)
    volumeMinimo()
  }

  /**
   * O volume primeiro, ainda com a rota no fone de ouvido em que foi abaixado (o volume é por
   * saída); depois o microfone e a rota. Cada passo protegido: um não impede o outro.
   * O pendente só sai do disco se há ligação viva e a rota é o fone do aparelho
   * ([GuardaVolume.podeLimparAoRestaurar]); senão o Android pode ter gravado o volume em outra saída,
   * e [restaurarPendente] confere na próxima ligação.
   */
  fun restaurar(haLigacaoViva: Boolean) {
    if (!ativo) return
    ativo = false
    val volume = volumeAnterior
    val rotaFone = servico.callAudioState?.route == CallAudioState.ROUTE_EARPIECE
    tentar("volume") { volume?.let { audio()?.setStreamVolume(AudioManager.STREAM_VOICE_CALL, it, 0) } }
    val comLigacao = GuardaVolume.podeLimparAoRestaurar(rotaFone, haLigacaoViva)
    if (comLigacao) guarda.limpar()
    tentar("microfone") { servico.setMuted(false) }
    tentar("rota") { rotaAnterior?.let { if (it != CallAudioState.ROUTE_EARPIECE) rotear(it) } }
    log("áudio restaurado: rota=${nomeRota(rotaAnterior)} volume=$volume${if (comLigacao) "" else " (pendente até a próxima ligação)"}")
    rotaAnterior = null
    volumeAnterior = null
  }

  /**
   * Volume que ficou abaixado (o processo morreu no meio do fluxo, ou a ligação acabou antes de
   * devolvermos). Só com uma ligação no fone de ouvido, a saída em que foi abaixado; senão espera a
   * próxima mudança de áudio. `desmutar`: ligação que sobreviveu a um processo que a deixou muda.
   */
  fun restaurarPendente(desmutar: Boolean = false) {
    if (ativo) return
    val pendente = guarda.pendente() ?: return
    val estado = servico.callAudioState ?: return
    if (desmutar && estado.isMuted) tentar("microfone") { servico.setMuted(false) }
    if (estado.route != CallAudioState.ROUTE_EARPIECE) return
    val audio = audio() ?: return
    val atual = audio.getStreamVolume(AudioManager.STREAM_VOICE_CALL)
    val volume = guarda.aRestaurar(atual, audio.getStreamMinVolume(AudioManager.STREAM_VOICE_CALL))
    if (volume != null) audio.setStreamVolume(AudioManager.STREAM_VOICE_CALL, volume, 0)
    guarda.limpar()
    log("volume pendente ($pendente): ${if (volume != null) "restaurado" else "o idoso já mudou para $atual; mantido"}")
  }

  /**
   * `setAudioRoute` está obsoleto no API 34 (troca por `requestCallEndpointChange`), mas continua
   * funcionando e cobre do API 29 em diante com uma chamada só; o novo exigiria rastrear os endpoints.
   */
  fun rotear(rota: Int) {
    val suportadas = servico.callAudioState?.supportedRouteMask ?: rota
    if (suportadas and rota == 0) {
      log("rota ${nomeRota(rota)} indisponível (máscara=$suportadas)")
      return
    }
    servico.setAudioRoute(rota)
  }

  private fun volumeMinimo() {
    val audio = audio() ?: return
    val minimo = audio.getStreamMinVolume(AudioManager.STREAM_VOICE_CALL)
    audio.setStreamVolume(AudioManager.STREAM_VOICE_CALL, minimo, 0)
    log("volume da ligação=${audio.getStreamVolume(AudioManager.STREAM_VOICE_CALL)} (mínimo=$minimo)")
  }

  private inline fun tentar(oQue: String, bloco: () -> Unit) {
    try {
      bloco()
    } catch (e: Exception) {
      log("falha ao restaurar $oQue: ${e.javaClass.simpleName}: ${e.message}")
    }
  }

  private fun audio(): AudioManager? = servico.getSystemService(AudioManager::class.java)

  companion object {
    fun nomeRota(rota: Int?): String = when (rota) {
      null -> "?"
      CallAudioState.ROUTE_EARPIECE -> "fone"
      CallAudioState.ROUTE_SPEAKER -> "viva-voz"
      CallAudioState.ROUTE_BLUETOOTH -> "bluetooth"
      CallAudioState.ROUTE_WIRED_HEADSET -> "fone-com-fio"
      else -> rota.toString()
    }
  }
}
