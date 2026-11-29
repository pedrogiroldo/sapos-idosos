package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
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
