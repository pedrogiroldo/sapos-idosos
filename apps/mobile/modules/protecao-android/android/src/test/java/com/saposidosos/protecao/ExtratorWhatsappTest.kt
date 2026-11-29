package com.saposidosos.protecao

import org.json.JSONObject
import org.junit.Assert.assertEquals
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
      ExtratorWhatsapp.extrair(conversa()).recebidas,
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
    assert("rascunho do idoso" !in ExtratorWhatsapp.extrair(conversa()).recebidas)
  }
}
