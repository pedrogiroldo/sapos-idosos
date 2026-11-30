package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences

/** Estado pequeno do launcher que o Kotlin precisa ler sem a UI (SharedPreferences `launcher_estado`). */
class EstadoLauncher(private val prefs: SharedPreferences) {
  /** A explicação "Falta só um toque" já apareceu uma vez. */
  var explicouSalvarRede: Boolean
    get() = prefs.getBoolean(EXPLICOU, false)
    set(v) {
      prefs.edit().putBoolean(EXPLICOU, v).apply()
    }

  /** Enquanto o app espera a resposta de "Salvar esta rede?", o vigia libera a janela do Android. */
  var janelaWifiLiberada: Boolean
    get() = prefs.getBoolean(JANELA_WIFI, false)
    set(v) {
      prefs.edit().putBoolean(JANELA_WIFI, v).commit()
    }

  /** O bloqueio de telas está ligado. O vigia só age com ele ligado. */
  var ativo: Boolean
    get() = prefs.getBoolean(ATIVO, false)
    set(v) {
      prefs.edit().putBoolean(ATIVO, v).commit()
    }

  companion object {
    private const val ATIVO = "bloqueioAtivo"
    const val ARQUIVO = "launcher_estado"
    private const val EXPLICOU = "explicouSalvarRede"
    private const val JANELA_WIFI = "janelaWifiLiberada"

    fun abrir(context: Context) =
      EstadoLauncher(context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE))
  }
}
