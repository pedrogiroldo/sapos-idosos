package com.saposidosos.protecao

/** O que o vigia sabe quando a tela do celular apaga. */
data class EntradaTelaBloqueio(
  /** O bloqueio está ligado no estado do app. */
  val ativo: Boolean,
  /** O nosso app é a tela inicial padrão. */
  val ehTelaInicial: Boolean,
  /** Tocando ou em ligação: a tela pode ter apagado pelo sensor de proximidade. */
  val emLigacao: Boolean,
  val alarmeTocando: Boolean,
  /** O Android tem PIN, senha ou padrão: a trava dele ficaria por cima da nossa tela. */
  val comSenha: Boolean,
)

/** Abre a nossa tela de bloqueio quando a tela apaga, para ela já estar lá ao acender. */
fun deveMostrarTelaBloqueio(e: EntradaTelaBloqueio): Boolean =
  e.ativo && e.ehTelaInicial && !e.emLigacao && !e.alarmeTocando && !e.comSenha

/** Conta como "Há mensagens no WhatsApp": notificação do WhatsApp que não é resumo de grupo nem fixa. */
fun ehMensagemWhatsapp(pacote: String, resumoDeGrupo: Boolean, fixa: Boolean): Boolean =
  pacote == "com.whatsapp" && !resumoDeGrupo && !fixa
