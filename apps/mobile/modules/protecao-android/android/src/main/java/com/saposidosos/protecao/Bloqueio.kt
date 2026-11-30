package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences

/** Quem confere o código de liberar: o código de destravar que a família define no app dela. */
interface Liberador {
  /** Há código definido? Sem ele, ninguém conseguiria liberar. */
  fun existe(): Boolean
  fun conferir(codigo: String): Bloqueio.Resultado
}

/**
 * Estado da pausa do WhatsApp, Facebook e SMS depois de um golpe (das regras ou da IA).
 * Fica em SharedPreferences: vale depois de reiniciar o app ou o celular.
 * Só o responsável libera, com o mesmo código de destravar de 4 dígitos que ele vê e troca no app
 * dele (CodigoDestravar). A contagem de erros e a trava de 5 min são as do CodigoDestravar.
 */
class Bloqueio(
  private val prefs: SharedPreferences,
  private val agora: () -> Long,
  private val liberador: Liberador,
) {
  enum class Resultado { LIBERADO, CODIGO_ERRADO, TRAVADO }

  // Sem código (backup restaurado em outro aparelho, celular despareado) ninguém conseguiria
  // liberar: o aparelho volta a ficar livre.
  fun bloqueado(): Boolean = prefs.getBoolean(BLOQUEADO, false) && liberador.existe()
  fun motivo(): String? = prefs.getString(MOTIVO, null)
  fun frase(): String? = prefs.getString(FRASE, null)

  /**
   * Sem código da família, ninguém conseguiria liberar: então não bloqueia.
   * `conversa` é o hash do título da conversa (nunca o nome). Logo depois de uma liberação, a
   * conversa que tinha causado o bloqueio tem 5 min de carência: o responsável acabou de conferir.
   */
  fun bloquear(motivo: String, frase: String, conversa: String = ""): Boolean {
    if (!liberador.existe()) return false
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
    // Sem bloqueio não há o que liberar, e nenhuma tentativa é gasta.
    if (!prefs.getBoolean(BLOQUEADO, false)) return Resultado.LIBERADO
    val resultado = liberador.conferir(codigo)
    if (resultado != Resultado.LIBERADO) return resultado
    prefs.edit()
      .putBoolean(BLOQUEADO, false)
      .remove(MOTIVO)
      .remove(FRASE)
      .putString(LIBERADA_CONVERSA, prefs.getString(CONVERSA, ""))
      .putLong(LIBERADA_EM, agora())
      .commit()
    return Resultado.LIBERADO
  }

  companion object {
    const val CARENCIA_MS = 5 * 60_000L
    private const val CONVERSA = "conversa"
    private const val LIBERADA_CONVERSA = "liberada_conversa"
    private const val LIBERADA_EM = "liberada_em"
    private const val BLOQUEADO = "bloqueado"
    private const val DESDE = "desde"
    private const val MOTIVO = "motivo"
    private const val FRASE = "frase"
  }
}

/** O bloqueio deste aparelho, liberado pelo código de destravar da família. */
fun bloqueioDoAparelho(context: Context): Bloqueio {
  val destravar = CodigoDestravar.abrir(context)
  return Bloqueio(
    context.getSharedPreferences("protecao_bloqueio", Context.MODE_PRIVATE),
    { System.currentTimeMillis() },
    object : Liberador {
      override fun existe() = destravar.existe()
      override fun conferir(codigo: String) = when (destravar.conferir(codigo)) {
        CodigoDestravar.Resultado.CERTO -> Bloqueio.Resultado.LIBERADO
        CodigoDestravar.Resultado.TRAVADO -> Bloqueio.Resultado.TRAVADO
        CodigoDestravar.Resultado.ERRADO, CodigoDestravar.Resultado.SEM_CODIGO -> Bloqueio.Resultado.CODIGO_ERRADO
      }
    },
  )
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
