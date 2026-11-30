package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MedidasLigacaoTest {
  @Test fun circuloNoMaximoQuandoSobraEspaco() {
    assertEquals(180, ladoDoCirculo(alturaUtil = 800, alturaTextos = 500, maximo = 180, minimo = 96))
  }

  @Test fun circuloEncolheParaOQueSobra() {
    assertEquals(125, ladoDoCirculo(alturaUtil = 618, alturaTextos = 493, maximo = 180, minimo = 96))
  }

  @Test fun circuloNoMinimoExatoAindaAparece() {
    assertEquals(96, ladoDoCirculo(alturaUtil = 596, alturaTextos = 500, maximo = 180, minimo = 96))
  }

  @Test fun circuloSomeAntesDeQualquerTexto() {
    assertNull(ladoDoCirculo(alturaUtil = 618, alturaTextos = 553, maximo = 180, minimo = 96))
  }

  @Test fun circuloSomeQuandoOsTextosJaPassamDaTela() {
    assertNull(ladoDoCirculo(alturaUtil = 500, alturaTextos = 700, maximo = 160, minimo = 96))
  }

  @Test fun circuloSomeQuandoOMaximoEMenorQueOMinimo() {
    // Tela estreita: a largura limita o máximo abaixo do mínimo.
    assertNull(ladoDoCirculo(alturaUtil = 900, alturaTextos = 100, maximo = 80, minimo = 96))
  }

  // ---------- orçamento da tela: botões primeiro, textos com o que sobra ----------

  private fun orc(
    alturaUtil: Int,
    alturaBotoes: Int = 300,
    alturaTextos: Int = 300,
    alturaTextosNomeUmaLinha: Int = 250,
    secundarios: List<Secundario> = listOf(Secundario(altura = 60, tamanho = 24f), Secundario(altura = 60, tamanho = 24f)),
  ) = orcamento(
    alturaUtil = alturaUtil,
    alturaBotoes = alturaBotoes,
    alturaTextos = alturaTextos,
    alturaTextosNomeUmaLinha = alturaTextosNomeUmaLinha,
    secundarios = secundarios,
    tamanhoMinimo = 18f,
    circuloMaximo = 180,
    circuloMinimo = 96,
    margemCirculo = 24,
  )

  @Test fun tudoCabeComOCirculoInteiro() {
    val o = orc(alturaUtil = 1000)
    assertEquals(Orcamento(alturaTopo = 700, alturaBotoes = 300, ladoCirculo = 180, nomeEmUmaLinha = false, tetoSecundarios = null), o)
  }

  @Test fun circuloEncolheComOQueSobraDepoisDosBotoes() {
    // 750 - 300 (botões) = 450 de topo; 450 - 300 (textos) - 24 (margem) = 126.
    assertEquals(126, orc(alturaUtil = 750).ladoCirculo)
  }

  @Test fun circuloSomeAntesDosTextos() {
    val o = orc(alturaUtil = 650)
    assertNull(o.ladoCirculo)
    assertFalse(o.nomeEmUmaLinha)
    assertNull(o.tetoSecundarios)
    assertEquals(350, o.alturaTopo)
  }

  @Test fun semCaberNemSemCirculoONomeVaiParaUmaLinha() {
    val o = orc(alturaUtil = 560)
    assertNull(o.ladoCirculo)
    assertTrue(o.nomeEmUmaLinha)
    assertNull(o.tetoSecundarios)
  }

  @Test fun depoisDoNomeOsSecundariosEncolhem() {
    // Topo de 230; com o nome em 1 linha os textos ocupam 250: faltam 20.
    // Teto 20: cada secundário (60 de altura, tamanho 24) perde 60 × 4/24 = 10 → 20 no total.
    val o = orc(alturaUtil = 530)
    assertTrue(o.nomeEmUmaLinha)
    assertEquals(20f, o.tetoSecundarios!!, 0.001f)
  }

  @Test fun secundariosNuncaFicamAbaixoDoMinimo() {
    val o = orc(alturaUtil = 400)
    assertTrue(o.nomeEmUmaLinha)
    assertEquals(18f, o.tetoSecundarios!!, 0.001f)
  }

  @Test fun botoesNuncaSaoReduzidos() {
    val o = orc(alturaUtil = 400)
    assertEquals(300, o.alturaBotoes)
    assertEquals(100, o.alturaTopo)
    // Nem quando só os botões já passam da tela: o topo fica com zero.
    val apertado = orc(alturaUtil = 250)
    assertEquals(300, apertado.alturaBotoes)
    assertEquals(0, apertado.alturaTopo)
  }

  @Test fun semSecundariosNaoHaTeto() {
    val o = orc(alturaUtil = 400, secundarios = emptyList())
    assertTrue(o.nomeEmUmaLinha)
    assertNull(o.tetoSecundarios)
  }

  @Test fun tetoSoAlcancaQuemEstaAcimaDele() {
    // Secundário de 34 (número) e de 24 (relação): faltam 10; teto 29 tira 60 × 5/34 ≈ 8,8 (não basta),
    // teto 28 tira 60 × 6/34 ≈ 10,6 → 28, e a relação (24) não muda.
    val o = orc(
      alturaUtil = 540,
      secundarios = listOf(Secundario(altura = 60, tamanho = 34f), Secundario(altura = 60, tamanho = 24f)),
    )
    assertEquals(28f, o.tetoSecundarios!!, 0.001f)
  }

  // Texto "falso": 10 px de largura por unidade de tamanho.
  private val dezPorUnidade: (Float) -> Float = { it * 10f }

  @Test fun rotuloQueCabeFicaNoTamanhoDefinido() {
    assertEquals(34f, tamanhoQueCabe(34f, 20f, 1f, largura = 400f, larguraDoTexto = dezPorUnidade))
  }

  @Test fun rotuloEncolheAteCaber() {
    assertEquals(30f, tamanhoQueCabe(34f, 20f, 1f, largura = 305f, larguraDoTexto = dezPorUnidade))
  }

  @Test fun rotuloNuncaFicaMenorQueOMinimo() {
    assertEquals(20f, tamanhoQueCabe(34f, 20f, 1f, largura = 50f, larguraDoTexto = dezPorUnidade))
  }

  @Test fun semLarguraConhecidaFicaNoMaximo() {
    assertEquals(34f, tamanhoQueCabe(34f, 20f, 1f, largura = 0f, larguraDoTexto = dezPorUnidade))
  }
}
