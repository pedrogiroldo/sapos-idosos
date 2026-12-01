package com.saposidosos.protecao

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class Consulta(val estado: String, val decisao: String?, val frase: String?)

/** Faz uma requisição e devolve (status, corpo), ou `null` se a rede falhou. Nunca na main thread. */
interface Http {
  fun enviar(metodo: String, url: String, token: String, corpo: String?, timeoutMs: Int): Pair<Int, String>?
}

object HttpPadrao : Http {
  override fun enviar(metodo: String, url: String, token: String, corpo: String?, timeoutMs: Int): Pair<Int, String>? {
    val conexao = URL(url).openConnection() as HttpURLConnection
    return try {
      conexao.requestMethod = metodo
      conexao.connectTimeout = timeoutMs
      conexao.readTimeout = timeoutMs
      conexao.setRequestProperty("Authorization", "Bearer $token")
      conexao.setRequestProperty("Accept", "application/json")
      if (corpo != null) {
        conexao.doOutput = true
        conexao.setRequestProperty("Content-Type", "application/json; charset=utf-8")
        conexao.outputStream.use { it.write(corpo.toByteArray(Charsets.UTF_8)) }
      }
      val status = conexao.responseCode
      val fluxo = if (status in 200..299) conexao.inputStream else conexao.errorStream
      val texto = fluxo?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
      status to texto
    } catch (e: Exception) {
      null
    } finally {
      conexao.disconnect()
    }
  }
}

/** Cliente das rotas `/chamadas` da API. Qualquer erro vira `null` (ou é ignorado nos avisos). */
class ClienteChamadas(private val url: String, private val token: String, private val http: Http = HttpPadrao) {
  private val raiz = url.trimEnd('/')

  /** POST /chamadas → id da chamada da assistente. 409, 429, 5xx ou timeout → `null`. */
  fun pedir(numero: String?): String? {
    val corpo = JSONObject()
    if (numero != null) corpo.put("numeroOrigem", numero)
    val (status, texto) = chamar("POST", "$raiz/chamadas", corpo.toString(), TIMEOUT_PEDIR_MS) ?: return null
    if (status != 201) return null
    return lerJson(texto)?.optString("id")?.takeIf { it.isNotEmpty() }
  }

  /** GET /chamadas/:id. Erro, status fora de 2xx ou JSON sem `estado` → `null`. */
  fun consultar(id: String): Consulta? {
    val (status, texto) = chamar("GET", "$raiz/chamadas/$id", null, TIMEOUT_CONSULTAR_MS) ?: return null
    if (status !in 200..299) return null
    val json = lerJson(texto) ?: return null
    val estado = texto(json, "estado") ?: return null
    return Consulta(estado, texto(json, "decisao"), texto(json, "frase"))
  }

  fun avisarMesclada(id: String) {
    chamar("POST", "$raiz/chamadas/$id/mesclada", null, TIMEOUT_AVISO_MS)
  }

  fun avisarResultado(id: String, resultado: Resultado) {
    val corpo = JSONObject().put("resultado", resultado.name.lowercase()).toString()
    chamar("POST", "$raiz/chamadas/$id/resultado", corpo, TIMEOUT_AVISO_MS)
  }

  private fun chamar(metodo: String, url: String, corpo: String?, timeoutMs: Int): Pair<Int, String>? = try {
    http.enviar(metodo, url, token, corpo, timeoutMs)
  } catch (e: Exception) {
    null
  }

  private fun lerJson(texto: String): JSONObject? = try {
    JSONObject(texto)
  } catch (e: Exception) {
    null
  }

  private fun texto(json: JSONObject, chave: String): String? =
    if (json.isNull(chave)) null else json.optString(chave).takeIf { it.isNotEmpty() }

  private companion object {
    const val TIMEOUT_PEDIR_MS = 3_000
    const val TIMEOUT_CONSULTAR_MS = 2_000
    const val TIMEOUT_AVISO_MS = 3_000
  }
}
