package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PacotesBloqueadosTest {
  @Test
  fun whatsappFacebookEMessengerSaoPausados() {
    for (p in listOf("com.whatsapp", "com.facebook.katana", "com.facebook.orca")) {
      assertTrue(p, PacotesBloqueados.pausa(p, smsPadrao = null))
    }
  }

  @Test
  fun smsDoGoogleDaSamsungEOPadraoDoAparelhoSaoPausados() {
    assertTrue(PacotesBloqueados.pausa("com.google.android.apps.messaging", null))
    assertTrue(PacotesBloqueados.pausa("com.samsung.android.messaging", null))
    assertTrue(PacotesBloqueados.pausa("com.exemplo.sms", smsPadrao = "com.exemplo.sms"))
  }

  @Test
  fun telefoneCameraEOProprioAppNaoSao() {
    for (p in listOf("com.samsung.android.dialer", "com.google.android.dialer", "com.sec.android.app.camera", "com.saposidosos.app")) {
      assertFalse(p, PacotesBloqueados.pausa(p, smsPadrao = null))
    }
  }

  @Test
  fun listaParaOServicoIncluiOSmsPadrao() {
    val lista = PacotesBloqueados.lista(smsPadrao = "com.exemplo.sms")
    assertTrue("com.exemplo.sms" in lista)
    assertEquals(lista.size, lista.toSet().size)
  }
}
