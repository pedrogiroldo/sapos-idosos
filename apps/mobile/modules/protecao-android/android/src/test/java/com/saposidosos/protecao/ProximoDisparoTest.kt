package com.saposidosos.protecao

import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ProximoDisparoTest {
  // 29/11/2026 é domingo.
  private val agora = LocalDateTime.of(2026, 11, 29, 8, 0)

  private fun alarme(repetir: String = "todoDia", hora: Int = 7, dias: List<Int> = emptyList(), ligado: Boolean = true) =
    AlarmeLocal("a1", hora, 0, repetir, dias, ligado)

  @Test fun todoDiaPassadoVaiParaAmanha() =
    assertEquals(LocalDateTime.of(2026, 11, 30, 7, 0), proximoDisparo(alarme(), agora))

  @Test fun todoDiaAindaHoje() =
    assertEquals(LocalDateTime.of(2026, 11, 29, 9, 0), proximoDisparo(alarme(hora = 9), agora))

  @Test fun mesmoMinutoContaComoPassado() =
    assertEquals(LocalDateTime.of(2026, 11, 30, 8, 0), proximoDisparo(alarme(hora = 8), agora))

  @Test fun semanaPulaFimDeSemana() =
    assertEquals(
      LocalDateTime.of(2026, 11, 30, 7, 0),
      proximoDisparo(alarme("semana"), LocalDateTime.of(2026, 11, 27, 23, 0)),
    )

  @Test fun umaVezPassadaVaiParaAmanha() =
    assertEquals(LocalDateTime.of(2026, 11, 30, 7, 0), proximoDisparo(alarme("umaVez"), agora))

  @Test fun diasEscolhidos() =
    assertEquals(LocalDateTime.of(2026, 12, 2, 7, 0), proximoDisparo(alarme("dias", dias = listOf(3)), agora))

  @Test fun domingoEscolhido() =
    assertEquals(LocalDateTime.of(2026, 12, 6, 7, 0), proximoDisparo(alarme("dias", dias = listOf(0)), agora))

  @Test fun desligadoDevolveNull() = assertNull(proximoDisparo(alarme(ligado = false), agora))
}
