package com.saposidosos.protecao

import android.telecom.CallAudioState
import android.telecom.Call
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FocoLigacaoTest {
  @Test fun estadosDoTelecomViramEstadosDaTela() {
    assertEquals(EstadoCall.TOCANDO, estadoCallDe(Call.STATE_RINGING))
    assertEquals(EstadoCall.TOCANDO, estadoCallDe(Call.STATE_SIMULATED_RINGING))
    assertEquals(EstadoCall.DISCANDO, estadoCallDe(Call.STATE_DIALING))
    assertEquals(EstadoCall.DISCANDO, estadoCallDe(Call.STATE_CONNECTING))
    assertEquals(EstadoCall.DISCANDO, estadoCallDe(Call.STATE_SELECT_PHONE_ACCOUNT))
    assertEquals(EstadoCall.ATIVA, estadoCallDe(Call.STATE_ACTIVE))
    assertEquals(EstadoCall.ESPERA, estadoCallDe(Call.STATE_HOLDING))
    assertEquals(EstadoCall.DESCONECTADA, estadoCallDe(Call.STATE_DISCONNECTING))
    assertEquals(EstadoCall.DESCONECTADA, estadoCallDe(Call.STATE_DISCONNECTED))
    assertNull(estadoCallDe(Call.STATE_NEW))
    assertNull(estadoCallDe(Call.STATE_AUDIO_PROCESSING))
  }

  private data class C(val nome: String, val estado: EstadoCall?, val bloqueada: Boolean = false)
  private fun foco(vararg c: C) = focoEntre(c.toList(), { it.estado }, { it.bloqueada })?.nome

  @Test fun segundaLigacaoTocandoGanhaOFoco() =
    assertEquals("b", foco(C("a", EstadoCall.ATIVA), C("b", EstadoCall.TOCANDO)))

  @Test fun ligacaoBloqueadaNuncaGanhaOFoco() =
    assertEquals("a", foco(C("a", EstadoCall.ATIVA), C("b", EstadoCall.TOCANDO, bloqueada = true)))

  @Test fun ativaGanhaDaQueEstaEmEspera() =
    assertEquals("b", foco(C("a", EstadoCall.ESPERA), C("b", EstadoCall.ATIVA)))

  @Test fun chamandoGanhaDaQueEstaEmEspera() =
    assertEquals("b", foco(C("a", EstadoCall.ESPERA), C("b", EstadoCall.DISCANDO)))

  @Test fun soEsperaAindaTemFoco() =
    assertEquals("a", foco(C("a", EstadoCall.ESPERA)))

  @Test fun desconectadaOuSemEstadoNaoTemFoco() {
    assertNull(foco(C("a", EstadoCall.DESCONECTADA), C("b", null)))
    assertNull(foco())
  }

  @Test fun vivaVozLigaQuandoEstaNoFoneDoOuvido() =
    assertEquals(
      CallAudioState.ROUTE_SPEAKER,
      proximaRota(CallAudioState.ROUTE_EARPIECE, CallAudioState.ROUTE_EARPIECE or CallAudioState.ROUTE_SPEAKER),
    )

  @Test fun vivaVozDesligaVoltandoParaOFoneDoOuvido() =
    assertEquals(
      CallAudioState.ROUTE_WIRED_OR_EARPIECE,
      proximaRota(CallAudioState.ROUTE_SPEAKER, CallAudioState.ROUTE_EARPIECE or CallAudioState.ROUTE_SPEAKER),
    )

  @Test fun vivaVozDesligaVoltandoParaOBluetoothConectado() =
    assertEquals(
      CallAudioState.ROUTE_BLUETOOTH,
      proximaRota(
        CallAudioState.ROUTE_SPEAKER,
        CallAudioState.ROUTE_EARPIECE or CallAudioState.ROUTE_SPEAKER or CallAudioState.ROUTE_BLUETOOTH,
      ),
    )

  @Test fun noBluetoothOVivaVozLiga() =
    assertEquals(
      CallAudioState.ROUTE_SPEAKER,
      proximaRota(CallAudioState.ROUTE_BLUETOOTH, CallAudioState.ROUTE_SPEAKER or CallAudioState.ROUTE_BLUETOOTH),
    )
}
