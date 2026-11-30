package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DecisaoVigiaTest {
  private val liberados = setOf(
    "com.saposidosos.app",
    "com.whatsapp",
    "com.samsung.android.dialer",
    "com.samsung.android.incallui",
    "com.samsung.android.honeyboard",
    "com.google.android.permissioncontroller",
  )

  private fun entrada(
    pacote: String,
    ativo: Boolean = true,
    ehTelaInicial: Boolean = true,
    telaBloqueada: Boolean = false,
    janelaWifiLiberada: Boolean = false,
    emLigacao: Boolean = false,
  ) = EntradaVigia(
    pacote = pacote,
    ativo = ativo,
    ehTelaInicial = ehTelaInicial,
    telaBloqueada = telaBloqueada,
    liberados = liberados,
    sistemaUi = "com.android.systemui",
    outrasTelasIniciais = setOf("com.sec.android.app.launcher"),
    pacoteConfiguracoes = "com.android.settings",
    janelaWifiLiberada = janelaWifiLiberada,
    emLigacao = emLigacao,
  )

  @Test fun inativoLiberaTudo() {
    assertEquals(AcaoVigia.LIBERAR, decidirVigia(entrada("com.android.chrome", ativo = false)))
    assertEquals(AcaoVigia.LIBERAR, decidirVigia(entrada("com.android.chrome", ehTelaInicial = false)))
  }

  @Test fun telaBloqueadaLiberaTudo() {
    assertEquals(AcaoVigia.LIBERAR, decidirVigia(entrada("com.android.systemui", telaBloqueada = true)))
    assertEquals(AcaoVigia.LIBERAR, decidirVigia(entrada("com.android.chrome", telaBloqueada = true)))
  }

  @Test fun discadorETelaDeChamadaSaoLiberados() {
    assertEquals(AcaoVigia.LIBERAR, decidirVigia(entrada("com.samsung.android.incallui")))
    assertEquals(AcaoVigia.LIBERAR, decidirVigia(entrada("com.samsung.android.dialer")))
  }

  @Test fun appsLiberados() {
    for (p in listOf("com.saposidosos.app", "com.whatsapp", "com.samsung.android.honeyboard", "com.google.android.permissioncontroller")) {
      assertEquals(p, AcaoVigia.LIBERAR, decidirVigia(entrada(p)))
    }
  }

  @Test fun barraDeCima() = assertEquals(AcaoVigia.FECHAR_BARRA, decidirVigia(entrada("com.android.systemui")))

  @Test fun recentesDeOutraTelaInicial() =
    assertEquals(AcaoVigia.INICIO_SEM_AVISO, decidirVigia(entrada("com.sec.android.app.launcher")))

  @Test fun configuracoesBloqueadas() =
    assertEquals(AcaoVigia.INICIO_COM_AVISO, decidirVigia(entrada("com.android.settings")))

  @Test fun janelaDoWifiLiberadaSoDuranteOPedido() {
    assertEquals(AcaoVigia.LIBERAR, decidirVigia(entrada("com.android.settings", janelaWifiLiberada = true)))
    assertEquals(AcaoVigia.INICIO_COM_AVISO, decidirVigia(entrada("com.android.settings", janelaWifiLiberada = false)))
  }

  @Test fun outroApp() = assertEquals(AcaoVigia.INICIO_COM_AVISO, decidirVigia(entrada("com.android.chrome")))

  @Test fun avisoNoMaximoACada10s() {
    assertTrue(podeMostrarAviso(null, 0))
    assertFalse(podeMostrarAviso(0, 9_999))
    assertTrue(podeMostrarAviso(0, 10_000))
  }

  @Test fun durantePedidoOuLigacaoLiberaQualquerTelaDeChamada() {
    assertEquals(AcaoVigia.LIBERAR, decidirVigia(entrada("com.android.incallui", emLigacao = true)))
    assertEquals(AcaoVigia.LIBERAR, decidirVigia(entrada("com.android.systemui", emLigacao = true)))
    assertEquals(AcaoVigia.INICIO_COM_AVISO, decidirVigia(entrada("com.android.incallui", emLigacao = false)))
  }
}
