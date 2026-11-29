package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Test

class TextosLigacaoTest {
  @Test fun formatarTempo() {
    assertEquals("00:59", formatarTempo(59))
    assertEquals("01:00", formatarTempo(60))
    assertEquals("1:00:00", formatarTempo(3600))
  }

  @Test fun formatarTempoNegativoViraZero() {
    assertEquals("00:00", formatarTempo(-5))
  }

  @Test fun formatarTempoUsaAlgarismosLatinosEmQualquerIdioma() {
    val antes = java.util.Locale.getDefault()
    try {
      java.util.Locale.setDefault(java.util.Locale.forLanguageTag("ar-EG"))
      assertEquals("02:15", formatarTempo(135))
    } finally {
      java.util.Locale.setDefault(antes)
    }
  }

  @Test fun textoGolpeParaCadaTipo() {
    assertEquals("Esse número finge ser do banco", textoGolpe("falso_banco"))
    assertEquals("Esse número finge ser alguém da família", textoGolpe("falso_parente"))
    assertEquals("Esse número finge ser do INSS", textoGolpe("falso_inss"))
    assertEquals("Esse número pede Pix com pressa", textoGolpe("pix_urgente"))
    assertEquals(
      "Esse número pede um código que chegou para você",
      textoGolpe("codigo_verificacao"),
    )
    assertEquals("Esse número manda um link falso", textoGolpe("link_falso"))
    assertEquals("Esse número já foi denunciado", textoGolpe("outro"))
  }

  @Test fun textoGolpeDesconhecidoUsaOutro() =
    assertEquals("Esse número já foi denunciado", textoGolpe("inventado"))

  @Test fun textoPerdidas() {
    assertEquals("Você perdeu uma ligação de Ana", textoPerdidas("Ana", 1))
    assertEquals("Você perdeu 3 ligações", textoPerdidas("Ana", 3))
    assertEquals("Você perdeu uma ligação de um número escondido", textoPerdidas(ESCONDIDO_NA_FRASE, 1))
    assertEquals("Número escondido", ESCONDIDO_SOZINHO)
  }

  @Test fun textoEsperando() =
    assertEquals("Ana está esperando", textoEsperando("Ana"))
}
