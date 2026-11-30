package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BloqueioTest {
  private val segredoBytes = "12345678901234567890".toByteArray()
  private var agoraMs = 1_111_111_111_000L
  private val prefs = FakePrefs()
  private var segredo: ByteArray? = segredoBytes
  private fun novo() = Bloqueio(prefs, { agoraMs }, { segredo })
  private fun codigoAtual() = Totp.codigo(segredoBytes, agoraMs / 1000 / 30)
  private fun codigoErrado() = if (codigoAtual() == "000000") "111111" else "000000"

  @Test
  fun semSegredoNaoBloqueia() {
    segredo = null
    assertFalse(novo().bloquear("Número novo pedindo dinheiro", "Não faça o Pix."))
    assertFalse(novo().bloqueado())
  }

  @Test
  fun bloqueiaEContinuaDepoisDeRecriar() {
    assertTrue(novo().bloquear("Número novo pedindo dinheiro", "Não faça o Pix."))
    val outro = novo()
    assertTrue(outro.bloqueado())
    assertEquals("Número novo pedindo dinheiro", outro.motivo())
    assertEquals("Não faça o Pix.", outro.frase())
  }

  @Test
  fun codigoCertoLibera() {
    val b = novo()
    b.bloquear("m", "f")
    assertEquals(Bloqueio.Resultado.LIBERADO, b.liberar(codigoAtual()))
    assertFalse(novo().bloqueado())
  }

  @Test
  fun cincoErrosTravam() {
    val b = novo()
    b.bloquear("m", "f")
    repeat(5) { assertEquals(Bloqueio.Resultado.CODIGO_ERRADO, b.liberar(codigoErrado())) }
    assertEquals(Bloqueio.Resultado.TRAVADO, b.liberar(codigoAtual()))
    assertTrue(b.bloqueado())
  }

  @Test
  fun travaAcabaDepoisDe5Min() {
    val b = novo()
    b.bloquear("m", "f")
    repeat(5) { b.liberar(codigoErrado()) }
    agoraMs += Bloqueio.TRAVA_MS
    assertEquals(Bloqueio.Resultado.LIBERADO, b.liberar(codigoAtual()))
  }

  @Test
  fun codigoUsadoNaoLiberaDuasVezes() {
    val b = novo()
    b.bloquear("m", "f")
    val codigo = codigoAtual()
    assertEquals(Bloqueio.Resultado.LIBERADO, b.liberar(codigo))
    b.bloquear("m", "f")
    assertEquals(Bloqueio.Resultado.CODIGO_ERRADO, b.liberar(codigo))
  }

  @Test
  fun naoGravaTextoDeMensagem() {
    novo().bloquear("Número novo pedindo dinheiro", "Não faça o Pix.")
    val textos = prefs.dados.values.filterIsInstance<String>()
    assertEquals(setOf("Número novo pedindo dinheiro", "Não faça o Pix."), textos.toSet())
  }

  // Backup restaurado em outro aparelho, ou chave do Keystore perdida: ninguém conseguiria liberar.
  @Test
  fun semChaveLegivelNaoFicaBloqueado() {
    novo().bloquear("m", "f")
    segredo = null
    assertFalse(novo().bloqueado())
  }

  // Depois de liberar, a conversa que causou o bloqueio tem 5 min de carência: o responsável
  // acabou de conferir, e o idoso precisa poder abrir a conversa sem ser bloqueado de novo.
  @Test
  fun mesmaConversaTemCarenciaDe5MinDepoisDeLiberar() {
    val b = novo()
    b.bloquear("m", "f", conversa = "conversa-golpe")
    assertEquals(Bloqueio.Resultado.LIBERADO, b.liberar(codigoAtual()))
    agoraMs += 4 * 60_000
    assertFalse(novo().bloquear("m", "f", conversa = "conversa-golpe"))
    assertFalse(novo().bloqueado())
  }

  @Test
  fun outraConversaBloqueiaNaCarencia() {
    val b = novo()
    b.bloquear("m", "f", conversa = "conversa-golpe")
    b.liberar(codigoAtual())
    assertTrue(novo().bloquear("m", "f", conversa = "outra-conversa"))
  }

  @Test
  fun depoisDe5MinAMesmaConversaBloqueia() {
    val b = novo()
    b.bloquear("m", "f", conversa = "conversa-golpe")
    b.liberar(codigoAtual())
    agoraMs += Bloqueio.CARENCIA_MS
    assertTrue(novo().bloquear("m", "f", conversa = "conversa-golpe"))
  }
}
