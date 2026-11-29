package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNull
import org.junit.Test

class RegrasDiscadorTest {
  private fun classificar(
    estado: Estado = Estado.CONVERSANDO,
    papel: Papel = Papel.PRIMEIRA,
    causa: Causa = Causa.REMOTA,
    motivo: String? = null,
    emJuncao: Boolean = false,
    haPernaViva: Boolean = false,
  ) = classificarDesconexao(estado, papel, causa, motivo, emJuncao, haPernaViva)

  @Test fun quemLigouDesligouSemOutraPernaViva() {
    assertEquals(Desconexao.QuemLigouSaiu, classificar())
    assertEquals(Desconexao.QuemLigouSaiu, classificar(estado = Estado.AGUARDANDO_ASSISTENTE, causa = Causa.LOCAL))
  }

  @Test fun assistenteOuOutraLigacaoNaoContam() {
    assertEquals(Desconexao.Ignorar, classificar(papel = Papel.ASSISTENTE))
    assertEquals(Desconexao.Ignorar, classificar(papel = Papel.OUTRA))
  }

  @Test fun foraDoFluxoNaoFazNada() {
    assertEquals(Desconexao.Ignorar, classificar(estado = Estado.OCIOSA))
  }

  // C2: a conferência se desfaz porque a perna da Twilio caiu; quem ligou continua.
  @Test fun conferenciaCaiComQuemLigouVivoEmConversaViraFalhaDaConsulta() {
    assertEquals(
      Desconexao.MudarLinha(avisarFalha = true),
      classificar(papel = Papel.CONFERENCIA, haPernaViva = true),
    )
  }

  @Test fun conferenciaCaiComQuemLigouVivoNoResumoSoMudaALinha() {
    assertEquals(
      Desconexao.MudarLinha(avisarFalha = false),
      classificar(estado = Estado.TOCANDO_RESUMO, papel = Papel.CONFERENCIA, haPernaViva = true),
    )
  }

  @Test fun comIdosoConferenciaSeDesfazAoSairAAssistente() {
    assertEquals(
      Desconexao.MudarLinha(avisarFalha = false),
      classificar(estado = Estado.COM_IDOSO, papel = Papel.CONFERENCIA, causa = Causa.OUTRA, haPernaViva = true),
    )
  }

  // I2 caso 2: o idoso desliga a ligação já separada; a máquina precisa sair de COM_IDOSO.
  @Test fun comIdosoDesligarDeQualquerLadoEncerra() {
    assertEquals(Desconexao.QuemLigouSaiu, classificar(estado = Estado.COM_IDOSO, causa = Causa.LOCAL, emJuncao = true))
    assertEquals(
      Desconexao.QuemLigouSaiu,
      classificar(estado = Estado.COM_IDOSO, causa = Causa.OUTRA, motivo = "IMS_MERGED_SUCCESSFULLY"),
    )
  }

  // IMS: a perna original some com IMS_MERGED_SUCCESSFULLY; espera a conferência aparecer.
  @Test fun fusaoImsEsperaAntesDeDecidir() {
    assertEquals(
      Desconexao.Esperar,
      classificar(estado = Estado.AGUARDANDO_ASSISTENTE, causa = Causa.OUTRA, motivo = "IMS_MERGED_SUCCESSFULLY"),
    )
    assertEquals(
      Desconexao.Esperar,
      classificar(estado = Estado.AGUARDANDO_ASSISTENTE, causa = Causa.OUTRA, emJuncao = true),
    )
  }

  @Test fun fusaoComConferenciaJaVivaMudaALinha() {
    assertEquals(
      Desconexao.MudarLinha(avisarFalha = false),
      classificar(estado = Estado.AGUARDANDO_ASSISTENTE, causa = Causa.OUTRA, motivo = "IMS_MERGED_SUCCESSFULLY", haPernaViva = true),
    )
  }

  // I2: só causa com cara de junção é segurada; REMOTA na janela é quem ligou saindo.
  @Test fun remotaNaJanelaDeJuncaoEhQuemLigouSaindo() {
    assertEquals(
      Desconexao.QuemLigouSaiu,
      classificar(estado = Estado.AGUARDANDO_ASSISTENTE, causa = Causa.REMOTA, emJuncao = true),
    )
  }

  @Test fun foraDaJanelaSoMotivoMergedSegura() {
    assertEquals(Desconexao.QuemLigouSaiu, classificar(causa = Causa.OUTRA, emJuncao = false))
  }

  @Test fun filhaComONumeroDeQuemLigouCaiuEhQuemLigouSaindo() {
    assertEquals(Desconexao.QuemLigouSaiu, classificar(papel = Papel.FILHA_QUEM_LIGOU, haPernaViva = true))
    assertEquals(
      Desconexao.Ignorar,
      classificar(papel = Papel.FILHA_QUEM_LIGOU, causa = Causa.OUTRA, motivo = "IMS_MERGED_SUCCESSFULLY"),
    )
  }

