package com.saposidosos.protecao

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

/**
 * Base de números de golpe: embutida no app + baixada do servidor + números de teste.
 * Guardada em SharedPreferences (`protecao_base`) para o serviço de triagem ler sem a UI.
 */
class BaseLocal(
  private val prefs: SharedPreferences,
  private val embutida: Map<String, String>,
) {
  fun numeros(): Map<String, String> =
    embutida + ler(CHAVE_NUMEROS) + ler(CHAVE_EXTRAS) + ler(CHAVE_TESTE)

  fun gravar(numeros: Map<String, String>, versao: Int) {
    prefs.edit()
      .putString(CHAVE_NUMEROS, JSONObject(normalizarChaves(numeros)).toString())
      .putInt(CHAVE_VERSAO, versao)
      .commit()
  }

  /** Números a mais que a família mandou barrar; substitui os anteriores. */
  fun gravarExtras(numeros: List<String>) {
    val extras = numeros.mapNotNull { Numero.normalizar(it) }.associateWith { TIPO_EXTRA }
    prefs.edit().putString(CHAVE_EXTRAS, JSONObject(extras).toString()).commit()
  }

  fun adicionarTeste(numero: String, tipo: String) {
    val normalizado = Numero.normalizar(numero) ?: return
    val teste = ler(CHAVE_TESTE) + (normalizado to tipo)
    prefs.edit().putString(CHAVE_TESTE, JSONObject(teste).toString()).commit()
  }

  fun versao(): Int = prefs.getInt(CHAVE_VERSAO, 0)

  var regra: Regra
    get() = prefs.getString(CHAVE_REGRA, null)
      ?.let { nome -> Regra.values().firstOrNull { it.name == nome } }
      ?: Regra.AVISAR
    set(valor) {
      prefs.edit().putString(CHAVE_REGRA, valor.name).commit()
    }

  var assistenteLigada: Boolean
    get() = prefs.getBoolean(CHAVE_ASSISTENTE_LIGADA, false)
    set(valor) {
      prefs.edit().putBoolean(CHAVE_ASSISTENTE_LIGADA, valor).commit()
    }

  /** Número (E.164) de onde a assistente liga de volta; essas ligações sempre passam em silêncio. */
  var numeroAssistente: String?
    get() = prefs.getString(CHAVE_NUMERO_ASSISTENTE, null)
    set(valor) {
      prefs.edit().putString(CHAVE_NUMERO_ASSISTENTE, valor).commit()
    }

  var contaDeTeste: Boolean
    get() = prefs.getBoolean(CHAVE_CONTA_DE_TESTE, false)
    set(valor) {
      prefs.edit().putBoolean(CHAVE_CONTA_DE_TESTE, valor).commit()
    }

  /** Modo "ligar": o celular liga para a assistente (em vez de receber a ligação dela). */
  var modoLigar: Boolean
    get() = prefs.getBoolean(CHAVE_MODO_LIGAR, false)
    set(valor) {
      prefs.edit().putBoolean(CHAVE_MODO_LIGAR, valor).commit()
    }

  /** O que o celular disca para a assistente (pode ter 00 + operadora); sem ele, o [numeroAssistente]. */
  var numeroDiscagem: String?
    get() = prefs.getString(CHAVE_NUMERO_DISCAGEM, null)
    set(valor) {
      prefs.edit().putString(CHAVE_NUMERO_DISCAGEM, valor).commit()
    }

  var urlApi: String?
    get() = prefs.getString(CHAVE_URL_API, null)
    set(valor) {
      prefs.edit().putString(CHAVE_URL_API, valor).commit()
    }

  var tokenApi: String?
    get() = prefs.getString(CHAVE_TOKEN_API, null)
    set(valor) {
      prefs.edit().putString(CHAVE_TOKEN_API, valor).commit()
    }

  private fun normalizarChaves(numeros: Map<String, String>): Map<String, String> =
    numeros.entries
      .mapNotNull { (numero, tipo) -> Numero.normalizar(numero)?.let { it to tipo } }
      .toMap()

  private fun ler(chave: String): Map<String, String> {
    val texto = prefs.getString(chave, null) ?: return emptyMap()
    return try {
      val json = JSONObject(texto)
      json.keys().asSequence().associateWith { json.getString(it) }
    } catch (e: Exception) {
      emptyMap()
    }
  }

  companion object {
    const val ARQUIVO = "protecao_base"
    private const val CHAVE_NUMEROS = "numeros"
    private const val CHAVE_TESTE = "teste"
    private const val CHAVE_EXTRAS = "extras"
    private const val TIPO_EXTRA = "outro"
    private const val CHAVE_VERSAO = "versao"
    private const val CHAVE_REGRA = "regra"
    private const val CHAVE_ASSISTENTE_LIGADA = "assistente_ligada"
    private const val CHAVE_NUMERO_ASSISTENTE = "numero_assistente"
    private const val CHAVE_CONTA_DE_TESTE = "conta_de_teste"
    private const val CHAVE_MODO_LIGAR = "modo_ligar"
    private const val CHAVE_NUMERO_DISCAGEM = "numero_discagem"
    private const val CHAVE_URL_API = "url_api"
    private const val CHAVE_TOKEN_API = "token_api"

    fun abrir(context: Context, embutida: Map<String, String>) =
      BaseLocal(context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE), embutida)
  }
}
