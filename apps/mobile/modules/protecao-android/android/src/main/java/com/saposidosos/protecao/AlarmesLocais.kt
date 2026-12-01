package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/** `repetir`: todoDia | semana | umaVez | dias. `dias`: 0 = domingo … 6 = sábado. */
data class AlarmeLocal(
  val id: String,
  val hora: Int,
  val minuto: Int,
  val repetir: String,
  val dias: List<Int>,
  val ligado: Boolean,
)

/**
 * Alarmes do launcher (até 4). Guardados em SharedPreferences (`launcher_alarmes`) como
 * `{"versao":1,"alarmes":[...]}` para os receptores agendarem e tocarem sem a UI.
 */
class AlarmesLocais(private val prefs: SharedPreferences) {
  fun lista(): List<AlarmeLocal> {
    val texto = prefs.getString(CHAVE, null) ?: return emptyList()
    return try {
      val array = JSONObject(texto).getJSONArray("alarmes")
      (0 until array.length()).map { i ->
        val a = array.getJSONObject(i)
        val dias = a.getJSONArray("dias")
        AlarmeLocal(
          id = a.getString("id"),
          hora = a.getInt("hora"),
          minuto = a.getInt("minuto"),
          repetir = a.getString("repetir"),
          dias = (0 until dias.length()).map { dias.getInt(it) },
          ligado = a.getBoolean("ligado"),
        )
      }
    } catch (e: Exception) {
      emptyList()
    }
  }

  /** Grava a lista toda. Devolve `false` (sem alterar nada) se passar do máximo ou houver alarme inválido. */
  fun gravar(lista: List<AlarmeLocal>): Boolean {
    if (lista.size > MAXIMO || !lista.all(::valido)) return false
    val array = JSONArray()
    lista.forEach { a ->
      array.put(
        JSONObject()
          .put("id", a.id)
          .put("hora", a.hora)
          .put("minuto", a.minuto)
          .put("repetir", a.repetir)
          .put("dias", JSONArray(a.dias))
          .put("ligado", a.ligado),
      )
    }
    val json = JSONObject().put("versao", 1).put("alarmes", array)
    return prefs.edit().putString(CHAVE, json.toString()).commit()
  }

  fun acharPorId(id: String): AlarmeLocal? = lista().firstOrNull { it.id == id }

  /** Um alarme "só uma vez" desliga depois de tocar, mas continua na lista. */
  fun desligarSeUmaVez(id: String) {
    val atual = lista()
    if (atual.none { it.id == id && it.repetir == "umaVez" && it.ligado }) return
    gravar(atual.map { if (it.id == id) it.copy(ligado = false) else it })
  }

  private fun valido(a: AlarmeLocal): Boolean =
    a.hora in 0..23 &&
      a.minuto in 0..59 &&
      a.repetir in REPETICOES &&
      a.dias.all { it in 0..6 } &&
      (a.repetir != "dias" || a.dias.isNotEmpty())

  companion object {
    const val ARQUIVO = "launcher_alarmes"
    const val MAXIMO = 4
    private const val CHAVE = "alarmes"
    private val REPETICOES = setOf("todoDia", "semana", "umaVez", "dias")

    fun abrir(context: Context) =
      AlarmesLocais(context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE))
  }
}
