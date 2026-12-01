package com.saposidosos.protecao

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class FilaEventosTest {
  private fun evento(id: String) = JSONObject().put("id", id).put("tipo", "ligacao_avisada")

  // O serviço de triagem e o JS abrem cada um a sua FilaEventos sobre o mesmo arquivo:
  // a trava tem de valer entre instâncias, senão um "confirmar" apaga um evento recém-chegado.
  @Test fun duasInstanciasAoMesmoTempoNaoPerdemEventos() {
    val prefs = FakePrefs()
    val doServico = FilaEventos(prefs)
    val doJs = FilaEventos(prefs)
    val erros = java.util.concurrent.atomic.AtomicReference<Throwable?>(null)
    val confirmando = Thread {
      try {
        repeat(3000) { doJs.confirmar(setOf("nao-existe")) }
      } catch (e: Throwable) {
        erros.set(e)
      }
    }
    confirmando.start()
    (1..150).forEach { doServico.acrescentar(evento("e$it")) }
    confirmando.join()
    assertEquals(null, erros.get())
    assertEquals(150, doServico.pendentes().size)
  }

  @Test fun acrescentaELeNaOrdem() {
    val fila = FilaEventos(FakePrefs())
    fila.acrescentar(evento("a"))
    fila.acrescentar(evento("b"))
    assertEquals(listOf("a", "b"), fila.pendentes().map { it.getString("id") })
  }

  @Test fun confirmarRemoveSoOsIdsDados() {
    val fila = FilaEventos(FakePrefs())
    listOf("a", "b", "c").forEach { fila.acrescentar(evento(it)) }
    fila.confirmar(setOf("a", "c"))
    assertEquals(listOf("b"), fila.pendentes().map { it.getString("id") })
  }

  @Test fun guardaNoMaximo200EDescartaOsMaisAntigos() {
    val fila = FilaEventos(FakePrefs())
    (1..201).forEach { fila.acrescentar(evento("e$it")) }
    val ids = fila.pendentes().map { it.getString("id") }
    assertEquals(200, ids.size)
    assertEquals("e2", ids.first())
    assertEquals("e201", ids.last())
  }

  @Test fun jsonInvalidoViraFilaVaziaEVoltaAFuncionar() {
    val prefs = FakePrefs()
    prefs.dados["fila"] = "[quebrado"
    val fila = FilaEventos(prefs)
    assertTrue(fila.pendentes().isEmpty())
    fila.acrescentar(evento("a"))
    assertEquals(listOf("a"), fila.pendentes().map { it.getString("id") })
  }

  @Test fun novoEventoTemIdUuidEHoraEmUtc() {
    val e = FilaEventos.novoEvento("ligacao_bloqueada", JSONObject().put("tipoGolpe", "falso_inss"))
    UUID.fromString(e.getString("id"))
    assertEquals("ligacao_bloqueada", e.getString("tipo"))
    assertTrue(e.getString("ocorridoEm").endsWith("Z"))
    assertEquals("falso_inss", e.getJSONObject("dados").getString("tipoGolpe"))
  }
}
