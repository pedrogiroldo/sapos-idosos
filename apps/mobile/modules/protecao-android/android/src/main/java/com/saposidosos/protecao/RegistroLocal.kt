package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/** Uma ligação que a assistente atendeu: `tipo` é golpe_barrado, ligacao_aprovada ou desistiu. */
data class Atendida(val tipo: String, val numero: String?, val frase: String?, val quandoMs: Long)

/** Lista local das ligações atendidas pela assistente: no máximo 50, a mais nova primeiro. */
class RegistroLocal(private val prefs: SharedPreferences) {
  @Synchronized
  fun adicionar(tipo: String, numero: String?, frase: String?, quandoMs: Long) {
    val itens = (listOf(Atendida(tipo, numero, frase, quandoMs)) + listar()).take(MAXIMO)
    val json = JSONArray()
    for (item in itens) {
      json.put(
        JSONObject()
          .put("tipo", item.tipo)
          .put("numero", item.numero ?: JSONObject.NULL)
          .put("frase", item.frase ?: JSONObject.NULL)
          .put("quando", item.quandoMs),
      )
    }
    prefs.edit().putString(CHAVE_ITENS, json.toString()).commit()
  }

  @Synchronized
  fun listar(): List<Atendida> {
    val texto = prefs.getString(CHAVE_ITENS, null) ?: return emptyList()
    return try {
      val json = JSONArray(texto)
      (0 until json.length()).map { i ->
        val item = json.getJSONObject(i)
        Atendida(
          item.getString("tipo"),
          if (item.isNull("numero")) null else item.getString("numero"),
          if (item.isNull("frase")) null else item.getString("frase"),
          item.getLong("quando"),
        )
      }
    } catch (e: Exception) {
      emptyList()
    }
  }

  companion object {
    const val ARQUIVO = "protecao_atendidas"
    private const val CHAVE_ITENS = "itens"
    private const val MAXIMO = 50

    fun abrir(context: Context) = RegistroLocal(context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE))
  }
}
