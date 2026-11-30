package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Test

class TelaLigacaoTest {
  private val ana = Contato("1", "Ana", "+5511900000001", "Filha")

  @Test fun tocandoContato() =
    assertEquals(
      Tela.Tocando("Ana", "Filha", "+5511900000001"),
      telaPara(EstadoCall.TOCANDO, Decisao.Permitir, ana, "+5511900000001", null, null),
    )

  @Test fun tocandoDesconhecidoSemNumero() =
    assertEquals(
      Tela.Tocando(null, null, null),
      telaPara(EstadoCall.TOCANDO, null, null, null, null, null),
    )

  @Test fun avisarViraGolpe() =
    assertEquals(
      Tela.Golpe("+5511900000002", "falso_banco"),
      telaPara(
        EstadoCall.TOCANDO, Decisao.Avisar("+5511900000002", "falso_banco"),
        null, "+5511900000002", null, null,
      ),
    )

  @Test fun bloquearFecha() =
    assertEquals(
      Tela.Fechar,
      telaPara(
        EstadoCall.TOCANDO, Decisao.Bloquear("+5511900000002", "falso_banco"),
        null, "+5511900000002", null, null,
      ),
    )

  @Test fun discandoViraChamando() =
    assertEquals(
      Tela.Chamando("Ana", "Filha", "+5511900000001"),
      telaPara(EstadoCall.DISCANDO, null, ana, "+5511900000001", null, null),
    )

  @Test fun ativaViraEmLigacaoComInicio() =
    assertEquals(
      Tela.EmLigacao("Ana", "Filha", "+5511900000001", 1234L, "Bia"),
      telaPara(EstadoCall.ATIVA, null, ana, "+5511900000001", 1234L, "Bia"),
    )

  @Test fun desconectadaFecha() =
    assertEquals(Tela.Fechar, telaPara(EstadoCall.DESCONECTADA, null, ana, null, null, null))

  @Test fun vivaVozSegueRotaReal() {
    assertEquals("Viva-voz ligado", rotuloVivaVoz(8))
    assertEquals("Viva-voz", rotuloVivaVoz(1))
    assertEquals("Viva-voz", rotuloVivaVoz(2))
    assertEquals("Viva-voz", rotuloVivaVoz(4))
  }
}
