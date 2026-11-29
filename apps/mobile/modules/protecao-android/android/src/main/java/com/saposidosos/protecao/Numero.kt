package com.saposidosos.protecao

object Numero {
  /** Devolve o número em E.164 (`+55...`) ou `null` se não parecer um número brasileiro. */
  fun normalizar(bruto: String?): String? {
    if (bruto == null) return null
    // Com "+", só vale o código do Brasil; "+1415..." não pode virar um número brasileiro.
    val internacional = bruto.trimStart().startsWith("+")
    if (internacional && !bruto.filter { it.isDigit() }.startsWith("55")) return null
    var d = bruto.filter { it.isDigit() }
    if (d.startsWith("0")) {
      d = when (d.length) {
        13, 14 -> d.substring(3) // 0 + operadora de 2 dígitos
        11, 12 -> d.substring(1)
        else -> return null
      }
    }
    return when {
      d.length in 10..11 -> "+55$d"
      d.length in 12..13 && d.startsWith("55") -> "+$d"
      else -> null
    }
  }

  /**
   * Compara dois números sem exigir que sejam brasileiros: iguais se normalizam para o mesmo
   * E.164 ou se têm os mesmos dígitos (sem "+" nem zeros à esquerda). Nulo ou vazio nunca casa.
   */
  fun mesmoNumero(a: String?, b: String?): Boolean {
    val da = digitos(a)
    val db = digitos(b)
    if (da.isEmpty() || db.isEmpty()) return false
    val na = normalizar(a)
    if (na != null && na == normalizar(b)) return true
    return da == db
  }

  private fun digitos(bruto: String?): String =
    bruto?.filter { it.isDigit() }?.trimStart('0') ?: ""
}
