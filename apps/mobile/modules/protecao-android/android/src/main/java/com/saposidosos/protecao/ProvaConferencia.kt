package com.saposidosos.protecao

/**
 * Decisões puras do teste de conferência da instalação (testáveis na JVM). A API faz duas
 * ligações do número da assistente para este celular; o app atende as duas em silêncio e tenta
 * juntá-las. O [TesteConferencia] só traduz `Call` para estes tipos.
 */

/** Como uma ligação nova aparece para o teste. */
enum class Chegada { DA_ASSISTENTE, OUTRA_RECEBIDA, FEITA, OUTRA_ATIVA }

/** O que fazer com ela. */
enum class NoTeste { ATENDER, ATENDER_E_JUNTAR, RECUSAR, ADOTAR, COMUM }

fun chegadaNoTeste(tocando: Boolean, discando: Boolean, daAssistente: Boolean): Chegada = when {
  discando -> Chegada.FEITA // a ligação que o idoso faz nunca é do teste
  tocando && daAssistente -> Chegada.DA_ASSISTENTE
  tocando -> Chegada.OUTRA_RECEBIDA
  else -> Chegada.OUTRA_ATIVA
}

/** Devolve o motivo para não começar o teste, ou null se pode. */
fun motivoParaNaoTestar(numeroAssistente: String?, testeRodando: Boolean, servicoOcupado: Boolean): String? = when {
  numeroAssistente.isNullOrBlank() -> "sem número da assistente"
  testeRodando -> "já há um teste em andamento"
  servicoOcupado -> "há ligação ou fluxo da assistente em andamento"
  else -> null
}

/**
 * O teste em si. Regra de ouro: qualquer ligação que não seja do teste para o teste (sem passar) e
 * segue como ligação comum, tocando. Cada método que termina devolve o resultado na primeira vez
 * e null depois: o resultado sai uma vez só.
 */
class ProvaConferencia {
  private var pernas = 0
  var resultado: Boolean? = null
    private set
  val terminou: Boolean get() = resultado != null

  fun chegou(chegada: Chegada): NoTeste {
    if (terminou) return NoTeste.COMUM
    return when (chegada) {
      Chegada.DA_ASSISTENTE -> when (pernas) {
        0 -> NoTeste.ATENDER.also { pernas = 1 }
        1 -> NoTeste.ATENDER_E_JUNTAR.also { pernas = 2 }
        else -> NoTeste.RECUSAR
      }
      // Depois das duas, uma ligação que já chega ativa é a conferência da operadora.
      Chegada.OUTRA_ATIVA -> if (pernas >= 2) NoTeste.ADOTAR else NoTeste.COMUM.also { terminar(false) }
      Chegada.OUTRA_RECEBIDA, Chegada.FEITA -> NoTeste.COMUM.also { terminar(false) }
    }
  }

  fun juncaoTerminou(juntou: Boolean): Boolean? = terminar(juntou)

  /** Uma ligação do teste caiu. Antes da segunda não há o que juntar; depois, quem decide é a junção. */
  fun pernaCaiu(): Boolean? = if (pernas < 2) terminar(false) else null

  fun prazo(): Boolean? = terminar(false)

  fun falhou(): Boolean? = terminar(false)

  private fun terminar(passou: Boolean): Boolean? {
    if (terminou) return null
    resultado = passou
    return passou
  }
}
