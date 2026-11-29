package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

/**
 * Eventos de ligação (avisada, barrada, resposta ao alerta) esperando ir para o servidor.
 * O serviço de triagem grava aqui sem rede; o JS lê, envia e confirma.
 */
class FilaEventos(private val prefs: SharedPreferences) {
  @Synchronized
  fun acrescentar(evento: JSONObject) {
    val lista = pendentes() + evento
    gravar(lista.takeLast(MAXIMO))
  }

  @Synchronized
  fun pendentes(): List<JSONObject> {
    val texto = prefs.getString(CHAVE, null) ?: return emptyList()
    return try {
      val json = JSONArray(texto)
      (0 until json.length()).map { json.getJSONObject(it) }
    } catch (e: Exception) {
      emptyList()
    }
  }

  @Synchronized
  fun confirmar(ids: Set<String>) {
    gravar(pendentes().filterNot { it.optString("id") in ids })
  }

  private fun gravar(lista: List<JSONObject>) {
    prefs.edit().putString(CHAVE, JSONArray(lista).toString()).commit()
  }

  companion object {
    const val ARQUIVO = "protecao_eventos"
    private const val CHAVE = "fila"
    private const val MAXIMO = 200

    fun novoEvento(tipo: String, dados: JSONObject): JSONObject =
      JSONObject()
        .put("id", UUID.randomUUID().toString())
        .put("tipo", tipo)
        .put("ocorridoEm", Instant.now().toString())
        .put("dados", dados)

    fun abrir(context: Context) =
      FilaEventos(context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE))
  }
}
