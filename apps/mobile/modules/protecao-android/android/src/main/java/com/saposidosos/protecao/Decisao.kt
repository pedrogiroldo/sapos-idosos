package com.saposidosos.protecao

enum class Regra { AVISAR, BLOQUEAR }

sealed class Decisao {
  object Permitir : Decisao()
  data class Avisar(val numero: String, val tipo: String) : Decisao()
  data class Bloquear(val numero: String, val tipo: String) : Decisao()
  /** Número fora da base: a assistente na nuvem atende. `numero` é nulo se oculto ou não normalizável. */
  data class Assistente(val numero: String?) : Decisao()
}

fun decidir(
  numeroBruto: String?,
  base: Map<String, String>,
  regra: Regra,
  podeAvisar: Boolean,
  assistenteAtiva: Boolean = false,
): Decisao {
  val numero = Numero.normalizar(numeroBruto)
  // A base sempre ganha da assistente; fora dela, a assistente atende (se ativa).
  val tipo = numero?.let { base[it] }
  if (numero == null || tipo == null) {
    return if (assistenteAtiva) Decisao.Assistente(numero) else Decisao.Permitir
  }
  return when (regra) {
    Regra.BLOQUEAR -> Decisao.Bloquear(numero, tipo)
    Regra.AVISAR -> if (podeAvisar) Decisao.Avisar(numero, tipo) else Decisao.Permitir
  }
}
