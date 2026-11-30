package com.saposidosos.protecao

/**
 * Evita o vigia mandar para o início sem parar quando o próprio app não sobe (quebrou, foi
 * desinstalado no meio). Três idas ao início em 15 s sem ver o app → suspende até o app aparecer.
 */
class ProtecaoCiclo(private val agoraMs: () -> Long) {
  private val inicios = ArrayDeque<Long>()
  private var suspenso = false

  /** Devolve `false` quando o vigia deve parar de mandar para o início. */
  fun registrarInicio(): Boolean {
    if (suspenso) return false
    val agora = agoraMs()
    while (inicios.isNotEmpty() && agora - inicios.first() > JANELA_MS) inicios.removeFirst()
    inicios.addLast(agora)
    if (inicios.size >= LIMITE) {
      suspenso = true
      return false
    }
    return true
  }

  fun viuOApp() {
    suspenso = false
    inicios.clear()
  }

  companion object {
    private const val LIMITE = 3
    private const val JANELA_MS = 15_000L
  }
}
