package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificacaoLigacaoTest {
  private val tocando = Tela.Tocando("Ana", "Filha", "+5511987654321")
  private val golpe = Tela.Golpe("+5511900000000", "falso_banco")
  private val chamando = Tela.Chamando(null, null, "+5511987654321")
  private val emLigacao = Tela.EmLigacao("Ana", "Filha", "+5511987654321", 1_000L, null)

  @Test fun notificacaoDeTocandoTemAtenderERecusar() =
    assertEquals(listOf("Atender", "Recusar"), acoesPara(tocando))

  @Test fun golpeTemNaoAtenderEAtenderMesmoAssim() =
    assertEquals(listOf("Não atender", "Atender mesmo assim"), acoesPara(golpe))

  @Test fun emLigacaoNaoTemAcoesDeAtender() {
    assertEquals(emptyList<String>(), acoesPara(emLigacao))
    assertEquals(emptyList<String>(), acoesPara(chamando))
  }

  @Test fun fecharNaoTemNotificacao() {
    assertNull(conteudoNotificacao(Tela.Fechar))
    assertEquals(emptyList<String>(), acoesPara(Tela.Fechar))
  }

  @Test fun acoesDoGolpeLevamAoReceiverCerto() =
    assertEquals(
      listOf(AcaoLigacao.RECUSAR, AcaoLigacao.ATENDER),
      conteudoNotificacao(golpe)!!.acoes.map { it.acao },
    )

  @Test fun tocandoEGolpeSaoTelaCheiaOsOutrosNao() {
    assertTrue(conteudoNotificacao(tocando)!!.telaCheia)
    assertTrue(conteudoNotificacao(golpe)!!.telaCheia)
    assertFalse(conteudoNotificacao(chamando)!!.telaCheia)
    assertFalse(conteudoNotificacao(emLigacao)!!.telaCheia)
  }

  @Test fun textosUsamACopiaDasTelas() {
    assertEquals("Estão ligando para você", conteudoNotificacao(tocando)!!.titulo)
    assertEquals("Ana", conteudoNotificacao(tocando)!!.texto)
    assertEquals("Cuidado!", conteudoNotificacao(golpe)!!.titulo)
    assertEquals("Esse número finge ser do banco", conteudoNotificacao(golpe)!!.texto)
    assertEquals("Chamando…", conteudoNotificacao(chamando)!!.titulo)
    assertEquals("+5511987654321", conteudoNotificacao(chamando)!!.texto)
    assertEquals("Em ligação com", conteudoNotificacao(emLigacao)!!.titulo)
  }

  @Test fun toqueUsaOCanalLigacaoSemAlertarSoUmaVez() {
    for (tela in listOf(tocando, golpe)) {
      val c = conteudoNotificacao(tela)!!
      assertEquals(NotificacaoLigacao.CANAL, c.canal)
      assertEquals("ligacao", c.canal)
      assertFalse(c.alertaUmaVez)
    }
  }

  @Test fun emCursoUsaOutroCanalEAlertaUmaVez() {
    for (tela in listOf(chamando, emLigacao)) {
      val c = conteudoNotificacao(tela)!!
      assertEquals("ligacao_em_curso", c.canal)
      assertTrue(c.alertaUmaVez)
    }
  }

  @Test fun toqueEEmCursoTemIdsDiferentes() =
    assertTrue(conteudoNotificacao(tocando)!!.id != conteudoNotificacao(emLigacao)!!.id)
}
