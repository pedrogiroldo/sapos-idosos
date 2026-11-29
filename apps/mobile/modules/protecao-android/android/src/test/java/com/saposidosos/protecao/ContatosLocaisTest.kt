package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ContatosLocaisTest {
  private val ana = Contato("c1", "Ana", "11987654321", "Filha")

  @Test fun vazioSemNadaGravado() {
    assertEquals(emptyList<Contato>(), ContatosLocais(FakePrefs()).lista())
  }

  @Test fun gravaENormaliza() {
    val contatos = ContatosLocais(FakePrefs())
    assertTrue(contatos.gravar(listOf(ana)))
    assertEquals("+5511987654321", contatos.lista()[0].numero)
    assertEquals("Ana", contatos.lista()[0].nome)
  }

  @Test fun recusaMaisDeCinco() {
    val contatos = ContatosLocais(FakePrefs())
    contatos.gravar(listOf(ana))
    val seis = (1..6).map { Contato("c$it", "Pessoa $it", "1198765432$it", null) }
    assertFalse(contatos.gravar(seis))
    assertEquals(listOf(ana.copy(numero = "+5511987654321")), contatos.lista())
  }

  @Test fun recusaNumeroInvalido() {
    val contatos = ContatosLocais(FakePrefs())
    assertFalse(contatos.gravar(listOf(ana.copy(numero = "123"))))
    assertEquals(emptyList<Contato>(), contatos.lista())
  }

  @Test fun relacaoOpcional() {
    val contatos = ContatosLocais(FakePrefs())
    assertTrue(contatos.gravar(listOf(ana.copy(relacao = null))))
    assertNull(contatos.lista()[0].relacao)
  }

  @Test fun jsonInvalidoDevolveVazio() {
    val prefs = FakePrefs()
    prefs.dados["contatos"] = "{quebrado"
    assertEquals(emptyList<Contato>(), ContatosLocais(prefs).lista())
  }

  @Test fun achaPorNumeroEmQualquerFormato() {
    val contatos = ContatosLocais(FakePrefs())
    contatos.gravar(listOf(ana.copy(numero = "+5511987654321")))
    assertEquals("Ana", contatos.acharPorNumero("011987654321")?.nome)
    assertEquals("Ana", contatos.acharPorNumero("(11) 98765-4321")?.nome)
    assertNull(contatos.acharPorNumero(null))
  }
}
