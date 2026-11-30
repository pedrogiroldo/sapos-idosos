package com.saposidosos.protecao

/** Árvore simplificada da tela (vem de AccessibilityNodeInfo), para testar sem Android. */
data class No(val id: String?, val texto: String?, val filhos: List<No>)

/**
 * Uma mensagem recebida e o horário da bolha ("21:17"). A identidade é texto + horário: o mesmo
 * texto repetido mais tarde é outra mensagem, e rolar a conversa não muda o horário.
 */
data class Recebida(val texto: String, val hora: String?) {
  val chave: String get() = "${hora.orEmpty()}|$texto"
}

/** O que a tela da conversa mostra: o título e as mensagens recebidas visíveis, em ordem. */
data class Leitura(val conversa: String?, val recebidas: List<Recebida>)

object ExtratorWhatsapp {
  // IDs da tela do WhatsApp conferidos no Galaxy A57 (29/11/2026). Mudam entre versões do WhatsApp:
  // se a leitura parar, compare com um `uiautomator dump` novo e troque aqui.
  private const val TITULO = "com.whatsapp:id/conversation_contact_name"
  private const val TEXTO = "com.whatsapp:id/message_text"
  // Só as mensagens enviadas pelo idoso têm o indicador de status (os tiques).
  private const val STATUS = "com.whatsapp:id/status"
  private const val LINHA = "com.whatsapp:id/conversation_row_"
  private const val HORA = "com.whatsapp:id/date"

  fun extrair(raiz: No): Leitura {
    var titulo: String? = null
    val recebidas = mutableListOf<Recebida>()
    fun visitar(no: No) {
      if (no.id == TITULO && titulo == null) titulo = no.texto
      if (no.id?.startsWith(LINHA) == true) {
        val texto = primeiro(no) { it.id == TEXTO && !it.texto.isNullOrBlank() }?.texto
        if (texto != null && primeiro(no) { it.id == STATUS } == null) {
          recebidas += Recebida(texto, primeiro(no) { it.id == HORA }?.texto)
        }
        return
      }
      no.filhos.forEach(::visitar)
    }
    visitar(raiz)
    if (recebidas.isEmpty() && primeiro(raiz) { it.id == TEXTO } == null) return Leitura(null, emptyList())
    return Leitura(titulo, recebidas)
  }

  private fun primeiro(no: No, teste: (No) -> Boolean): No? {
    if (teste(no)) return no
    for (filho in no.filhos) primeiro(filho, teste)?.let { return it }
    return null
  }
}

/**
 * Mensagens que vão para as regras e a IA: todas as novas e, antes delas, as anteriores até somar
 * pelo menos [minimo] (para pegar o golpe dividido em várias mensagens). Nunca deixa uma nova de fora.
 */
fun contextoDaLeitura(livres: List<Recebida>, chavesNovas: Set<String>, minimo: Int = 5): List<Recebida> {
  val primeiraNova = livres.indexOfFirst { it.chave in chavesNovas }
  val inicio = if (primeiraNova < 0) livres.size - minimo else minOf(primeiraNova, livres.size - minimo)
  return livres.drop(maxOf(inicio, 0))
}
