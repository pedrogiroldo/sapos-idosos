package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BaseLocalTest {
  private val embutida = mapOf("+5511900000001" to "falso_banco")

  @Test fun semNadaGravadoDevolveSoEmbutida() {
    assertEquals(embutida, BaseLocal(FakePrefs(), embutida).numeros())
  }

  @Test fun gravarEAdicionarTesteFazemUniao() {
    val base = BaseLocal(FakePrefs(), embutida)
    base.gravar(mapOf("+5511900000002" to "pix_urgente"), 3)
    base.adicionarTeste("+5511900000003", "outro")
    assertEquals(
      mapOf(
        "+5511900000001" to "falso_banco",
        "+5511900000002" to "pix_urgente",
        "+5511900000003" to "outro",
      ),
      base.numeros(),
    )
    assertEquals(3, base.versao())
  }

  @Test fun jsonInvalidoUsaEmbutida() {
    val prefs = FakePrefs()
    prefs.dados["numeros"] = "{quebrado"
    assertEquals(embutida, BaseLocal(prefs, embutida).numeros())
  }

  @Test fun regraPadraoEAvisar() {
    assertEquals(Regra.AVISAR, BaseLocal(FakePrefs(), embutida).regra)
  }

  @Test fun regraPersiste() {
    val prefs = FakePrefs()
    BaseLocal(prefs, embutida).regra = Regra.BLOQUEAR
    assertEquals(Regra.BLOQUEAR, BaseLocal(prefs, embutida).regra)
  }

  @Test fun adicionarTesteNormalizaONumero() {
    val base = BaseLocal(FakePrefs(), embutida)
    base.adicionarTeste("(11) 98765-4321", "falso_banco")
    assertEquals("falso_banco", base.numeros()["+5511987654321"])
    assertFalse(base.numeros().containsKey("(11) 98765-4321"))
  }

  @Test fun adicionarTesteIgnoraNumeroInvalido() {
    val base = BaseLocal(FakePrefs(), embutida)
    base.adicionarTeste("123", "outro")
    assertEquals(embutida, base.numeros())
  }

  @Test fun gravarNormalizaChavesEIgnoraInvalidas() {
    val base = BaseLocal(FakePrefs(), embutida)
    base.gravar(mapOf("11 3333-4444" to "pix_urgente", "abc" to "outro"), 2)
    assertEquals(
      mapOf("+5511900000001" to "falso_banco", "+551133334444" to "pix_urgente"),
      base.numeros(),
    )
  }

  @Test fun gravarExtrasNormalizaEDescartaInvalidos() {
    val base = BaseLocal(FakePrefs(), embutida)
    base.gravarExtras(listOf("11900000020", "123"))
    val numeros = base.numeros()
    assertEquals("outro", numeros["+5511900000020"])
    assertFalse(numeros.containsKey("123"))
    assertEquals(2, numeros.size)
  }

  @Test fun gravarExtrasSubstituiOsAnteriores() {
    val base = BaseLocal(FakePrefs(), embutida)
    base.gravarExtras(listOf("11900000020"))
    base.gravarExtras(listOf("11900000021"))
    val numeros = base.numeros()
    assertFalse(numeros.containsKey("+5511900000020"))
    assertEquals("outro", numeros["+5511900000021"])
  }

  @Test fun extrasNaoMexemNaBaseGravadaNemNaVersao() {
    val base = BaseLocal(FakePrefs(), embutida)
    base.gravar(mapOf("+5511900000002" to "pix_urgente"), 4)
    base.gravarExtras(listOf("11900000020"))
    assertEquals(4, base.versao())
    assertEquals("pix_urgente", base.numeros()["+5511900000002"])
  }

  @Test fun camposDaAssistenteTemPadroes() {
    val base = BaseLocal(FakePrefs(), embutida)
    assertFalse(base.assistenteLigada)
    assertFalse(base.contaDeTeste)
    assertNull(base.numeroAssistente)
    assertNull(base.urlApi)
    assertNull(base.tokenApi)
  }

  @Test fun camposDaAssistentePersistem() {
    val prefs = FakePrefs()
    val base = BaseLocal(prefs, embutida)
    base.assistenteLigada = true
    base.contaDeTeste = true
    base.numeroAssistente = "+5511900000099"
    base.urlApi = "https://api.exemplo.test"
    base.tokenApi = "token-sintetico"
    val outra = BaseLocal(prefs, embutida)
    assertTrue(outra.assistenteLigada)
    assertTrue(outra.contaDeTeste)
    assertEquals("+5511900000099", outra.numeroAssistente)
    assertEquals("https://api.exemplo.test", outra.urlApi)
    assertEquals("token-sintetico", outra.tokenApi)
  }

  @Test fun numeroAssistenteGuardaOValorComoFoiDado() {
    val prefs = FakePrefs()
    BaseLocal(prefs, embutida).numeroAssistente = "+14155550100"
    assertEquals("+14155550100", BaseLocal(prefs, embutida).numeroAssistente)
  }

  @Test fun modoLigarENumeroDeDiscagem() {
    val base = BaseLocal(FakePrefs(), embutida)
    assertFalse(base.modoLigar)
    assertNull(base.numeroDiscagem)
    base.modoLigar = true
    base.numeroDiscagem = "0015550000099"
    assertTrue(base.modoLigar)
    assertEquals("0015550000099", base.numeroDiscagem)
  }
}
