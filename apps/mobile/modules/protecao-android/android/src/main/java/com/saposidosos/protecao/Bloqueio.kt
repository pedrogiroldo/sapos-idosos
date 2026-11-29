package com.saposidosos.protecao

import android.content.SharedPreferences

/**
 * Estado da pausa do WhatsApp, Facebook e SMS depois de um golpe detectado pelas regras.
 * Fica em SharedPreferences: vale depois de reiniciar o app ou o celular.
 * Só o responsável libera, com o código TOTP do Google Authenticator.
 */
class Bloqueio(
  private val prefs: SharedPreferences,
  private val agora: () -> Long,
  private val segredo: () -> ByteArray?,
) {
  enum class Resultado { LIBERADO, CODIGO_ERRADO, TRAVADO }

  // Sem chave legível (backup restaurado em outro aparelho, chave do Keystore perdida) ninguém
  // conseguiria liberar: o aparelho volta a ficar livre e o app pede o cadastro do responsável de novo.
  fun bloqueado(): Boolean = prefs.getBoolean(BLOQUEADO, false) && segredo() != null
  fun motivo(): String? = prefs.getString(MOTIVO, null)
  fun frase(): String? = prefs.getString(FRASE, null)

  /**
   * Sem chave cadastrada, ninguém conseguiria liberar: então não bloqueia.
   * `conversa` é o hash do título da conversa (nunca o nome). Logo depois de uma liberação, a
   * conversa que tinha causado o bloqueio tem 5 min de carência: o responsável acabou de conferir.
   */
  fun bloquear(motivo: String, frase: String, conversa: String = ""): Boolean {
    if (segredo() == null) return false
    if (conversa.isNotEmpty() &&
      conversa == prefs.getString(LIBERADA_CONVERSA, null) &&
      agora() - prefs.getLong(LIBERADA_EM, Long.MIN_VALUE / 2) < CARENCIA_MS
    ) {
      return false
    }
    val edicao = prefs.edit()
      .putBoolean(BLOQUEADO, true)
      .putLong(DESDE, agora())
      .putString(MOTIVO, motivo)
      .putString(FRASE, frase)
    // Só o hash do título, e só quando ele existe.
    if (conversa.isNotEmpty()) edicao.putString(CONVERSA, conversa) else edicao.remove(CONVERSA)
    edicao.commit()
    return true
  }

  fun liberar(codigo: String): Resultado {
    val agoraMs = agora()
    if (agoraMs < prefs.getLong(TRAVADO_ATE, 0L)) return Resultado.TRAVADO
    val chave = segredo() ?: return Resultado.CODIGO_ERRADO
    val periodo = Totp.periodoValido(chave, codigo, agoraMs / 1000, prefs.getLong(ULTIMO_PERIODO, -1L))
    if (periodo == null) {
      val tentativas = prefs.getInt(TENTATIVAS_ERRADAS, 0) + 1
      val edicao = prefs.edit()
      if (tentativas >= TENTATIVAS) {
        edicao.putInt(TENTATIVAS_ERRADAS, 0).putLong(TRAVADO_ATE, agoraMs + TRAVA_MS)
      } else {
        edicao.putInt(TENTATIVAS_ERRADAS, tentativas)
      }
      edicao.commit()
      return Resultado.CODIGO_ERRADO
    }
    prefs.edit()
      .putBoolean(BLOQUEADO, false)
      .remove(MOTIVO)
      .remove(FRASE)
      .putString(LIBERADA_CONVERSA, prefs.getString(CONVERSA, ""))
      .putLong(LIBERADA_EM, agoraMs)
      .putInt(TENTATIVAS_ERRADAS, 0)
      .putLong(ULTIMO_PERIODO, periodo)
      .commit()
    return Resultado.LIBERADO
  }

  companion object {
    const val TENTATIVAS = 5
    const val TRAVA_MS = 5 * 60_000L
    const val CARENCIA_MS = 5 * 60_000L
    private const val CONVERSA = "conversa"
    private const val LIBERADA_CONVERSA = "liberada_conversa"
    private const val LIBERADA_EM = "liberada_em"
    private const val BLOQUEADO = "bloqueado"
    private const val DESDE = "desde"
    private const val MOTIVO = "motivo"
    private const val FRASE = "frase"
    private const val TENTATIVAS_ERRADAS = "tentativas"
    private const val TRAVADO_ATE = "travado_ate"
    private const val ULTIMO_PERIODO = "ultimo_periodo"
  }
}

/** Apps pausados durante o bloqueio. O telefone, a câmera e o próprio app ficam sempre livres. */
object PacotesBloqueados {
  private val FIXOS = listOf(
    "com.whatsapp",
    "com.facebook.katana",
    "com.facebook.orca",
    "com.google.android.apps.messaging",
    "com.samsung.android.messaging",
  )

  fun lista(smsPadrao: String?): List<String> = (FIXOS + listOfNotNull(smsPadrao)).distinct()

  fun pausa(pacote: String, smsPadrao: String?): Boolean = pacote in lista(smsPadrao)
}
