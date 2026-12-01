package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Test

class CodigoDestravarTest {
  private var agoraMs = 1_000_000L
  private val prefs = FakePrefs()
  private fun novo() = CodigoDestravar(prefs, { agoraMs })

  // Vetor das Global Constraints: código 1234, sal com os bytes 0..15.
  private val sal = "AAECAwQFBgcICQoLDA0ODw=="
  private val hash1234 = "hp5sg1DFvrCsw5n7qsO2DSIEM4lrJqZHc00NjxWG4fo="

  // Calculado uma vez com Node:
  // crypto.pbkdf2Sync('0042', Buffer.from([...Array(16).keys()]), 100000, 32, 'sha256').toString('base64')
  private val hash0042 = "jG0oOiG0RGF1F+IzR4pEYhXkBG/DaH9A1a82eu/kK7U="

  private fun comCodigo(): CodigoDestravar = novo().also { it.definir(sal, hash1234) }

  @Test
  fun semDefinirDaSemCodigo() {
    assertEquals(CodigoDestravar.Resultado.SEM_CODIGO, novo().conferir("1234"))
  }

  @Test
  fun vetorDoCodigo1234() {
    val c = comCodigo()
    assertEquals(CodigoDestravar.Resultado.CERTO, c.conferir("1234"))
    assertEquals(CodigoDestravar.Resultado.ERRADO, c.conferir("1235"))
  }

  @Test
  fun zeroAEsquerdaValeComoTexto() {
    val c = novo().also { it.definir(sal, hash0042) }
    assertEquals(CodigoDestravar.Resultado.CERTO, c.conferir("0042"))
    assertEquals(CodigoDestravar.Resultado.ERRADO, c.conferir("42"))
  }

  @Test
  fun cincoErrosTravamPor5Minutos() {
    val c = comCodigo()
    repeat(5) { assertEquals(CodigoDestravar.Resultado.ERRADO, c.conferir("0000")) }
    assertEquals(CodigoDestravar.Resultado.TRAVADO, c.conferir("1234"))
    agoraMs += 5 * 60_000L + 1
    assertEquals(CodigoDestravar.Resultado.CERTO, c.conferir("1234"))
  }

  @Test
  fun certoZeraAContagem() {
    val c = comCodigo()
    repeat(4) { c.conferir("0000") }
    assertEquals(CodigoDestravar.Resultado.CERTO, c.conferir("1234"))
    repeat(4) { assertEquals(CodigoDestravar.Resultado.ERRADO, c.conferir("0000")) }
    assertEquals(CodigoDestravar.Resultado.CERTO, c.conferir("1234"))
  }

  @Test
  fun definirNovoCodigoInvalidaOAntigo() {
    val c = comCodigo()
    c.definir(sal, hash0042)
    assertEquals(CodigoDestravar.Resultado.ERRADO, c.conferir("1234"))
    assertEquals(CodigoDestravar.Resultado.CERTO, c.conferir("0042"))
  }

  @Test
  fun definirNaoZeraATrava() {
    val c = comCodigo()
    repeat(5) { c.conferir("0000") }
    c.definir(sal, hash1234)
    assertEquals(CodigoDestravar.Resultado.TRAVADO, c.conferir("1234"))
  }
}
