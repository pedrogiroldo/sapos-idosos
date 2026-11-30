package com.saposidosos.protecao

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class FilaAssistenteTest {
  @Before fun limpar() = FilaAssistente.limpar()

  @Test fun consumeUmaUnicaVez() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertTrue(FilaAssistente.consumir("+5511988880001", 2_000))
    assertFalse(FilaAssistente.consumir("+5511988880001", 2_000))
  }

  @Test fun expiraDepoisDeDezSegundos() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertFalse(FilaAssistente.consumir("+5511988880001", 11_001))
  }

  @Test fun noLimiteDeDezSegundosAindaVale() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertTrue(FilaAssistente.consumir("+5511988880001", 11_000))
  }

  @Test fun numeroOcultoTambemEntraNaFila() {
    FilaAssistente.marcar(null, 1_000)
    assertTrue(FilaAssistente.consumir(null, 1_500))
  }

  @Test fun numeroDiferenteNaoConsome() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertFalse(FilaAssistente.consumir("+5511988880002", 1_500))
    assertTrue(FilaAssistente.consumir("+5511988880001", 1_500))
  }

  // C1: a ligação que silenciamos para a assistente precisa tocar se o fluxo não começar.
  @Test fun silenciadaPorNosSobreviveAoConsumo() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertTrue(FilaAssistente.consumir("+5511988880001", 1_500))
    assertTrue(FilaAssistente.silenciadaPorNos("+5511988880001", 60_000))
  }

  @Test fun silenciadaPorNosValeMesmoComAMarcaExpirada() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertFalse(FilaAssistente.consumir("+5511988880001", 20_000))
    assertTrue(FilaAssistente.silenciadaPorNos("+5511988880001", 20_000))
  }

  @Test fun esquecerSilenciadaQuandoALigacaoSai() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    FilaAssistente.esquecerSilenciada("+5511988880001")
    assertFalse(FilaAssistente.silenciadaPorNos("+5511988880001", 2_000))
  }

  @Test fun naoMarcadaNaoFoiSilenciadaPorNos() {
    assertFalse(FilaAssistente.silenciadaPorNos("+5511988880001", 2_000))
    FilaAssistente.marcar(null, 1_000)
    assertFalse(FilaAssistente.silenciadaPorNos("+5511988880001", 2_000))
    assertTrue(FilaAssistente.silenciadaPorNos(null, 2_000))
  }

  // Uma marca esquecida (a ligação nunca chegou ao serviço) não vale para sempre.
  @Test fun silenciadaExpiraDepoisDeCincoMinutos() {
    FilaAssistente.marcar("+5511988880001", 1_000)
    assertFalse(FilaAssistente.silenciadaPorNos("+5511988880001", 301_001))
  }
}
