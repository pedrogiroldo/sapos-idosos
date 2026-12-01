package com.saposidosos.protecao

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ProtecaoCicloTest {
  private var agora = 0L
  private val ciclo = ProtecaoCiclo { agora }

  @Test fun suspendeDepoisDeTresInicios() {
    assertTrue(ciclo.registrarInicio())
    agora = 5_000
    assertTrue(ciclo.registrarInicio())
    agora = 10_000
    assertFalse(ciclo.registrarInicio())
    agora = 12_000
    assertFalse(ciclo.registrarInicio())
  }

  @Test fun voltaAoNormalQuandoOAppAparece() {
    repeat(3) { ciclo.registrarInicio() }
    ciclo.viuOApp()
    assertTrue(ciclo.registrarInicio())
  }

  @Test fun iniciosEspacadosNaoSuspendem() {
    assertTrue(ciclo.registrarInicio())
    agora = 20_000
    assertTrue(ciclo.registrarInicio())
    agora = 40_000
    assertTrue(ciclo.registrarInicio())
  }
}
