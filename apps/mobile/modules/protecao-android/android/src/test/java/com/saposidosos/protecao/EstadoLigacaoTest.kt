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
  private var relogio = 10_000L

  @Before fun limpar() {
    EstadoLigacao.reiniciar()
    controle = ControleFalso()
    EstadoLigacao.controle = controle
    EstadoLigacao.agora = { relogio }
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

  @Test fun toqueDuploEm300msAgeUmaVez() {
    EstadoLigacao.tela = tocando
    EstadoLigacao.atender()
    relogio += 300
    EstadoLigacao.atender()
    assertEquals(listOf("atender"), controle.feitas)
  }

  @Test fun mesmaAcao1600msDepoisAgeDeNovoMesmoSemMudarATela() {
    EstadoLigacao.tela = emLigacao
    EstadoLigacao.alternarVivaVoz()
    relogio += 1600
    EstadoLigacao.alternarVivaVoz()
    assertEquals(listOf("vivaVoz", "vivaVoz"), controle.feitas)
  }

  @Test fun acoesDiferentesNaoSeBloqueiam() {
    EstadoLigacao.tela = emLigacao
    EstadoLigacao.alternarVivaVoz()
    EstadoLigacao.desligar()
    assertEquals(listOf("vivaVoz", "desligar"), controle.feitas)
  }

  @Test fun fecharVoltaARotaParaOFone() {
    EstadoLigacao.tela = emLigacao
    EstadoLigacao.rotaAudio = 8
    EstadoLigacao.tela = Tela.Fechar
    assertEquals(1, EstadoLigacao.rotaAudio)
  }

  @Test fun comecaNoFone() {
    EstadoLigacao.reiniciar()
    assertEquals(1, EstadoLigacao.rotaAudio)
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

  @Test fun erroQueNaoEExceptionTambemNaoEscapa() {
    EstadoLigacao.controle = object : ControleLigacao {
      override fun atender() = throw NotImplementedError("quebrou")
      override fun recusar() = Unit
      override fun desligar() = Unit
      override fun alternarVivaVoz() = Unit
    }
    EstadoLigacao.tela = tocando
    EstadoLigacao.atender()
  }

  @Test fun primeiroToqueNumaNovaLigacaoTocandoNaoEEngolido() {
    EstadoLigacao.tela = tocando
    EstadoLigacao.recusar()
    relogio += 1000
    EstadoLigacao.tela = Tela.Tocando("Bia", null, "+5511912345678")
    EstadoLigacao.recusar()
    assertEquals(listOf("recusar", "recusar"), controle.feitas)
  }

  @Test fun trocaDeTipoDeTelaLiberaAAcao() {
    EstadoLigacao.tela = Tela.Chamando("Ana", null, "+5511987654321")
    EstadoLigacao.alternarVivaVoz()
    relogio += 500
    EstadoLigacao.tela = emLigacao
    EstadoLigacao.alternarVivaVoz()
    assertEquals(listOf("vivaVoz", "vivaVoz"), controle.feitas)
  }

  @Test fun mudancaNaMesmaLigacaoMantemAJanela() {
    EstadoLigacao.tela = emLigacao
    EstadoLigacao.desligar()
    relogio += 300
    EstadoLigacao.tela = emLigacao.copy(esperando = "Bia")
    EstadoLigacao.rotaAudio = 8
    EstadoLigacao.desligar()
    assertEquals(listOf("desligar"), controle.feitas)
  }
}
