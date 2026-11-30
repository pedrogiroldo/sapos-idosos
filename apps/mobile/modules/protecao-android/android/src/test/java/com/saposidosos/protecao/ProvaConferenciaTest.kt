package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProvaConferenciaTest {
  private val assistente = Chegada.DA_ASSISTENTE

  // ---- Quem é quem no teste ----

  @Test fun tocandoComONumeroDaAssistenteEhDoTeste() {
    assertEquals(Chegada.DA_ASSISTENTE, chegadaNoTeste(tocando = true, discando = false, daAssistente = true))
  }

  @Test fun outroNumeroTocandoEhOutraRecebida() {
    assertEquals(Chegada.OUTRA_RECEBIDA, chegadaNoTeste(tocando = true, discando = false, daAssistente = false))
  }

  @Test fun ligacaoFeitaPeloIdosoNuncaEhDoTeste() {
    assertEquals(Chegada.FEITA, chegadaNoTeste(tocando = false, discando = true, daAssistente = true))
    assertEquals(Chegada.FEITA, chegadaNoTeste(tocando = false, discando = true, daAssistente = false))
  }

  @Test fun ligacaoQueJaChegaAtivaEhOutraAtiva() {
    assertEquals(Chegada.OUTRA_ATIVA, chegadaNoTeste(tocando = false, discando = false, daAssistente = false))
  }

  // ---- A prova ----

  @Test fun primeiraDaAssistenteAtendeSegundaAtendeEJunta() {
    val prova = ProvaConferencia()
    assertEquals(NoTeste.ATENDER, prova.chegou(assistente))
    assertEquals(NoTeste.ATENDER_E_JUNTAR, prova.chegou(assistente))
    assertFalse(prova.terminou)
  }

  @Test fun terceiraDaAssistenteEhRecusada() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    prova.chegou(assistente)
    assertEquals(NoTeste.RECUSAR, prova.chegou(assistente))
    assertFalse(prova.terminou)
  }

  @Test fun juntouPassa() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    prova.chegou(assistente)
    assertEquals(true, prova.juncaoTerminou(true))
    assertEquals(true, prova.resultado)
  }

  @Test fun naoJuntouNaoPassa() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    prova.chegou(assistente)
    assertEquals(false, prova.juncaoTerminou(false))
    assertEquals(false, prova.resultado)
  }

  @Test fun prazoSemNadaNaoPassa() {
    val prova = ProvaConferencia()
    assertEquals(false, prova.prazo())
    assertEquals(false, prova.resultado)
  }

  @Test fun falhaNaoPassa() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    assertEquals(false, prova.falhou())
  }

  @Test fun oResultadoSaiUmaVezSo() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    prova.chegou(assistente)
    assertEquals(true, prova.juncaoTerminou(true))
    assertNull(prova.prazo())
    assertNull(prova.falhou())
    assertNull(prova.juncaoTerminou(false))
    assertEquals(true, prova.resultado)
  }

  // Regra de ouro: a ligação de verdade toca; o teste para (e devolve o áudio).
  @Test fun outraRecebidaParaOTesteEToca() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    assertEquals(NoTeste.COMUM, prova.chegou(Chegada.OUTRA_RECEBIDA))
    assertEquals(false, prova.resultado)
  }

  @Test fun ligacaoFeitaPeloIdosoParaOTeste() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    prova.chegou(assistente)
    assertEquals(NoTeste.COMUM, prova.chegou(Chegada.FEITA))
    assertEquals(false, prova.resultado)
  }

  @Test fun ligacaoAtivaDepoisDasDuasEhAConferencia() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    prova.chegou(assistente)
    assertEquals(NoTeste.ADOTAR, prova.chegou(Chegada.OUTRA_ATIVA))
    assertFalse(prova.terminou)
  }

  @Test fun ligacaoAtivaAntesDasDuasNaoEhDoTeste() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    assertEquals(NoTeste.COMUM, prova.chegou(Chegada.OUTRA_ATIVA))
    assertEquals(false, prova.resultado)
  }

  @Test fun depoisDeTerminarTudoEhComum() {
    val prova = ProvaConferencia()
    prova.prazo()
    assertEquals(NoTeste.COMUM, prova.chegou(assistente))
    assertEquals(NoTeste.COMUM, prova.chegou(Chegada.OUTRA_ATIVA))
  }

  @Test fun primeiraCaiAntesDaSegundaNaoPassa() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    assertEquals(false, prova.pernaCaiu())
  }

  // IMS: as pernas originais desconectam ao juntar; quem decide é a junção.
  @Test fun pernaQueCaiDuranteAJuncaoNaoDecide() {
    val prova = ProvaConferencia()
    prova.chegou(assistente)
    prova.chegou(assistente)
    assertNull(prova.pernaCaiu())
    assertFalse(prova.terminou)
  }

  // ---- Pode começar? ----

  @Test fun semNumeroDaAssistenteNaoTesta() {
    assertTrue(motivoParaNaoTestar(null, testeRodando = false, servicoOcupado = false) != null)
    assertTrue(motivoParaNaoTestar("  ", testeRodando = false, servicoOcupado = false) != null)
  }

  @Test fun umTesteDeCadaVez() {
    assertTrue(motivoParaNaoTestar("+5511900000099", testeRodando = true, servicoOcupado = false) != null)
  }

  @Test fun comLigacaoOuFluxoEmAndamentoNaoTesta() {
    assertTrue(motivoParaNaoTestar("+5511900000099", testeRodando = false, servicoOcupado = true) != null)
  }

  @Test fun tudoLivreTesta() {
    assertNull(motivoParaNaoTestar("+5511900000099", testeRodando = false, servicoOcupado = false))
  }
}