  @Test fun falhaNoComandoPorEstado() {
    assertEquals(ReacaoFalha.Enviar(Evento.ApiFalhou), reagirAFalha(Estado.PEDINDO))
    assertEquals(ReacaoFalha.Enviar(Evento.NaoMesclou), reagirAFalha(Estado.AGUARDANDO_ASSISTENTE))
    assertEquals(ReacaoFalha.Enviar(Evento.ConsultaFalhou), reagirAFalha(Estado.CONVERSANDO))
    assertEquals(ReacaoFalha.TocarComCuidado, reagirAFalha(Estado.TOCANDO_RESUMO))
    assertEquals(ReacaoFalha.Seguir, reagirAFalha(Estado.OCIOSA))
    assertEquals(ReacaoFalha.Seguir, reagirAFalha(Estado.COM_IDOSO))
  }

  @Test fun linhaDeQuemLigouPulaAssistenteMortasFilhasEIgnorada() {
    val pernas = listOf(
      Perna("primeira", viva = false, excluida = false, temPai = false),
      Perna("assistente", viva = true, excluida = true, temPai = false),
      Perna("filha", viva = true, excluida = false, temPai = true),
      Perna("conferencia", viva = true, excluida = false, temPai = false),
    )
    assertEquals("conferencia", linhaDeQuemLigou(pernas))
    assertNull(linhaDeQuemLigou(pernas, ignorar = "conferencia"))
  }

  @Test fun linhaDeQuemLigouRespeitaAOrdem() {
    val pernas = listOf(
      Perna("primeira", viva = true, excluida = false, temPai = false),
      Perna("conferencia", viva = true, excluida = false, temPai = false),
    )
    assertEquals("primeira", linhaDeQuemLigou(pernas))
    assertEquals("conferencia", linhaDeQuemLigou(pernas, ignorar = "primeira"))
  }

  // C1: silenciada por nós para a assistente, mas o fluxo não começou: toca com tela cheia.
  @Test fun silenciadaPorNosTocaMesmoComPedidoDeSilencio() {
    assertEquals(ToqueComum(tocar = true, telaCheia = true), toqueComum(silencioPedido = true, silenciadaPorNos = true, outrasVivas = false, falhou = false))
  }

  // Silenciada pelo alerta (golpe conhecido) ou pelo sistema: respeita.
  @Test fun silencioAlheioERespeitado() {
    assertEquals(ToqueComum(tocar = false, telaCheia = false), toqueComum(silencioPedido = true, silenciadaPorNos = false, outrasVivas = false, falhou = false))
  }

  @Test fun comumSemSilencioToca() {
    assertEquals(ToqueComum(tocar = true, telaCheia = true), toqueComum(silencioPedido = false, silenciadaPorNos = false, outrasVivas = false, falhou = false))
  }

  // Em ligação: sem campainha (seria por cima da conversa), mas a tela/notificação aparece.
  @Test fun comOutraLigacaoNaoTocaMasMostra() {
    assertEquals(ToqueComum(tocar = false, telaCheia = true), toqueComum(silencioPedido = false, silenciadaPorNos = false, outrasVivas = true, falhou = false))
  }

  // Falha ao classificar: na dúvida toca, mesmo com pedido de silêncio.
  @Test fun falhaAoClassificarTocaSempre() {
    assertEquals(ToqueComum(tocar = true, telaCheia = true), toqueComum(silencioPedido = true, silenciadaPorNos = false, outrasVivas = false, falhou = true))
  }

  // N1: o "Atender" de uma campainha fingida vale para a linha do fluxo, inclusive a conferência tardia.
  @Test fun atenderFingidoValeParaALinhaDoFluxo() {
    assertTrue(ehLinhaDoFluxo(ehDoFluxo = true, ehLinha = false))
    assertTrue(ehLinhaDoFluxo(ehDoFluxo = false, ehLinha = true))
    assertFalse(ehLinhaDoFluxo(ehDoFluxo = false, ehLinha = false))
  }

  // Rodada 3: em OCIOSA, a linha some durante a campainha fingida.
  @Test fun linhaSomeNaCampainhaSemCaraDeJuncaoParaELembra() {
    assertEquals(AoSumirALinha.PARAR_E_LEMBRAR, aoSumirALinhaNaCampainha(motivo = null))
    assertEquals(AoSumirALinha.PARAR_E_LEMBRAR, aoSumirALinhaNaCampainha(motivo = "REMOTE"))
  }

  // A operadora terminou a junção tarde: a conferência vem logo depois; continua tocando.
  @Test fun linhaSomeNaCampainhaPorJuncaoContinuaTocando() {
    assertEquals(AoSumirALinha.CONTINUAR, aoSumirALinhaNaCampainha(motivo = "IMS_MERGED_SUCCESSFULLY"))
  }

  // Recusar outra ligação durante a campainha fingida não cala a campainha do fluxo.
  @Test fun recusarSoParaACampainhaDaLigacaoQueToca() {
    assertTrue(pararCampainhaAoRecusar(recusadaTocando = true, fingindoTocar = false))
    assertFalse(pararCampainhaAoRecusar(recusadaTocando = true, fingindoTocar = true))
    assertFalse(pararCampainhaAoRecusar(recusadaTocando = false, fingindoTocar = false))
  }
}
