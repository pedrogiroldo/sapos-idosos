// callAudioState/setAudioRoute estão obsoletos no API 34, mas seguem válidos e cobrem o API 29+ (ver rotear).
@file:Suppress("DEPRECATION")

package com.saposidosos.protecao

import android.media.AudioManager
import android.telecom.CallAudioState
import android.telecom.InCallService

/**
 * Enquanto a assistente conversa, o idoso não pode ouvir nem ser ouvido: microfone mudo,
 * áudio no fone de ouvido (não no viva-voz nem no Bluetooth) e volume da ligação no mínimo.
 * [restaurar] devolve tudo como estava. Só na main thread.
 */
class SilencioAssistente(private val servico: InCallService, private val log: (String) -> Unit) {
  var ativo = false
    private set
  private var volumeAnterior: Int? = null
  private var rotaAnterior: Int? = null

  fun silenciar() {
    if (!ativo) {
      ativo = true
      rotaAnterior = servico.callAudioState?.route
      volumeAnterior = audio()?.getStreamVolume(AudioManager.STREAM_VOICE_CALL)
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

  fun restaurar() {
    if (!ativo) return
    ativo = false
    servico.setMuted(false)
    rotaAnterior?.let { if (it != CallAudioState.ROUTE_EARPIECE) rotear(it) }
    volumeAnterior?.let { audio()?.setStreamVolume(AudioManager.STREAM_VOICE_CALL, it, 0) }
    log("áudio restaurado: rota=${nomeRota(rotaAnterior)} volume=$volumeAnterior")
    rotaAnterior = null
    volumeAnterior = null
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
