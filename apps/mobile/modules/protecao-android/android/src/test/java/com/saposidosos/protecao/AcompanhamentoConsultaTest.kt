package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AcompanhamentoConsultaTest {
  @Test fun conectadaViraAssistenteConectouUmaVezSo() {
    val a = AcompanhamentoConsulta()
    assertEquals(emptyList<Evento>(), a.ler(Consulta("pedida", null, null)))
    assertEquals(listOf(Evento.AssistenteConectou), a.ler(Consulta("conectada", null, null)))
    assertEquals(emptyList<Evento>(), a.ler(Consulta("conectada", null, null)))
    assertEquals(emptyList<Evento>(), a.ler(Consulta("conversando", null, null)))
  }

  @Test fun decisaoViraChegouDecisaoUmaVezETermina() {
    val a = AcompanhamentoConsulta()
    assertEquals(
      listOf(Evento.ChegouDecisao(TipoDecisao.LEGITIMO, "Ana, da clínica.")),
      a.ler(Consulta("decidida", "legitimo", "Ana, da clínica.")),
    )
    assertTrue(a.terminou)
    assertEquals(emptyList<Evento>(), a.ler(Consulta("decidida", "legitimo", "Ana, da clínica.")))
  }

  @Test fun mapeiaOsTresTiposEFraseAusente() {
    assertEquals(
      listOf(Evento.ChegouDecisao(TipoDecisao.GOLPE, "")),
      AcompanhamentoConsulta().ler(Consulta("decidida", "golpe", null)),
    )
    assertEquals(
      listOf(Evento.ChegouDecisao(TipoDecisao.SEM_CERTEZA, "x")),
      AcompanhamentoConsulta().ler(Consulta("decidida", "sem_certeza", "x")),
    )
    // Valor desconhecido: na dúvida, toca com cuidado.
    assertEquals(
      listOf(Evento.ChegouDecisao(TipoDecisao.SEM_CERTEZA, "x")),
      AcompanhamentoConsulta().ler(Consulta("decidida", "novo_tipo", "x")),
    )
  }

  @Test fun conectadaEDecisaoNaMesmaRespostaSaemNaOrdem() {
    assertEquals(
      listOf(Evento.AssistenteConectou, Evento.ChegouDecisao(TipoDecisao.GOLPE, "f")),
      AcompanhamentoConsulta().ler(Consulta("conectada", "golpe", "f")),
    )
  }

  @Test fun cincoFalhasSeguidasViramConsultaFalhou() {
    val a = AcompanhamentoConsulta()
    repeat(4) { assertEquals(emptyList<Evento>(), a.ler(null)) }
    assertFalse(a.terminou)
    assertEquals(listOf(Evento.ConsultaFalhou), a.ler(null))
    assertTrue(a.terminou)
    assertEquals(emptyList<Evento>(), a.ler(null))
  }

  @Test fun sucessoZeraAsFalhas() {
    val a = AcompanhamentoConsulta()
    repeat(4) { a.ler(null) }
    a.ler(Consulta("pedida", null, null))
    repeat(4) { assertEquals(emptyList<Evento>(), a.ler(null)) }
    assertFalse(a.terminou)
  }

  @Test fun encerradaSemDecisaoViraConsultaFalhou() {
    val a = AcompanhamentoConsulta()
    assertEquals(listOf(Evento.ConsultaFalhou), a.ler(Consulta("encerrada", null, null)))
    assertTrue(a.terminou)
  }
}
