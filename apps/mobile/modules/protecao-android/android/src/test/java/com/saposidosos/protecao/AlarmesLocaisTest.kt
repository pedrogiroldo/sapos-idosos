package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AlarmesLocaisTest {
  private fun alarme(id: String = "a1", repetir: String = "todoDia", hora: Int = 7, minuto: Int = 0, dias: List<Int> = emptyList()) =
    AlarmeLocal(id, hora, minuto, repetir, dias, true)

  @Test fun gravaELeDeVolta() {
    val locais = AlarmesLocais(FakePrefs())
    val lista = listOf(alarme(), alarme("a2", "dias", 12, 30, listOf(1, 3)))
    assertTrue(locais.gravar(lista))
    assertEquals(lista, locais.lista())
    assertEquals(lista[1], locais.acharPorId("a2"))
    assertNull(locais.acharPorId("x"))
  }

  @Test fun recusaMaisDeQuatro() {
    val locais = AlarmesLocais(FakePrefs())
    locais.gravar(listOf(alarme()))
    assertFalse(locais.gravar((1..5).map { alarme("a$it") }))
    assertEquals(listOf(alarme()), locais.lista())
  }

  @Test fun recusaHoraInvalida() {
    val locais = AlarmesLocais(FakePrefs())
    assertFalse(locais.gravar(listOf(alarme(hora = 24))))
    assertFalse(locais.gravar(listOf(alarme(minuto = 60))))
    assertFalse(locais.gravar(listOf(alarme(repetir = "sempre"))))
    assertFalse(locais.gravar(listOf(alarme(repetir = "dias", dias = listOf(7)))))
  }

  @Test fun recusaDiasVaziosComRepetirDias() {
    assertFalse(AlarmesLocais(FakePrefs()).gravar(listOf(alarme(repetir = "dias"))))
  }

  @Test fun jsonInvalidoDevolveVazio() {
    val prefs = FakePrefs()
    prefs.dados["alarmes"] = "{quebrado"
    assertEquals(emptyList<AlarmeLocal>(), AlarmesLocais(prefs).lista())
  }

  @Test fun desligarSeUmaVezSoMexeNoUmaVez() {
    val locais = AlarmesLocais(FakePrefs())
    locais.gravar(listOf(alarme("a1", "umaVez"), alarme("a2")))
    locais.desligarSeUmaVez("a1")
    locais.desligarSeUmaVez("a2")
    assertFalse(locais.acharPorId("a1")!!.ligado)
    assertTrue(locais.acharPorId("a2")!!.ligado)
  }
}
