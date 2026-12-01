package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences
import java.security.MessageDigest
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * Código fixo de 4 dígitos que o responsável usa para destravar o celular do idoso.
 * O celular guarda só o sal e o hash (PBKDF2): o código em texto nunca chega aqui nem vai para o log.
 * Cinco erros seguidos travam as tentativas por 5 min; o código certo zera a contagem.
 */
class CodigoDestravar(
  private val prefs: SharedPreferences,
  private val agora: () -> Long,
) {
  enum class Resultado { CERTO, ERRADO, TRAVADO, SEM_CODIGO }

  /** Guarda o sal e o hash vindos da sincronização. Não mexe na contagem de erros nem na trava. */
  fun definir(salBase64: String, hashBase64: String) {
    prefs.edit().putString(SAL, salBase64).putString(HASH, hashBase64).commit()
  }

  /** Há código definido pela família? (O bloqueio do WhatsApp só acontece se houver.) */
  fun existe(): Boolean = prefs.getString(SAL, null) != null && prefs.getString(HASH, null) != null

  fun conferir(codigo: String): Resultado {
    val sal = prefs.getString(SAL, null) ?: return Resultado.SEM_CODIGO
    val hash = prefs.getString(HASH, null) ?: return Resultado.SEM_CODIGO
    val agoraMs = agora()
    if (agoraMs < prefs.getLong(TRAVADO_ATE, 0L)) return Resultado.TRAVADO
    val esperado = runCatching { Base64.getDecoder().decode(hash) }.getOrNull()
    val calculado = runCatching { derivar(codigo, Base64.getDecoder().decode(sal)) }.getOrNull()
    if (esperado != null && calculado != null && MessageDigest.isEqual(esperado, calculado)) {
      prefs.edit().putInt(TENTATIVAS_ERRADAS, 0).commit()
      return Resultado.CERTO
    }
    val tentativas = prefs.getInt(TENTATIVAS_ERRADAS, 0) + 1
    val edicao = prefs.edit()
    if (tentativas >= TENTATIVAS) {
      edicao.putInt(TENTATIVAS_ERRADAS, 0).putLong(TRAVADO_ATE, agoraMs + TRAVA_MS)
    } else {
      edicao.putInt(TENTATIVAS_ERRADAS, tentativas)
    }
    edicao.commit()
    return Resultado.ERRADO
  }

  private fun derivar(codigo: String, sal: ByteArray): ByteArray =
    SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
      .generateSecret(PBEKeySpec(codigo.toCharArray(), sal, ITERACOES, 256))
      .encoded

  companion object {
    const val TENTATIVAS = 5
    const val TRAVA_MS = 5 * 60_000L
    private const val ITERACOES = 100_000
    private const val ARQUIVO = "codigo_destravar"
    private const val SAL = "sal"
    private const val HASH = "hash"
    private const val TENTATIVAS_ERRADAS = "tentativas"
    private const val TRAVADO_ATE = "travado_ate"

    fun abrir(context: Context): CodigoDestravar =
      CodigoDestravar(context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE)) { System.currentTimeMillis() }
  }
}
