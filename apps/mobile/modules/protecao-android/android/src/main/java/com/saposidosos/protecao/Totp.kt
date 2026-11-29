package com.saposidosos.protecao

import java.nio.ByteBuffer
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** Código de 6 dígitos que muda a cada 30 s (RFC 6238, HMAC-SHA1), igual ao Google Authenticator. */
object Totp {
  const val PERIODO_S = 30L
  private const val TOLERANCIA = 2 // ±2 períodos = 1 min de diferença de relógio
  private val SEIS_DIGITOS = Regex("^\\d{6}$")

  fun codigo(segredo: ByteArray, periodo: Long): String {
    val mac = Mac.getInstance("HmacSHA1").apply { init(SecretKeySpec(segredo, "HmacSHA1")) }
    val hash = mac.doFinal(ByteBuffer.allocate(8).putLong(periodo).array())
    // Truncamento dinâmico (RFC 4226, 5.3).
    val inicio = hash[hash.size - 1].toInt() and 0x0f
    val binario = ((hash[inicio].toInt() and 0x7f) shl 24) or
      ((hash[inicio + 1].toInt() and 0xff) shl 16) or
      ((hash[inicio + 2].toInt() and 0xff) shl 8) or
      (hash[inicio + 3].toInt() and 0xff)
    return (binario % 1_000_000).toString().padStart(6, '0')
  }

  /** O período em que o código bate (e que ainda não foi usado), ou null. */
  fun periodoValido(segredo: ByteArray, codigo: String, agoraSeg: Long, ultimoUsado: Long): Long? {
    if (!SEIS_DIGITOS.matches(codigo)) return null
    val atual = agoraSeg / PERIODO_S
    return (atual - TOLERANCIA..atual + TOLERANCIA).firstOrNull { p -> p > ultimoUsado && codigo(segredo, p) == codigo }
  }
}

/** Base32 da RFC 4648, sem padding: o formato da chave no Google Authenticator. */
object Base32 {
  private const val ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

  fun codificar(bytes: ByteArray): String {
    val saida = StringBuilder()
    var buffer = 0
    var bits = 0
    for (b in bytes) {
      buffer = (buffer shl 8) or (b.toInt() and 0xff)
      bits += 8
      while (bits >= 5) {
        saida.append(ALFABETO[(buffer shr (bits - 5)) and 0x1f])
        bits -= 5
      }
    }
    if (bits > 0) saida.append(ALFABETO[(buffer shl (5 - bits)) and 0x1f])
    return saida.toString()
  }
}
