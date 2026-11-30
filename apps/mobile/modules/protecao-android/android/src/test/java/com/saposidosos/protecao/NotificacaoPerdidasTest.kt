package com.saposidosos.protecao

import android.provider.CallLog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NotificacaoPerdidasTest {
  private val ana = "+5511987654321"
  private val desconhecido = "+5511955554444"
  private val nomes = mapOf(ana to "Ana")
  private val nomeDe: (String) -> String? = { nomes[it] }
  private val formatar: (String) -> String = { if (it == desconhecido) "(11) 95555-4444" else it }
  private val golpista = "+5511940028922"
  private val ehGolpe = golpeNaBase(setOf(golpista))

  private fun perdida(
    numero: String?,
    data: Long,
    tipo: Int = CallLog.Calls.MISSED_TYPE,
    apresentacao: Int = CallLog.Calls.PRESENTATION_ALLOWED,
  ) = LinhaPerdida(numero, data, tipo, apresentacao)

  private fun aviso(vararg linhas: LinhaPerdida) = avisoPerdidas(linhas.toList(), nomeDe, formatar, ehGolpe)

  @Test fun semPerdidasNaoHaAviso() {
    assertNull(aviso())
  }

  @Test fun umaDeContatoMostraONome() {
    val a = aviso(perdida(ana, 10))!!
    assertEquals("Você perdeu uma ligação de Ana", a.titulo)
    assertNull(a.texto)
    assertEquals(ana, a.numero)
  }

  @Test fun umaDeForaDosContatosMostraONumeroFormatado() {
    val a = aviso(perdida(desconhecido, 10))!!
    assertEquals("Você perdeu uma ligação de (11) 95555-4444", a.titulo)
    assertEquals(desconhecido, a.numero)
  }

  @Test fun variasContamTodasEMostramAUltimaPessoaEmbaixo() {
    val a = aviso(perdida(desconhecido, 10), perdida(ana, 30), perdida(desconhecido, 20))!!
    assertEquals("Você perdeu 3 ligações", a.titulo)
    assertEquals("Ana", a.texto)
    assertEquals(ana, a.numero)
  }

  @Test fun recusadasEBloqueadasNaoContam() {
    val a = aviso(
      perdida(ana, 10),
      perdida(desconhecido, 40, CallLog.Calls.REJECTED_TYPE),
      perdida(desconhecido, 50, CallLog.Calls.BLOCKED_TYPE),
    )!!
    assertEquals("Você perdeu uma ligação de Ana", a.titulo)
    assertEquals(ana, a.numero)
  }

  @Test fun soRecusadasEBloqueadasNaoGeramAviso() {
    assertNull(
      aviso(
        perdida(ana, 10, CallLog.Calls.REJECTED_TYPE),
        perdida(desconhecido, 20, CallLog.Calls.BLOCKED_TYPE),
        perdida(ana, 30, CallLog.Calls.INCOMING_TYPE),
      ),
    )
  }

  @Test fun numeroEscondidoNaoOfereceLigarDeVolta() {
    val a = aviso(perdida(null, 10))!!
    assertEquals("Você perdeu uma ligação de um número escondido", a.titulo)
    assertNull(a.numero)
    val b = aviso(perdida("", 10))!!
    assertNull(b.numero)
  }

  @Test fun numeroEscondidoPelaApresentacaoMesmoComNumeroNoHistorico() {
    val a = aviso(perdida(desconhecido, 10, apresentacao = CallLog.Calls.PRESENTATION_RESTRICTED))!!
    assertEquals("Você perdeu uma ligação de um número escondido", a.titulo)
    assertNull(a.numero)
    assertNull(aviso(perdida(ana, 10, apresentacao = CallLog.Calls.PRESENTATION_UNKNOWN))!!.numero)
    assertNull(aviso(perdida(ana, 10, apresentacao = CallLog.Calls.PRESENTATION_PAYPHONE))!!.numero)
  }

  @Test fun variasComAUltimaEscondidaMostramNumeroEscondidoComMaiuscula() {
    val a = aviso(perdida(ana, 10), perdida(null, 20))!!
    assertEquals("Você perdeu 2 ligações", a.titulo)
    assertEquals("Número escondido", a.texto)
    assertNull(a.numero)
  }

  @Test fun soUmaPerdidaDeGolpeNaoGeraAviso() {
    assertNull(aviso(perdida(golpista, 10)))
    // O histórico pode trazer o número em outro formato: a base compara normalizado.
    assertNull(aviso(perdida("011940028922", 10)))
  }

  @Test fun golpeMaisRecenteNaoContaNemViraOLigarDeVolta() {
    val a = aviso(perdida(desconhecido, 10), perdida(ana, 20), perdida(golpista, 30))!!
    assertEquals("Você perdeu 2 ligações", a.titulo)
    assertEquals("Ana", a.texto)
    assertEquals(ana, a.numero)
  }

  @Test fun numeroQueNaoNormalizaNaoEGolpeNemQuebra() {
    assertEquals(false, ehGolpe(""))
    assertEquals(false, ehGolpe("abc"))
    assertEquals(false, ehGolpe("190"))
    val a = aviso(perdida("abc", 10), perdida(null, 5))!!
    assertEquals("Você perdeu 2 ligações", a.titulo)
  }

  @Test fun linkAbreAConfirmacaoComONumero() {
    assertEquals("saposidosos://ligar?numero=%2B5511987654321", linkPerdidas(ana))
  }

  @Test fun semNumeroOLinkAbreOApp() {
    assertEquals("saposidosos://", linkPerdidas(null))
  }
}
