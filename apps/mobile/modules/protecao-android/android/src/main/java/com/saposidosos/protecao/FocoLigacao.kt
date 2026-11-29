package com.saposidosos.protecao

import android.telecom.Call
import android.telecom.CallAudioState

// Só constantes de Call e CallAudioState: o compilador copia os números, e isto roda na JVM.

/** Estado do Telecom (`Call.STATE_*`) para a tela; `null` quando não há nada a mostrar. */
fun estadoCallDe(state: Int): EstadoCall? = when (state) {
  Call.STATE_RINGING, Call.STATE_SIMULATED_RINGING -> EstadoCall.TOCANDO
  Call.STATE_DIALING,
  Call.STATE_CONNECTING,
  Call.STATE_SELECT_PHONE_ACCOUNT,
  Call.STATE_PULLING_CALL -> EstadoCall.DISCANDO
  Call.STATE_ACTIVE -> EstadoCall.ATIVA
  Call.STATE_HOLDING -> EstadoCall.ESPERA
  Call.STATE_DISCONNECTING, Call.STATE_DISCONNECTED -> EstadoCall.DESCONECTADA
  else -> null // STATE_NEW, STATE_AUDIO_PROCESSING
}

private val PRIORIDADE = listOf(EstadoCall.TOCANDO, EstadoCall.DISCANDO, EstadoCall.ATIVA, EstadoCall.ESPERA)

/**
 * Ligação que a tela mostra: a que toca (segunda ligação), depois a que chama, a ativa e, por fim,
 * a que está em espera. Ligações bloqueadas como golpe nunca aparecem.
 */
fun <T> focoEntre(chamadas: List<T>, estado: (T) -> EstadoCall?, bloqueada: (T) -> Boolean): T? {
  val visiveis = chamadas.filterNot(bloqueada)
  for (alvo in PRIORIDADE) visiveis.firstOrNull { estado(it) == alvo }?.let { return it }
  return null
}

/** Botão de viva-voz: liga o alto-falante; ao desligar, volta para o Bluetooth se houver, senão para o fone. */
fun proximaRota(rotaAtual: Int, rotasSuportadas: Int): Int = when {
  rotaAtual != CallAudioState.ROUTE_SPEAKER -> CallAudioState.ROUTE_SPEAKER
  rotasSuportadas and CallAudioState.ROUTE_BLUETOOTH != 0 -> CallAudioState.ROUTE_BLUETOOTH
  else -> CallAudioState.ROUTE_WIRED_OR_EARPIECE
}
