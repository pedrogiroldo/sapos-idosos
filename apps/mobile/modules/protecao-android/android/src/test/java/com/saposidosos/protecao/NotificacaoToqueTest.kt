package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Com a tela da ligação aberta, a notificação de toque não pode virar pop-up por cima dela. */
class NotificacaoToqueTest {
  private val tocando = Tela.Tocando("Ana", "Filha", "+5511987654321")
  private val golpe = Tela.Golpe("+5511900000000", "falso_banco")
  private val chamando = Tela.Chamando(null, null, "+5511987654321")
  private val emLigacao = Tela.EmLigacao("Ana", "Filha", "+5511987654321", 1_000L, null)

  @Test fun tocandoComATelaVisivelESilenciosa() =
    assertEquals(TipoNotificacao.TOQUE_SILENCIOSO, qualNotificacao(tocando, telaVisivel = true))

  @Test fun tocandoSemATelaVisivelAlerta() =
    assertEquals(TipoNotificacao.TOQUE_ALERTA, qualNotificacao(tocando, telaVisivel = false))

  @Test fun golpeSegueOMesmoCriterio() {
    assertEquals(TipoNotificacao.TOQUE_SILENCIOSO, qualNotificacao(golpe, telaVisivel = true))
    assertEquals(TipoNotificacao.TOQUE_ALERTA, qualNotificacao(golpe, telaVisivel = false))
  }

  @Test fun chamandoEEmLigacaoSaoEmCursoComOuSemATela() {
    for (visivel in listOf(true, false)) {
      assertEquals(TipoNotificacao.EM_CURSO, qualNotificacao(chamando, visivel))
      assertEquals(TipoNotificacao.EM_CURSO, qualNotificacao(emLigacao, visivel))
    }
  }

  @Test fun fecharNaoTemNotificacao() {
    assertEquals(TipoNotificacao.NENHUMA, qualNotificacao(Tela.Fechar, telaVisivel = true))
    assertEquals(TipoNotificacao.NENHUMA, qualNotificacao(Tela.Fechar, telaVisivel = false))
    assertNull(conteudoNotificacao(Tela.Fechar, telaVisivel = true))
  }

  @Test fun toqueSilenciosoTemOMesmoConteudoSemTelaCheiaNoCanalSilencioso() {
    for (tela in listOf(tocando, golpe)) {
      val alerta = conteudoNotificacao(tela, telaVisivel = false)!!
      val silenciosa = conteudoNotificacao(tela, telaVisivel = true)!!
      assertEquals(alerta.titulo, silenciosa.titulo)
      assertEquals(alerta.texto, silenciosa.texto)
      assertEquals(alerta.acoes, silenciosa.acoes)
      assertFalse(silenciosa.telaCheia)
      assertTrue(silenciosa.alertaUmaVez)
      assertEquals(NotificacaoLigacao.CANAL_EM_CURSO, silenciosa.canal)
      assertEquals(NotificacaoLigacao.ID_TOQUE_SILENCIOSO, silenciosa.id)
      assertTrue(alerta.telaCheia)
      assertEquals(NotificacaoLigacao.CANAL, alerta.canal)
      assertEquals(NotificacaoLigacao.ID_TOQUE, alerta.id)
    }
  }

  @Test fun osTresIdsSaoDiferentes() =
    assertEquals(
      3,
      setOf(NotificacaoLigacao.ID_TOQUE, NotificacaoLigacao.ID_TOQUE_SILENCIOSO, NotificacaoLigacao.ID_EM_CURSO).size,
    )

  @Test fun cadaTipoTiraAsOutrasDeToque() {
    val toque = NotificacaoLigacao.ID_TOQUE
    val silenciosa = NotificacaoLigacao.ID_TOQUE_SILENCIOSO
    val emCurso = NotificacaoLigacao.ID_EM_CURSO
    assertEquals(setOf(silenciosa), idsACancelar(TipoNotificacao.TOQUE_ALERTA))
    assertEquals(setOf(toque), idsACancelar(TipoNotificacao.TOQUE_SILENCIOSO))
    // Uma segunda ligação tocando não tira a contínua; passar a "em curso" tira as duas de toque.
    assertEquals(setOf(toque, silenciosa), idsACancelar(TipoNotificacao.EM_CURSO))
    assertEquals(setOf(toque, silenciosa, emCurso), idsACancelar(TipoNotificacao.NENHUMA))
  }

  @Test fun aoSairDaTelaDeToqueComOAparelhoAcordadoVoltaAAlertarComTelaCheia() {
    assertEquals(TipoNotificacao.TOQUE_ALERTA, aoSairDaTela(tocando, aparelhoAcordado = true))
    assertEquals(TipoNotificacao.TOQUE_ALERTA, aoSairDaTela(golpe, aparelhoAcordado = true))
  }

  // Aparelho apagado (por tempo ou pelo botão): volta a de alta importância, mas sem tela cheia, que o reacenderia.
  @Test fun aoSairComOAparelhoApagadoAlertaSemTelaCheia() {
    assertEquals(TipoNotificacao.TOQUE_ALERTA_SEM_TELA_CHEIA, aoSairDaTela(tocando, aparelhoAcordado = false))
    assertEquals(TipoNotificacao.TOQUE_ALERTA_SEM_TELA_CHEIA, aoSairDaTela(golpe, aparelhoAcordado = false))
  }

  @Test fun foraDoToqueSairDaTelaNaoMudaANotificacao() {
    for (tela in listOf(chamando, emLigacao, Tela.Fechar)) {
      for (acordado in listOf(true, false)) assertNull(aoSairDaTela(tela, acordado))
    }
  }

  @Test fun alertaSemTelaCheiaEADeAltaImportanciaSemTelaCheia() {
    for (tela in listOf(tocando, golpe)) {
      val alerta = conteudoNotificacao(tela, TipoNotificacao.TOQUE_ALERTA)!!
      val semTelaCheia = conteudoNotificacao(tela, TipoNotificacao.TOQUE_ALERTA_SEM_TELA_CHEIA)!!
      assertEquals(alerta.titulo, semTelaCheia.titulo)
      assertEquals(alerta.texto, semTelaCheia.texto)
      assertEquals(alerta.acoes, semTelaCheia.acoes)
      assertFalse(semTelaCheia.telaCheia)
      assertFalse(semTelaCheia.alertaUmaVez)
      assertEquals(NotificacaoLigacao.CANAL, semTelaCheia.canal)
      assertEquals(NotificacaoLigacao.ID_TOQUE, semTelaCheia.id)
    }
    assertEquals(setOf(NotificacaoLigacao.ID_TOQUE_SILENCIOSO), idsACancelar(TipoNotificacao.TOQUE_ALERTA_SEM_TELA_CHEIA))
  }

  @Test fun contagemDeTelasVisiveis() {
    EstadoLigacao.reiniciar()
    assertFalse(EstadoLigacao.telaVisivel)
    EstadoLigacao.telasVisiveis = 2
    assertTrue(EstadoLigacao.telaVisivel)
    EstadoLigacao.telasVisiveis = 0
    assertFalse(EstadoLigacao.telaVisivel)
  }

  @Test fun reiniciarZeraAContagem() {
    EstadoLigacao.telasVisiveis = 1
    EstadoLigacao.reiniciar()
    assertEquals(0, EstadoLigacao.telasVisiveis)
    assertFalse(EstadoLigacao.telaVisivel)
  }
}
