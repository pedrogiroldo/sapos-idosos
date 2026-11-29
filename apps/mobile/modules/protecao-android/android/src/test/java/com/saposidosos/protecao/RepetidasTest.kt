package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Test

class RepetidasTest {
  @Test
  fun mesmaMensagemSoUmaVez() {
    val r = Repetidas()
    assertEquals(listOf("a", "b"), r.novas(listOf("a", "b")))
    assertEquals(listOf("c"), r.novas(listOf("b", "c")))
  }

  @Test
  fun respeitaLimite() {
    val r = Repetidas(limite = 2)
    r.novas(listOf("a", "b", "c"))
    assertEquals(listOf("a"), r.novas(listOf("a")))
  }
}
