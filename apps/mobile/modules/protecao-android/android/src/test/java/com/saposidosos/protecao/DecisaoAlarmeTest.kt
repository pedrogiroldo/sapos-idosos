package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DecisaoAlarmeTest {
  // Valores de AudioManager: MODE_NORMAL = 0, MODE_IN_CALL = 2, MODE_IN_COMMUNICATION = 3.
  @Test fun naoTocaDuranteLigacao() {
    assertFalse(DecisaoAlarme.podeTocarAgora(2))
    assertFalse(DecisaoAlarme.podeTocarAgora(3))
    assertTrue(DecisaoAlarme.podeTocarAgora(0))
  }

  @Test fun adiaEDuraDezMinutos() {
    assertEquals(10, DecisaoAlarme.ADIAR_MINUTOS)
    assertEquals(10, DecisaoAlarme.TOCAR_NO_MAXIMO_MINUTOS)
  }

  @Test fun disparoNormalSoComAlarmeLigado() {
    org.junit.Assert.assertTrue(DecisaoAlarme.deveTocarDisparo(existe = true, ligado = true, adiado = false))
    org.junit.Assert.assertFalse(DecisaoAlarme.deveTocarDisparo(existe = true, ligado = false, adiado = false))
    org.junit.Assert.assertFalse(DecisaoAlarme.deveTocarDisparo(existe = false, ligado = false, adiado = false))
  }

  @Test fun adiadoTocaMesmoComSoUmaVezJaDesligadoMasNaoDepoisDeApagar() {
    org.junit.Assert.assertTrue(DecisaoAlarme.deveTocarDisparo(existe = true, ligado = false, adiado = true))
    org.junit.Assert.assertFalse(DecisaoAlarme.deveTocarDisparo(existe = false, ligado = false, adiado = true))
  }
}

class AdiadosParaCancelarTest {
  private fun a(id: String, ligado: Boolean) = AlarmeLocal(id, 7, 0, "todoDia", emptyList(), ligado)

  @org.junit.Test fun cancelaQuemFoiApagadoOuDesligadoPelaPessoa() {
    val antes = listOf(a("a1", true), a("a2", true), a("a3", false))
    val depois = listOf(a("a1", false), a("a3", false))
    org.junit.Assert.assertEquals(setOf("a1", "a2"), DecisaoAlarme.adiadosParaCancelar(antes, depois))
  }
}
