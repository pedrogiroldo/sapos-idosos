package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class RestaurarCelularTest {
  @Test fun desligaBloqueioVigiaEAbreEscolha() {
    val estado = EstadoLauncher(FakePrefs())
    estado.ativo = true
    val ordem = mutableListOf<String>()
    restaurar(estado, { ordem += "vigia" }, { ordem += "escolha" })
    assertFalse(estado.ativo)
    assertEquals(listOf("vigia", "escolha"), ordem)
  }

  @Test fun semVigiaAbreEscolhaMesmoAssim() {
    val estado = EstadoLauncher(FakePrefs())
    estado.ativo = true
    var abriu = 0
    restaurar(estado, null) { abriu++ }
    assertFalse(estado.ativo)
    assertEquals(1, abriu)
  }
}
