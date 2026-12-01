package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RegistroLocalTest {
  @Test fun guardaNoMaximo50MaisNovoPrimeiro() {
    val registro = RegistroLocal(FakePrefs())
    for (i in 1..51) registro.adicionar("golpe_barrado", "+55119888800%02d".format(i), "frase $i", i.toLong())
    val lista = registro.listar()
    assertEquals(50, lista.size)
    assertEquals(Atendida("golpe_barrado", "+5511988880051", "frase 51", 51L), lista.first())
    assertEquals(2L, lista.last().quandoMs)
  }

  @Test fun guardaNumeroEFraseNulos() {
    val registro = RegistroLocal(FakePrefs())
    registro.adicionar("desistiu", null, null, 10L)
    assertEquals(listOf(Atendida("desistiu", null, null, 10L)), registro.listar())
  }

  @Test fun jsonCorrompidoViraListaVazia() {
    val prefs = FakePrefs()
    prefs.dados["itens"] = "[{isto não é json"
    val registro = RegistroLocal(prefs)
    assertTrue(registro.listar().isEmpty())
    registro.adicionar("ligacao_aprovada", "+5511988880001", "Ana.", 5L)
    assertEquals(1, registro.listar().size)
  }
}
