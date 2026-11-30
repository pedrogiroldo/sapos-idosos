package com.saposidosos.protecao

import android.provider.CallLog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PerdidaDeContatoTest {
  private val ana = Contato("1", "Ana", "+5511987654321", "Filha")
  private val carlos = Contato("2", "Carlos", "+5511912345678", "Filho")
  private val desconhecido = "+5511955554444"
  private val golpista = "+5511940028922"
  private val contatos = listOf(ana, carlos).associateBy { it.numero }
  private val ehGolpe = golpeNaBase(setOf(golpista))

  private fun perdida(numero: String?, data: Long, tipo: Int = CallLog.Calls.MISSED_TYPE) =
    LinhaPerdida(numero, data, tipo)

  private fun resultado(vararg linhas: LinhaPerdida) =
    perdidaDeContato(linhas.toList(), { contatos[it] }, ehGolpe)

  @Test fun soDeContatoDevolveNomeEQuantidade() {
    assertEquals(PerdidaDeContato("Ana", ana.numero, 2), resultado(perdida(ana.numero, 10), perdida(ana.numero, 20)))
  }

  @Test fun misturaComDesconhecidoSoContaOContato() {
    assertEquals(
      PerdidaDeContato("Ana", ana.numero, 1),
      resultado(perdida(desconhecido, 30), perdida(ana.numero, 10)),
    )
  }

  @Test fun golpeNaListaEhIgnorado() {
    val golpeContato = Contato("3", "Falso", golpista, null)
    val r = perdidaDeContato(
      listOf(perdida(golpista, 30), perdida(ana.numero, 10)),
      { if (it == golpista) golpeContato else contatos[it] },
      ehGolpe,
    )
    assertEquals(PerdidaDeContato("Ana", ana.numero, 1), r)
  }

  @Test fun variasDeContatosDiferentesUsaOMaisRecenteEATotal() {
    assertEquals(
      PerdidaDeContato("Carlos", carlos.numero, 3),
      resultado(perdida(ana.numero, 10), perdida(carlos.numero, 30), perdida(ana.numero, 20)),
    )
  }

  @Test fun nenhumaDeContatoDevolveNull() {
    assertNull(resultado(perdida(desconhecido, 10), perdida(golpista, 20)))
    assertNull(resultado())
  }

  @Test fun ignoraNaoPerdidasEEscondidas() {
    assertNull(resultado(perdida(ana.numero, 10, CallLog.Calls.REJECTED_TYPE)))
    assertNull(resultado(LinhaPerdida(ana.numero, 10, CallLog.Calls.MISSED_TYPE, CallLog.Calls.PRESENTATION_RESTRICTED)))
  }
}
