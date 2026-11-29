package com.saposidosos.protecao

import java.security.MessageDigest

/** Lembra o hash das últimas mensagens já entregues, para cada uma ser analisada uma vez só. */
class Repetidas(private val limite: Int = 200) {
  private val vistas = LinkedHashSet<String>()

  fun novas(textos: List<String>): List<String> = textos.filter { texto ->
    val chave = sha256(texto)
    if (!vistas.add(chave)) return@filter false
    while (vistas.size > limite) vistas.remove(vistas.first())
    true
  }
}

fun sha256(texto: String): String =
  MessageDigest.getInstance("SHA-256").digest(texto.toByteArray()).joinToString("") { "%02x".format(it) }
