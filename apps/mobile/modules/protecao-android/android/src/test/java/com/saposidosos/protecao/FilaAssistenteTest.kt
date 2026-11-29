package com.saposidosos.protecao

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class FilaAssistenteTest {
  @Before fun limpar() = FilaAssistente.limpar()

  @Test fun consumeUmaUnicaVez() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertTrue(FilaAssistente.consumir("+5511988880001", 2_000))
    assertFalse(FilaAssistente.consumir("+5511988880001", 2_000))
  }

  @Test fun expiraDepoisDeDezSegundos() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertFalse(FilaAssistente.consumir("+5511988880001", 11_001))
  }

  @Test fun noLimiteDeDezSegundosAindaVale() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertTrue(FilaAssistente.consumir("+5511988880001", 11_000))
  }

  @Test fun numeroOcultoTambemEntraNaFila() {
    FilaAssistente.marcar(null, 1_000)
    assertTrue(FilaAssistente.consumir(null, 1_500))
  }

  @Test fun numeroDiferenteNaoConsome() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertFalse(FilaAssistente.consumir("+5511988880002", 1_500))
    assertTrue(FilaAssistente.consumir("+5511988880001", 1_500))
  }
}
