package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// O bloqueio do WhatsApp usa o mesmo código de destravar da família (4 dígitos, CodigoDestravar):
// decisão do João, 30/11. O Google Authenticator saiu.
class BloqueioTest {
  private var agoraMs = 1_111_111_111_000L
  private val prefs = FakePrefs()

  /** Liberador de mentira: "1234" é o código certo; `travado` simula os 5 erros do CodigoDestravar. */
  private class FakeLiberador(var existe: Boolean = true, var travado: Boolean = false) : Liberador {
    val tentativas = mutableListOf<String>()
    override fun existe() = existe
    override fun conferir(codigo: String): Bloqueio.Resultado {
      tentativas += codigo
      return when {
        travado -> Bloqueio.Resultado.TRAVADO
        codigo == "1234" -> Bloqueio.Resultado.LIBERADO
        else -> Bloqueio.Resultado.CODIGO_ERRADO
      }
    }
  }

  private val liberador = FakeLiberador()
  private fun novo() = Bloqueio(prefs, { agoraMs }, liberador)

  @Test
  fun semCodigoDaFamiliaNaoBloqueia() {
    liberador.existe = false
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
  fun codigoDaFamiliaLibera() {
    val b = novo()
    b.bloquear("m", "f")
    assertEquals(Bloqueio.Resultado.LIBERADO, b.liberar("1234"))
    assertFalse(novo().bloqueado())
  }

  @Test
  fun codigoErradoNaoLibera() {
    val b = novo()
    b.bloquear("m", "f")
    assertEquals(Bloqueio.Resultado.CODIGO_ERRADO, b.liberar("0000"))
    assertTrue(novo().bloqueado())
  }

  @Test
  fun travaVemDoCodigoDaFamilia() {
    val b = novo()
    b.bloquear("m", "f")
    liberador.travado = true
    assertEquals(Bloqueio.Resultado.TRAVADO, b.liberar("1234"))
    assertTrue(b.bloqueado())
  }

  @Test
  fun semBloqueioNaoGastaTentativa() {
    assertEquals(Bloqueio.Resultado.LIBERADO, novo().liberar("0000"))
    assertTrue(liberador.tentativas.isEmpty())
  }

  @Test
  fun naoGravaTextoDeMensagem() {
    novo().bloquear("Número novo pedindo dinheiro", "Não faça o Pix.")
    val textos = prefs.dados.values.filterIsInstance<String>()
    assertEquals(setOf("Número novo pedindo dinheiro", "Não faça o Pix."), textos.toSet())
  }

  // Sem código (backup restaurado, celular despareado): ninguém conseguiria liberar.
  @Test
  fun semCodigoNaoFicaBloqueado() {
    novo().bloquear("m", "f")
    liberador.existe = false
    assertFalse(novo().bloqueado())
  }

  @Test
  fun mesmaConversaTemCarenciaDe5MinDepoisDeLiberar() {
    val b = novo()
    b.bloquear("m", "f", conversa = "conversa-golpe")
    assertEquals(Bloqueio.Resultado.LIBERADO, b.liberar("1234"))
    agoraMs += 4 * 60_000
    assertFalse(novo().bloquear("m", "f", conversa = "conversa-golpe"))
    assertFalse(novo().bloqueado())
  }

  @Test
  fun outraConversaBloqueiaNaCarencia() {
    val b = novo()
    b.bloquear("m", "f", conversa = "conversa-golpe")
    b.liberar("1234")
    assertTrue(novo().bloquear("m", "f", conversa = "outra-conversa"))
  }

  @Test
  fun depoisDe5MinAMesmaConversaBloqueia() {
    val b = novo()
    b.bloquear("m", "f", conversa = "conversa-golpe")
    b.liberar("1234")
    agoraMs += Bloqueio.CARENCIA_MS
    assertTrue(novo().bloquear("m", "f", conversa = "conversa-golpe"))
  }
}
