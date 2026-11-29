package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Test

class GuardaVolumeTest {
  @Test fun semNadaGuardadoNaoHaPendente() {
    assertNull(GuardaVolume(FakePrefs()).pendente())
  }

  @Test fun sobreviveAUmaNovaInstancia() {
    val prefs = FakePrefs()
    GuardaVolume(prefs).guardar(volume = 5, rota = 1)
    val outra = GuardaVolume(prefs)
    assertEquals(5, outra.pendente())
    assertEquals(1, outra.rota())
  }

  // Se o processo morreu com o volume no mínimo, o próximo silêncio não pode guardar o mínimo por cima.
  @Test fun naoSobrescreveOVolumeOriginal() {
    val guarda = GuardaVolume(FakePrefs())
    guarda.guardar(volume = 5, rota = 1)
    guarda.guardar(volume = 1, rota = 8)
    assertEquals(5, guarda.pendente())
    assertEquals(1, guarda.rota())
  }

  @Test fun limparTiraOPendente() {
    val guarda = GuardaVolume(FakePrefs())
    guarda.guardar(volume = 5, rota = null)
    assertNull(guarda.rota())
    guarda.limpar()
    assertNull(guarda.pendente())
  }

  // C4: só devolve se o volume ainda está no mínimo (o idoso não mexeu depois).
  @Test fun pendenteVoltaSoSeAindaNoMinimo() {
    val guarda = GuardaVolume(FakePrefs())
    guarda.guardar(volume = 5, rota = 1)
    assertEquals(5, guarda.aRestaurar(atual = 1, minimo = 1))
    assertNull(guarda.aRestaurar(atual = 4, minimo = 1))
  }

  @Test fun semPendenteNadaARestaurar() {
    assertNull(GuardaVolume(FakePrefs()).aRestaurar(atual = 1, minimo = 1))
  }

  // C4 (rodada 2): o pendente só sai do disco se o volume foi gravado no fone do aparelho com ligação viva.
  @Test fun limparPendenteSoNoFoneComLigacaoViva() {
    assertTrue(GuardaVolume.podeLimparAoRestaurar(rotaFone = true, haLigacaoViva = true))
    assertFalse(GuardaVolume.podeLimparAoRestaurar(rotaFone = true, haLigacaoViva = false))
    assertFalse(GuardaVolume.podeLimparAoRestaurar(rotaFone = false, haLigacaoViva = true))
    assertFalse(GuardaVolume.podeLimparAoRestaurar(rotaFone = false, haLigacaoViva = false))
  }
}
