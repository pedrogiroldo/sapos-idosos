package com.saposidosos.protecao

enum class AcaoPrimeira { ESPERA, ENCERRA }

/** Regras de quando chega uma segunda ligação e a pessoa atende. */
object SegundaLigacao {
  /**
   * Primeira ligação ainda chamando é encerrada; em andamento vai para a espera. A espera é feita pelo
   * próprio Telecom ao atender a segunda: o serviço só precisa encerrar explicitamente no ENCERRA.
   */
  fun aoAtender(primeiraEstado: EstadoCall): AcaoPrimeira =
    if (primeiraEstado == EstadoCall.ATIVA) AcaoPrimeira.ESPERA else AcaoPrimeira.ENCERRA

  /** Quando a segunda termina: true se a primeira estava em espera e deve ser retomada. */
  fun aoTerminarSegunda(primeiraEstado: EstadoCall): Boolean =
    primeiraEstado == EstadoCall.ESPERA
}
