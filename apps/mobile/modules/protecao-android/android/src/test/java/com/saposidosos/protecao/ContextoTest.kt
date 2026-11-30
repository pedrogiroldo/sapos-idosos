package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Test

// O contexto que vai para as regras e a IA precisa conter TODAS as mensagens novas: antes eram só
// as 5 últimas, e um golpe na 2ª de 8 mensagens novas passava sem análise (code review, 30/11).
class ContextoTest {
  private fun r(i: Int) = Recebida("m$i", "10:0$i")
  private val todas = (1..8).map(::r)

  @Test
  fun poucasNovasCompletaComAsAnterioresAteCinco() {
    val contexto = contextoDaLeitura(todas, setOf(r(8).chave))
    assertEquals((4..8).map(::r), contexto)
  }

  @Test
  fun muitasNovasEntramTodas() {
    val novas = (2..8).map { r(it).chave }.toSet()
    assertEquals((2..8).map(::r), contextoDaLeitura(todas, novas))
  }

  @Test
  fun semNovasUsaAsUltimasCinco() {
    assertEquals((4..8).map(::r), contextoDaLeitura(todas, emptySet()))
  }

  @Test
  fun menosDeCincoNaTela() {
    val tres = (1..3).map(::r)
    assertEquals(tres, contextoDaLeitura(tres, setOf(r(1).chave)))
  }
}
