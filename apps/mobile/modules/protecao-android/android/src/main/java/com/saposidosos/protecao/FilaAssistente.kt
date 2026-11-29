package com.saposidosos.protecao

/**
 * Fila em memória das ligações que a triagem mandou para a assistente.
 * Quando o app abre, consome a marca para saber que a ligação já está com a assistente.
 */
object FilaAssistente {
  private const val VALIDADE_MS = 10_000L

  // Número nulo (oculto) também é marcado; a chave é o próprio número ou nulo.
  private val marcas = HashMap<String?, Long>()

  @Synchronized
  fun marcar(numero: String?, agoraMs: Long = System.currentTimeMillis()) {
    marcas[numero] = agoraMs
  }

  /** Devolve true uma única vez, se o número foi marcado há no máximo 10 s. */
  @Synchronized
  fun consumir(numero: String?, agoraMs: Long = System.currentTimeMillis()): Boolean {
    val marcadoEm = marcas.remove(numero) ?: return false
    return agoraMs - marcadoEm <= VALIDADE_MS
  }

  @Synchronized
  fun limpar() = marcas.clear()
}
