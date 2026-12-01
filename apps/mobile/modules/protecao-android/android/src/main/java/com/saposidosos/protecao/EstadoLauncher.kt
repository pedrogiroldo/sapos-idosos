package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences

/** Estado pequeno do launcher que o Kotlin precisa ler sem a UI (SharedPreferences `launcher_estado`). */
class EstadoLauncher(
  private val prefs: SharedPreferences,
  private val agoraMs: () -> Long = System::currentTimeMillis,
) {
  /** A explicação "Falta só um toque" já apareceu uma vez. */
  var explicouSalvarRede: Boolean
    get() = prefs.getBoolean(EXPLICOU, false)
    set(v) {
      prefs.edit().putBoolean(EXPLICOU, v).apply()
    }

  /**
   * Enquanto o app espera a resposta de "Salvar esta rede?" ou a janelinha "Internet" (internet do
   * chip) está aberta, o vigia libera essa janela do Android.
   * Expira sozinha em 2 minutos: se o app morrer com a janela aberta, as Configurações não ficam
   * liberadas para sempre.
   */
  var janelaWifiLiberada: Boolean
    get() = agoraMs() < prefs.getLong(JANELA_WIFI_ATE, 0L)
    set(v) {
      prefs.edit().putLong(JANELA_WIFI_ATE, if (v) agoraMs() + JANELA_WIFI_MS else 0L).commit()
    }

  /** O bloqueio de telas está ligado. O vigia só age com ele ligado. */
  var ativo: Boolean
    get() = prefs.getBoolean(ATIVO, false)
    set(v) {
      prefs.edit().putBoolean(ATIVO, v).commit()
    }

  /**
   * Ao acender a tela, a trava do Android ("Deslizar") estava na frente. Sem senha, o Android não
   * diferencia "Nenhum" de "Deslizar"; o vigia guarda o que viu para o passo do preparo voltar.
   */
  var viuTravaDoAndroid: Boolean
    get() = prefs.getBoolean(VIU_TRAVA, false)
    set(v) {
      prefs.edit().putBoolean(VIU_TRAVA, v).apply()
    }

  companion object {
    private const val ATIVO = "bloqueioAtivo"
    private const val VIU_TRAVA = "viuTravaDoAndroid"
    const val ARQUIVO = "launcher_estado"
    private const val EXPLICOU = "explicouSalvarRede"
    private const val JANELA_WIFI_ATE = "janelaWifiAte"
    private const val JANELA_WIFI_MS = 120_000L

    fun abrir(context: Context) =
      EstadoLauncher(context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE))
  }
}
