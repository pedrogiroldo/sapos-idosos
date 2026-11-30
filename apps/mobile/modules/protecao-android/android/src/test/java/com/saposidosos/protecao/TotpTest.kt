package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TotpTest {
  private val segredo = "12345678901234567890".toByteArray()

  @Test
  fun vetoresRfc6238() {
    // RFC 6238, apêndice B (SHA1): os 6 últimos dígitos dos valores de 8.
    val esperados = mapOf(
      59L to "287082",
      1111111109L to "081804",
      1111111111L to "050471",
      1234567890L to "005924",
      2000000000L to "279037",
      20000000000L to "353130",
    )
    for ((segundos, codigo) in esperados) assertEquals(codigo, Totp.codigo(segredo, segundos / 30))
  }

  @Test
  fun aceitaDoisPeriodosDeDiferenca() {
    val agora = 1_111_111_111L
    val periodo = agora / 30
    assertEquals(periodo - 2, Totp.periodoValido(segredo, Totp.codigo(segredo, periodo - 2), agora, -1))
    assertEquals(periodo + 2, Totp.periodoValido(segredo, Totp.codigo(segredo, periodo + 2), agora, -1))
  }

  @Test
  fun recusaTres() {
    val agora = 1_111_111_111L
    val periodo = agora / 30
    assertNull(Totp.periodoValido(segredo, Totp.codigo(segredo, periodo - 3), agora, -1))
    assertNull(Totp.periodoValido(segredo, Totp.codigo(segredo, periodo + 3), agora, -1))
  }

  @Test
  fun codigoJaUsadoNaoValeDeNovo() {
    val agora = 1_111_111_111L
    val periodo = agora / 30
    assertNull(Totp.periodoValido(segredo, Totp.codigo(segredo, periodo), agora, periodo))
  }

  @Test
  fun recusaCodigoMalFormado() {
    assertNull(Totp.periodoValido(segredo, "12a456", 1_111_111_111L, -1))
    assertNull(Totp.periodoValido(segredo, "12345", 1_111_111_111L, -1))
  }

  @Test
  fun base32DoVetor() {
    assertEquals("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", Base32.codificar(segredo))
  }
}
