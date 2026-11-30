package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Test

class DadosMoveisTest {
  @Test fun semChipProntoDizSemChip() {
    assertEquals("semChip", estadoDadosMoveis(chipPronto = false, dadosLigados = { true }))
  }

  @Test fun comChipEDadosLigados() {
    assertEquals("ligada", estadoDadosMoveis(chipPronto = true, dadosLigados = { true }))
  }

  @Test fun comChipEDadosDesligados() {
    assertEquals("desligada", estadoDadosMoveis(chipPronto = true, dadosLigados = { false }))
  }

  @Test fun semChipNemPerguntaPelosDados() {
    estadoDadosMoveis(chipPronto = false, dadosLigados = { error("não devia ler") })
  }

  @Test fun leituraQueFalhaViraNull() {
    assertEquals(null, estadoDadosMoveis(chipPronto = true, dadosLigados = { throw SecurityException() }))
  }
}
