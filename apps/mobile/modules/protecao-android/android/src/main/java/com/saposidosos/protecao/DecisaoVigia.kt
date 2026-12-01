package com.saposidosos.protecao

/** O que o vigia faz com a janela que acabou de vir para a frente. */
enum class AcaoVigia { LIBERAR, FECHAR_BARRA, INICIO_SEM_AVISO, INICIO_COM_AVISO }

data class EntradaVigia(
  val pacote: String,
  /** O bloqueio está ligado no estado do app. */
  val ativo: Boolean,
  /** O nosso app é a tela inicial padrão. */
  val ehTelaInicial: Boolean,
  /** A tela de bloqueio do Android está na frente (fora do escopo: nunca interferir). */
  val telaBloqueada: Boolean,
  val liberados: Set<String>,
  val sistemaUi: String,
  /** Outras telas iniciais (no Samsung, os recentes são do One UI Home). */
  val outrasTelasIniciais: Set<String>,
  val pacoteConfiguracoes: String,
  /** O app está esperando a resposta de "Salvar esta rede?". */
  val janelaWifiLiberada: Boolean,
  /** Tocando ou em ligação (modo de áudio): nada é fechado, em nenhum aparelho. */
  val emLigacao: Boolean = false,
)

fun decidirVigia(e: EntradaVigia): AcaoVigia = when {
  !e.ativo || !e.ehTelaInicial || e.telaBloqueada || e.emLigacao -> AcaoVigia.LIBERAR
  e.pacote in e.liberados -> AcaoVigia.LIBERAR
  e.pacote == e.pacoteConfiguracoes && e.janelaWifiLiberada -> AcaoVigia.LIBERAR
  e.pacote == e.sistemaUi -> AcaoVigia.FECHAR_BARRA
  e.pacote in e.outrasTelasIniciais -> AcaoVigia.INICIO_SEM_AVISO
  else -> AcaoVigia.INICIO_COM_AVISO
}

const val INTERVALO_AVISO_MS = 10_000L

/** O aviso "Essa parte do celular está fechada" aparece no máximo uma vez a cada 10 s. */
fun podeMostrarAviso(ultimoAvisoMs: Long?, agoraMs: Long): Boolean =
  ultimoAvisoMs == null || agoraMs - ultimoAvisoMs >= INTERVALO_AVISO_MS
