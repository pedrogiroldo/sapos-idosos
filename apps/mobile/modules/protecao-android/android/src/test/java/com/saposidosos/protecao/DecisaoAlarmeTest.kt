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
}
