package com.saposidosos.protecao

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ClienteChamadasTest {
  private class HttpFalso(private val resposta: Pair<Int, String>?) : Http {
    data class Pedido(val metodo: String, val url: String, val token: String, val corpo: String?, val timeoutMs: Int)
    val pedidos = mutableListOf<Pedido>()

    override fun enviar(metodo: String, url: String, token: String, corpo: String?, timeoutMs: Int): Pair<Int, String>? {
      pedidos += Pedido(metodo, url, token, corpo, timeoutMs)
      return resposta
    }
  }

  private fun cliente(http: Http) = ClienteChamadas("https://api.exemplo.test/", "tok-teste", http)

  @Test fun pedirDevolveIdEEnviaNumeroComToken() {
    val http = HttpFalso(201 to """{"id":"c1"}""")
    assertEquals("c1", cliente(http).pedir("+5511988880001"))
    val pedido = http.pedidos.single()
    assertEquals("POST", pedido.metodo)
    assertEquals("https://api.exemplo.test/chamadas", pedido.url)
    assertEquals("tok-teste", pedido.token)
    assertEquals(3_000, pedido.timeoutMs)
    assertEquals("+5511988880001", JSONObject(pedido.corpo!!).getString("numeroOrigem"))
    assertEquals(1, JSONObject(pedido.corpo!!).length())
  }

  @Test fun pedirSemNumeroEnviaObjetoVazio() {
    val http = HttpFalso(201 to """{"id":"c2"}""")
    assertEquals("c2", cliente(http).pedir(null))
    assertEquals(0, JSONObject(http.pedidos.single().corpo!!).length())
  }

  @Test fun pedirDevolveNuloEmErro() {
    for (resposta in listOf(409 to "{}", 429 to "{}", 500 to "{}", null, 201 to "isto não é json", 201 to "{}")) {
      assertNull("resposta $resposta", cliente(HttpFalso(resposta)).pedir("+5511988880001"))
    }
  }

  @Test fun consultarLeEstadoDecisaoEFrase() {
    val http = HttpFalso(200 to """{"estado":"decidida","decisao":"legitimo","frase":"Ana, da clínica."}""")
    assertEquals(Consulta("decidida", "legitimo", "Ana, da clínica."), cliente(http).consultar("c1"))
    val pedido = http.pedidos.single()
    assertEquals("GET", pedido.metodo)
    assertEquals("https://api.exemplo.test/chamadas/c1", pedido.url)
    assertEquals(2_000, pedido.timeoutMs)
    assertNull(pedido.corpo)
  }

  @Test fun consultarSemDecisaoDevolveNulos() {
    val http = HttpFalso(200 to """{"estado":"conectada"}""")
    assertEquals(Consulta("conectada", null, null), cliente(http).consultar("c1"))
  }

  @Test fun consultarDevolveNuloEmErroOuJsonInvalido() {
    assertNull(cliente(HttpFalso(200 to "<html>")).consultar("c1"))
    assertNull(cliente(HttpFalso(404 to "{}")).consultar("c1"))
    assertNull(cliente(HttpFalso(null)).consultar("c1"))
    assertNull(cliente(HttpFalso(200 to "{}")).consultar("c1"))
  }

  @Test fun avisarMescladaEResultado() {
    val http = HttpFalso(204 to "")
    val cliente = cliente(http)
    cliente.avisarMesclada("c1")
    cliente.avisarResultado("c1", Resultado.FALHOU)
    assertEquals("https://api.exemplo.test/chamadas/c1/mesclada", http.pedidos[0].url)
    assertEquals("POST", http.pedidos[0].metodo)
    assertEquals("https://api.exemplo.test/chamadas/c1/resultado", http.pedidos[1].url)
    assertEquals("falhou", JSONObject(http.pedidos[1].corpo!!).getString("resultado"))
  }

  @Test fun avisarNaoLancaQuandoARedeFalha() {
    val cliente = cliente(HttpFalso(null))
    cliente.avisarMesclada("c1")
    cliente.avisarResultado("c1", Resultado.ATENDEU)
  }
}
