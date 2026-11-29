package com.saposidosos.protecao

/**
 * Fila em memória das ligações que a triagem mandou para a assistente.
 * Quando o app abre, consome a marca para saber que a ligação já está com a assistente.
 *
 * Também lembra quais ligações *nós* silenciamos (até a ligação sair ou 5 min): se o fluxo da
 * assistente não começar, essas precisam tocar mesmo com o pedido de silêncio do Android.
 */
object FilaAssistente {
  private const val VALIDADE_MS = 10_000L
  private const val VALIDADE_SILENCIADA_MS = 300_000L

  // Número nulo (oculto) também é marcado; a chave é o próprio número ou nulo.
  private val marcas = HashMap<String?, Long>()
  private val silenciadas = HashMap<String?, Long>()

  @Synchronized
  fun marcar(numero: String?, agoraMs: Long = System.currentTimeMillis()) {
    marcas[numero] = agoraMs
    silenciadas[numero] = agoraMs
  }

  /** Devolve true uma única vez, se o número foi marcado há no máximo 10 s. */
  @Synchronized
  fun consumir(numero: String?, agoraMs: Long = System.currentTimeMillis()): Boolean {
    val marcadoEm = marcas.remove(numero) ?: return false
    return agoraMs - marcadoEm <= VALIDADE_MS
  }

  /** Se a triagem silenciou esta ligação para a assistente (não consome). */
  @Synchronized
  fun silenciadaPorNos(numero: String?, agoraMs: Long = System.currentTimeMillis()): Boolean {
    val marcadoEm = silenciadas[numero] ?: return false
    return agoraMs - marcadoEm <= VALIDADE_SILENCIADA_MS
  }

  /** Chamado quando a ligação sai do serviço. */
  @Synchronized
  fun esquecerSilenciada(numero: String?) {
    silenciadas.remove(numero)
  }

  @Synchronized
  fun limpar() {
    marcas.clear()
    silenciadas.clear()
  }
}
