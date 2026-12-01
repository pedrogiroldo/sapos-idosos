package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RedesWifiTest {
  private val wpa = "[WPA2-PSK-CCMP][ESS]"

  @Test fun juntaMesmoNomeFicandoComMelhorSinal() {
    val redes = juntarRedes(listOf(RedeBruta("Casa", -80, wpa), RedeBruta("Casa", -55, wpa)), null)
    assertEquals(listOf(RedeWifiLocal("Casa", 3, true, false)), redes)
  }

  @Test fun escondeSemNome() {
    val redes = juntarRedes(listOf(RedeBruta("", -50, wpa), RedeBruta("<unknown ssid>", -50, wpa), RedeBruta("A", -50, wpa)), null)
    assertEquals(listOf("A"), redes.map { it.nome })
  }

  @Test fun ordenaPorSinalComAtualPrimeiro() {
    val redes = juntarRedes(
      listOf(RedeBruta("Fraca", -85, wpa), RedeBruta("Forte", -50, wpa), RedeBruta("Atual", -80, wpa)),
      "Atual",
    )
    assertEquals(listOf("Atual", "Forte", "Fraca"), redes.map { it.nome })
    assertTrue(redes[0].atual)
    assertFalse(redes[1].atual)
  }

  @Test fun limitaACinco() {
    val brutas = (1..8).map { RedeBruta("R$it", -40 - it, wpa) } + RedeBruta("Atual", -90, wpa)
    val redes = juntarRedes(brutas, "Atual")
    assertEquals(5, redes.size)
    assertEquals("Atual", redes[0].nome)
  }

  @Test fun nivelPorRssi() {
    assertEquals(3, nivel(-50))
    assertEquals(3, nivel(-60))
    assertEquals(2, nivel(-70))
    assertEquals(2, nivel(-75))
    assertEquals(1, nivel(-85))
  }

  @Test fun semSenhaQuandoAberta() {
    assertFalse(comSenha("[ESS]"))
    assertTrue(comSenha(wpa))
    assertTrue(comSenha("[WEP][ESS]"))
    assertTrue(comSenha("[RSN-SAE-CCMP][ESS]"))
  }
}
