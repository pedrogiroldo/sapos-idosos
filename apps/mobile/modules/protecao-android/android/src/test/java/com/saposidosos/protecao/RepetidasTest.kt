package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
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

  // Depois de reiniciar o celular, as mensagens antigas da conversa não voltam a ser "novas".
  @Test
  fun lembraDepoisDeRecriar() {
    val prefs = FakePrefs()
    Repetidas(prefs = prefs, chave = "vistas").novas(listOf("a", "b"))
    assertEquals(listOf("c"), Repetidas(prefs = prefs, chave = "vistas").novas(listOf("a", "b", "c")))
  }

  // As mensagens que causaram um bloqueio ficam marcadas e saem do contexto das próximas leituras.
  @Test
  fun marcadasFicamGuardadas() {
    val prefs = FakePrefs()
    Repetidas(prefs = prefs, chave = "tratadas").marcar(listOf("troquei de número", "faz um Pix"))
    val tratadas = Repetidas(prefs = prefs, chave = "tratadas")
    assertTrue(tratadas.contem("faz um Pix"))
    assertFalse(tratadas.contem("Bom dia"))
  }

  @Test
  fun naoGuardaOTexto() {
    val prefs = FakePrefs()
    Repetidas(prefs = prefs, chave = "vistas", hash = { "h(${it.length})" }).novas(listOf("faz um Pix"))
    assertFalse(prefs.dados.toString().contains("Pix"))
  }
}
