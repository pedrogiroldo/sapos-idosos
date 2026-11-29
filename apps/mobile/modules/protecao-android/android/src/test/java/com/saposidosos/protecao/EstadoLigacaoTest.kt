package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

class EstadoLigacaoTest {
  private class ControleFalso(var falhar: Boolean = false) : ControleLigacao {
    val feitas = mutableListOf<String>()
    private fun fazer(acao: String) {
      feitas += acao
      if (falhar) throw IllegalStateException("falhou")
    }
    override fun atender() = fazer("atender")
    override fun recusar() = fazer("recusar")
    override fun desligar() = fazer("desligar")
    override fun alternarVivaVoz() = fazer("vivaVoz")
  }

  private val tocando = Tela.Tocando("Ana", null, "+5511987654321")
  private val emLigacao = Tela.EmLigacao("Ana", null, "+5511987654321", 0L, null)
  private lateinit var controle: ControleFalso

  @Before fun limpar() {
    EstadoLigacao.reiniciar()
    controle = ControleFalso()
    EstadoLigacao.controle = controle
  }

  @Test fun comecaFechada() {
    EstadoLigacao.reiniciar()
    assertEquals(Tela.Fechar, EstadoLigacao.tela)
  }

  @Test fun ouvinteEAvisadoQuandoATelaMuda() {
    var avisos = 0
    EstadoLigacao.observar { avisos++ }
    EstadoLigacao.tela = tocando
    EstadoLigacao.tela = tocando
    assertEquals(1, avisos)
  }

  @Test fun ouvinteEAvisadoQuandoARotaMuda() {
    var avisos = 0
    EstadoLigacao.observar { avisos++ }
    EstadoLigacao.rotaAudio = 8
    EstadoLigacao.rotaAudio = 8
    assertEquals(1, avisos)
  }

  @Test fun cancelarAObservacaoParaOsAvisos() {
    var avisos = 0
    val cancelar = EstadoLigacao.observar { avisos++ }
    cancelar()
    EstadoLigacao.tela = tocando
    assertEquals(0, avisos)
  }

  @Test fun ouvinteQueFalhaNaoImpedeOsOutros() {
    var avisos = 0
    EstadoLigacao.observar { throw IllegalStateException("tela quebrou") }
    EstadoLigacao.observar { avisos++ }
    EstadoLigacao.tela = tocando
    assertEquals(1, avisos)
  }

  @Test fun atenderDuasVezesNoMesmoEstadoAgeUmaVez() {
    EstadoLigacao.tela = tocando
    EstadoLigacao.atender()
    EstadoLigacao.atender()
    assertEquals(listOf("atender"), controle.feitas)
  }

  @Test fun depoisQueATelaMudaPodeAgirDeNovo() {
    EstadoLigacao.tela = tocando
    EstadoLigacao.recusar()
    EstadoLigacao.tela = emLigacao
    EstadoLigacao.desligar()
    EstadoLigacao.desligar()
    assertEquals(listOf("recusar", "desligar"), controle.feitas)
  }

  @Test fun vivaVozLiberaDeNovoQuandoARotaMuda() {
    EstadoLigacao.tela = emLigacao
    EstadoLigacao.alternarVivaVoz()
    EstadoLigacao.alternarVivaVoz()
    EstadoLigacao.rotaAudio = 8
    EstadoLigacao.alternarVivaVoz()
    assertEquals(listOf("vivaVoz", "vivaVoz"), controle.feitas)
  }

  @Test fun acaoSemServicoNaoLanca() {
    EstadoLigacao.controle = null
    EstadoLigacao.tela = tocando
    EstadoLigacao.atender()
    EstadoLigacao.controle = controle
    EstadoLigacao.atender()
    assertEquals(listOf("atender"), controle.feitas)
  }

  @Test fun falhaNaAcaoNaoEscapaEPermiteTentarDeNovo() {
    controle.falhar = true
    EstadoLigacao.tela = tocando
    EstadoLigacao.atender()
    EstadoLigacao.atender()
    assertEquals(listOf("atender", "atender"), controle.feitas)
  }
}
