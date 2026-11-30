package com.saposidosos.protecao

/** Regras puras do toque do alarme. */
object DecisaoAlarme {
  const val ADIAR_MINUTOS = 10
  const val TOCAR_NO_MAXIMO_MINUTOS = 10

  // AudioManager.MODE_IN_CALL = 2, MODE_IN_COMMUNICATION = 3 (valores fixos da API).
  private const val EM_LIGACAO = 2
  private const val EM_CHAMADA_VOIP = 3

  /** Durante uma ligação o alarme espera ela acabar, sem interromper a conversa. */
  fun podeTocarAgora(modoAudio: Int): Boolean = modoAudio != EM_LIGACAO && modoAudio != EM_CHAMADA_VOIP
}
