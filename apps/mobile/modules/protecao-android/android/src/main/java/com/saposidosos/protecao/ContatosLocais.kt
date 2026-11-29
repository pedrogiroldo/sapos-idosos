package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

data class Contato(val id: String, val nome: String, val numero: String, val relacao: String?)

/**
 * Contatos de confiança do launcher (até 5). Guardados em SharedPreferences (`launcher_contatos`)
 * como `{"versao":1,"contatos":[...]}` para o serviço de chamada recebida ler sem a UI.
 */
class ContatosLocais(private val prefs: SharedPreferences) {
  fun lista(): List<Contato> {
    val texto = prefs.getString(CHAVE, null) ?: return emptyList()
    return try {
      val array = JSONObject(texto).getJSONArray("contatos")
      (0 until array.length()).map { i ->
        val c = array.getJSONObject(i)
        Contato(
          id = c.getString("id"),
          nome = c.getString("nome"),
          numero = c.getString("numero"),
          relacao = if (c.isNull("relacao")) null else c.getString("relacao"),
        )
      }
    } catch (e: Exception) {
      emptyList()
    }
  }

  /** Normaliza os números e grava. Devolve `false` (sem alterar nada) se passar do máximo ou houver número inválido. */
  fun gravar(lista: List<Contato>): Boolean {
    if (lista.size > MAXIMO) return false
    val normalizados = lista.map { c ->
      val numero = Numero.normalizar(c.numero) ?: return false
      c.copy(numero = numero)
    }
    val array = JSONArray()
    normalizados.forEach { c ->
      array.put(
        JSONObject()
          .put("id", c.id)
          .put("nome", c.nome)
          .put("numero", c.numero)
          .put("relacao", c.relacao ?: JSONObject.NULL),
      )
    }
    val json = JSONObject().put("versao", 1).put("contatos", array)
    return prefs.edit().putString(CHAVE, json.toString()).commit()
  }

  fun acharPorNumero(bruto: String?): Contato? {
    val numero = Numero.normalizar(bruto) ?: return null
    return lista().firstOrNull { it.numero == numero }
  }

  companion object {
    const val ARQUIVO = "launcher_contatos"
    const val MAXIMO = 5
    private const val CHAVE = "contatos"

    fun abrir(context: Context) =
      ContatosLocais(context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE))
  }
}
