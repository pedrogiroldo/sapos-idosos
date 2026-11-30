package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AlertaMensagemTest {
  private var agora = 1_000_000L
  private val prefs = FakePrefs()
  private val pode = PodeNotificar(prefs) { agora }

  @Test
  fun primeiraVezPode() = assertTrue(pode.tentar("conversa-a"))

  @Test
  fun mesmaConversaAntesDe10MinNaoPode() {
    pode.tentar("conversa-a")
    agora += 9 * 60_000
    assertFalse(pode.tentar("conversa-a"))
  }

  @Test
  fun depoisDe10MinPode() {
    pode.tentar("conversa-a")
    agora += 10 * 60_000
    assertTrue(pode.tentar("conversa-a"))
  }

  @Test
  fun outraConversaPode() {
    pode.tentar("conversa-a")
    assertTrue(pode.tentar("conversa-b"))
  }

  @Test
  fun valeDepoisDeRecriar() {
    pode.tentar("conversa-a")
    assertFalse(PodeNotificar(prefs) { agora }.tentar("conversa-a"))
  }

  @Test
  fun naoGuardaNadaAlemDoHash() {
    pode.tentar("Filho (teste)")
    assertEquals(1, prefs.dados.size)
    assertFalse(prefs.dados.toString().contains("Filho"))
  }
}
