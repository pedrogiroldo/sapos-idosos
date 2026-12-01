package com.saposidosos.protecao

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EstadoLauncherTest {
  private var agora = 1_000_000L
  private val estado = EstadoLauncher(FakePrefs()) { agora }

  @Test fun janelaDoWifiFechaQuandoOAppResponde() {
    estado.janelaWifiLiberada = true
    assertTrue(estado.janelaWifiLiberada)
    estado.janelaWifiLiberada = false
    assertFalse(estado.janelaWifiLiberada)
  }

  @Test fun janelaDoWifiExpiraSozinhaSeORetornoNuncaChegar() {
    estado.janelaWifiLiberada = true
    agora += 119_000
    assertTrue(estado.janelaWifiLiberada)
    agora += 2_000
    assertFalse(estado.janelaWifiLiberada)
  }

  @Test fun viuTravaComecaFalsoEGuarda() {
    assertFalse(estado.viuTravaDoAndroid)
    estado.viuTravaDoAndroid = true
    assertTrue(estado.viuTravaDoAndroid)
    estado.viuTravaDoAndroid = false
    assertFalse(estado.viuTravaDoAndroid)
  }
}
