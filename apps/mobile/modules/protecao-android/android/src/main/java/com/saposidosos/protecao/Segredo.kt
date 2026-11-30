package com.saposidosos.protecao

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Guarda a chave do TOTP cifrada (AES/GCM) com uma chave do Android Keystore.
 * A chave do TOTP nunca vai para o JavaScript depois da configuração, nem para log ou servidor.
 */
object Segredo {
  private const val ALIAS = "sapos_totp"
  private const val PREFS = "protecao_segredo"
  private const val CAMPO = "totp"

  /** Só conta a chave que ainda dá para decifrar (o Keystore não vai junto num backup restaurado). */
  fun existe(context: Context): Boolean = ler(context) != null

  fun ler(context: Context): ByteArray? {
    val guardado = prefs(context).getString(CAMPO, null) ?: return null
    return try {
      val dados = Base64.decode(guardado, Base64.NO_WRAP)
      val cifra = Cipher.getInstance("AES/GCM/NoPadding")
      cifra.init(Cipher.DECRYPT_MODE, chave(), GCMParameterSpec(128, dados, 0, 12))
      cifra.doFinal(dados, 12, dados.size - 12)
    } catch (e: Exception) {
      null
    }
  }

  fun gravar(context: Context, segredo: ByteArray) {
    val cifra = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, chave()) }
    val dados = cifra.iv + cifra.doFinal(segredo)
    prefs(context).edit().putString(CAMPO, Base64.encodeToString(dados, Base64.NO_WRAP)).commit()
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun chave(): SecretKey {
    val loja = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (loja.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val gerador = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    gerador.init(
      KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build(),
    )
    return gerador.generateKey()
  }
}

/** O bloqueio deste aparelho, com a chave do responsável guardada no Keystore. */
fun bloqueioDoAparelho(context: Context): Bloqueio = Bloqueio(
  context.getSharedPreferences("protecao_bloqueio", Context.MODE_PRIVATE),
  { System.currentTimeMillis() },
  { Segredo.ler(context) },
)
