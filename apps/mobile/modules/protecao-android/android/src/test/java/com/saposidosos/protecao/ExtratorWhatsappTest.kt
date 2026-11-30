package com.saposidosos.protecao

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

class ExtratorWhatsappTest {
  private fun no(j: JSONObject): No {
    val filhos = j.optJSONArray("filhos")
    return No(
      id = j.optString("id").ifEmpty { null },
      texto = if (j.has("texto")) j.getString("texto") else null,
      filhos = (0 until (filhos?.length() ?: 0)).map { no(filhos!!.getJSONObject(it)) },
    )
  }

  private fun conversa(): No {
    val texto = javaClass.classLoader!!.getResource("conversa-whatsapp.json")!!.readText()
    return no(JSONObject(texto))
  }

  @Test
  fun separaRecebidasDeEnviadas() {
    assertEquals(
      listOf("Oi mãe, troquei de número. Salva esse.", "Consegue fazer um Pix de R$ 1.800 pra mim?"),
      ExtratorWhatsapp.extrair(conversa()).recebidas.map { it.texto },
    )
  }

  @Test
  fun conversaVemDoTitulo() {
    assertEquals("Filho (teste)", ExtratorWhatsapp.extrair(conversa()).conversa)
  }

  @Test
  fun foraDaConversaDevolveVazio() {
    val lista = No("com.whatsapp:id/conversations_row", null, listOf(No("com.whatsapp:id/conversations_row_contact_name", "Filho", emptyList())))
    assertEquals(Leitura(null, emptyList()), ExtratorWhatsapp.extrair(No(null, null, listOf(lista))))
  }

  @Test
  fun ignoraBolhaSemTexto() {
    assertEquals(2, ExtratorWhatsapp.extrair(conversa()).recebidas.size)
  }

  @Test
  fun ignoraCampoDeDigitacao() {
    assert(ExtratorWhatsapp.extrair(conversa()).recebidas.none { it.texto == "rascunho do idoso" })
  }

  // O horário da bolha entra na identidade: o mesmo texto repetido mais tarde é outra mensagem.
  @Test
  fun cadaRecebidaTrazOHorarioDaBolha() {
    assertEquals(listOf("10:02", "10:04"), ExtratorWhatsapp.extrair(conversa()).recebidas.map { it.hora })
  }

  @Test
  fun mesmoTextoEmOutroHorarioTemOutraChave() {
    assertNotEquals(Recebida("faz um Pix", "21:10").chave, Recebida("faz um Pix", "21:17").chave)
    assertEquals(Recebida("faz um Pix", "21:10").chave, Recebida("faz um Pix", "21:10").chave)
  }

  @Test
  fun mesmoTextoRepetidoMaisTardeENovoParaAsRepetidas() {
    val r = Repetidas()
    r.novas(listOf(Recebida("faz um Pix", "21:10").chave))
    assertEquals(1, r.novas(listOf(Recebida("faz um Pix", "21:10").chave, Recebida("faz um Pix", "21:17").chave)).size)
  }
}
