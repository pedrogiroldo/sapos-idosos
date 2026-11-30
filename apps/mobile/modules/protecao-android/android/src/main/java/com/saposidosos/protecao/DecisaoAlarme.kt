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

  /**
   * Um disparo normal só toca se o alarme ainda existe e está ligado. O adiado ("Tocar de novo em 10
   * minutos") toca mesmo com um "Só uma vez" já desligado, mas não depois de a pessoa apagar o alarme.
   */
  fun deveTocarDisparo(existe: Boolean, ligado: Boolean, adiado: Boolean): Boolean =
    existe && (adiado || ligado)

  /** Adiados que a pessoa cancelou ao gravar: alarmes apagados ou que ela desligou agora. */
  fun adiadosParaCancelar(antes: List<AlarmeLocal>, depois: List<AlarmeLocal>): Set<String> {
    val novos = depois.associateBy { it.id }
    return antes.filter { velho -> novos[velho.id]?.let { velho.ligado && !it.ligado } ?: true }
      .map { it.id }
      .toSet()
  }
}
