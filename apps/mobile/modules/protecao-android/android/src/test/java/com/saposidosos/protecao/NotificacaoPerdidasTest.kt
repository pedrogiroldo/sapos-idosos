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

  private fun perdida(numero: String?, data: Long, tipo: Int = CallLog.Calls.MISSED_TYPE) =
    LinhaPerdida(numero, data, tipo)

  private fun aviso(vararg linhas: LinhaPerdida) = avisoPerdidas(linhas.toList(), nomeDe, formatar)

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
    assertEquals("Você perdeu uma ligação de número escondido", a.titulo)
    assertNull(a.numero)
    val b = aviso(perdida("", 10))!!
    assertNull(b.numero)
  }

  @Test fun linkAbreAConfirmacaoComONumero() {
    assertEquals("saposidosos://ligar?numero=%2B5511987654321", linkPerdidas(ana))
  }

  @Test fun semNumeroOLinkAbreOApp() {
    assertEquals("saposidosos://", linkPerdidas(null))
  }
}
