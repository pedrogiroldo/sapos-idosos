package com.saposidosos.protecao

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DecisaoTelaBloqueioTest {
  private fun entrada(
    ativo: Boolean = true,
    ehTelaInicial: Boolean = true,
    emLigacao: Boolean = false,
    alarmeTocando: Boolean = false,
    comSenha: Boolean = false,
  ) = EntradaTelaBloqueio(ativo, ehTelaInicial, emLigacao, alarmeTocando, comSenha)

  @Test fun mostraComTudoCerto() = assertTrue(deveMostrarTelaBloqueio(entrada()))

  @Test fun naoMostraInativo() = assertFalse(deveMostrarTelaBloqueio(entrada(ativo = false)))

  @Test fun naoMostraSemSerTelaInicial() = assertFalse(deveMostrarTelaBloqueio(entrada(ehTelaInicial = false)))

  // O sensor de proximidade apaga a tela durante a ligação.
  @Test fun naoMostraEmLigacao() = assertFalse(deveMostrarTelaBloqueio(entrada(emLigacao = true)))

  @Test fun naoMostraComAlarmeTocando() = assertFalse(deveMostrarTelaBloqueio(entrada(alarmeTocando = true)))

  // Com PIN, a trava do Android ficaria por cima da nossa.
  @Test fun naoMostraComSenha() = assertFalse(deveMostrarTelaBloqueio(entrada(comSenha = true)))

  @Test fun mensagemDoWhatsapp() = assertTrue(ehMensagemWhatsapp("com.whatsapp", resumoDeGrupo = false, fixa = false))

  @Test fun outroApp() = assertFalse(ehMensagemWhatsapp("com.android.chrome", resumoDeGrupo = false, fixa = false))

  @Test fun resumoDeGrupoNaoConta() = assertFalse(ehMensagemWhatsapp("com.whatsapp", resumoDeGrupo = true, fixa = false))

  @Test fun fixaNaoConta() = assertFalse(ehMensagemWhatsapp("com.whatsapp", resumoDeGrupo = false, fixa = true))
}
