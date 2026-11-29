package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Test

class SegundaLigacaoTest {
  @Test fun atenderComPrimeiraChamandoEncerra() =
    assertEquals(AcaoPrimeira.ENCERRA, SegundaLigacao.aoAtender(EstadoCall.DISCANDO))

  @Test fun atenderComPrimeiraAtivaPoeEmEspera() =
    assertEquals(AcaoPrimeira.ESPERA, SegundaLigacao.aoAtender(EstadoCall.ATIVA))

  @Test fun fimDaSegundaTiraPrimeiraDaEspera() =
    assertEquals(true, SegundaLigacao.aoTerminarSegunda(EstadoCall.ESPERA))

  @Test fun fimDaSegundaSemEsperaNaoFazNada() =
    assertEquals(false, SegundaLigacao.aoTerminarSegunda(EstadoCall.ATIVA))
}
