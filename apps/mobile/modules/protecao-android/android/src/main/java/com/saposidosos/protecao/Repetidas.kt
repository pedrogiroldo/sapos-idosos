package com.saposidosos.protecao

import android.content.SharedPreferences
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Conjunto dos hashes das últimas mensagens (nunca o texto). Com `prefs`, fica gravado e vale
 * depois de reiniciar o celular. Usado para cada mensagem ser analisada uma vez só ("vistas") e
 * para tirar do contexto as mensagens que já causaram um bloqueio ("tratadas").
 */
class Repetidas(
  private val limite: Int = 200,
  private val prefs: SharedPreferences? = null,
  private val chave: String = "vistas",
  private val hash: (String) -> String = ::sha256,
) {
  private val hashes = LinkedHashSet<String>(
    prefs?.getString(chave, null)?.split(SEPARADOR)?.filter { it.isNotEmpty() } ?: emptyList(),
  )

  fun novas(textos: List<String>): List<String> {
    val novas = textos.filter { hashes.add(hash(it)) }
    if (novas.isNotEmpty()) cortarEGravar()
    return novas
  }

  fun marcar(textos: List<String>) {
    textos.forEach { hashes.add(hash(it)) }
    cortarEGravar()
  }

  fun contem(texto: String): Boolean = hash(texto) in hashes

  private fun cortarEGravar() {
    while (hashes.size > limite) hashes.remove(hashes.first())
    prefs?.edit()?.putString(chave, hashes.joinToString(SEPARADOR))?.commit()
  }

  companion object {
    private const val SEPARADOR = ","
  }
}

fun sha256(texto: String): String =
  MessageDigest.getInstance("SHA-256").digest(texto.toByteArray()).joinToString("") { "%02x".format(it) }

/** Hash com um sal sorteado uma vez por aparelho: os hashes gravados não dão para ser testados contra um dicionário. */
fun hashComSal(prefs: SharedPreferences): (String) -> String {
  val sal = prefs.getString("sal", null) ?: ByteArray(16).also { SecureRandom().nextBytes(it) }
    .joinToString("") { "%02x".format(it) }
    .also { prefs.edit().putString("sal", it).commit() }
  return { texto -> sha256(sal + texto) }
}
