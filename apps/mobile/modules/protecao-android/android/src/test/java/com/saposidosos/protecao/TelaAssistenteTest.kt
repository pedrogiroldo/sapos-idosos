package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A assistente do Pedro (ServicoChamadas) desenhada na nossa tela de ligação. */
class TelaAssistenteTest {
  private val numero = "+5511900000009"
  private val frase = "Ana, da clínica, quer confirmar sua consulta."

  @Test fun resumoDaAssistenteViraTelaResumo() =
    assertEquals(Tela.Resumo(frase, false, numero), telaDoFluxo(recebendo = true, frase, cuidado = false, numero))

  @Test fun quedaComCuidadoSemFraseTambemViraResumo() =
    assertEquals(Tela.Resumo(null, true, numero), telaDoFluxo(recebendo = true, null, cuidado = true, numero))

  @Test fun tocandoSemResumoNemCuidadoFicaNaTelaComum() =
    assertNull(telaDoFluxo(recebendo = true, null, cuidado = false, numero))

  @Test fun depoisDeAtenderFicaNaTelaComum() =
    assertNull(telaDoFluxo(recebendo = false, frase, cuidado = false, numero))

  @Test fun notificacaoDoResumoMostraAFraseComAtenderERecusar() {
    val c = conteudoNotificacao(Tela.Resumo(frase, false, numero))!!
    assertEquals("A assistente atendeu", c.titulo)
    assertEquals(frase, c.texto)
    assertEquals(listOf("Atender", "Recusar"), c.acoes.map { it.rotulo })
    assertTrue(c.telaCheia)
  }

  @Test fun notificacaoDoCuidadoPedeParaNaoPassarSenha() {
    val c = conteudoNotificacao(Tela.Resumo(null, true, numero))!!
    assertEquals("Atenda com cuidado", c.titulo)
    assertEquals("Não passe senha nem código.", c.texto)
    assertEquals(listOf("Atender", "Recusar"), c.acoes.map { it.rotulo })
  }

  @Test fun resumoComTelaVisivelDesceParaOSilencioso() =
    assertEquals(TipoNotificacao.TOQUE_SILENCIOSO, qualNotificacao(Tela.Resumo(frase, false, numero), telaVisivel = true))

  @Test fun resumoQueSaiDaFrenteVoltaAAlertar() =
    assertEquals(TipoNotificacao.TOQUE_ALERTA, aoSairDaTela(Tela.Resumo(frase, false, numero), aparelhoAcordado = true))

  @Test fun textosDoResumo() {
    assertEquals("Atenda com cuidado", tituloResumo(Tela.Resumo(frase, true, numero)))
    assertEquals("A assistente atendeu", tituloResumo(Tela.Resumo(frase, false, numero)))
    assertEquals(frase, textoResumo(Tela.Resumo(frase, true, numero)))
    assertEquals("Não passe senha nem código.", textoResumo(Tela.Resumo(null, true, numero)))
  }
}
