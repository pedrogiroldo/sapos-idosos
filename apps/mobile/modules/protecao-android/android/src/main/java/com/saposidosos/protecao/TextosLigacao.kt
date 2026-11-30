package com.saposidosos.protecao

import java.util.Locale

// Espelha DESCRICOES de src/textos.ts (já com a primeira letra minúscula).
private val GOLPES = mapOf(
  "falso_banco" to "finge ser do banco",
  "falso_parente" to "finge ser alguém da família",
  "falso_inss" to "finge ser do INSS",
  "pix_urgente" to "pede Pix com pressa",
  "codigo_verificacao" to "pede um código que chegou para você",
  "link_falso" to "manda um link falso",
)

private const val GOLPE_OUTRO = "Esse número já foi denunciado"

fun textoGolpe(tipo: String): String =
  GOLPES[tipo]?.let { "Esse número $it" } ?: GOLPE_OUTRO

/** `mm:ss`; a partir de 1 hora, `h:mm:ss`. Negativo (relógio que voltou) vira zero. */
fun formatarTempo(segundos: Long): String {
  val total = segundos.coerceAtLeast(0)
  val h = total / 3600
  val m = (total % 3600) / 60
  val s = total % 60
  // Locale.ROOT: sempre algarismos 0-9, mesmo com o aparelho em outro idioma.
  return if (h > 0) String.format(Locale.ROOT, "%d:%02d:%02d", h, m, s)
  else String.format(Locale.ROOT, "%02d:%02d", m, s)
}

/** Número escondido no meio da frase ("…uma ligação de um número escondido"). */
const val ESCONDIDO_NA_FRASE = "um número escondido"

/** Número escondido sozinho numa linha (embaixo de "Você perdeu 3 ligações"). */
const val ESCONDIDO_SOZINHO = "Número escondido"

fun textoPerdidas(nomeOuNumero: String, quantidade: Int): String =
  if (quantidade == 1) "Você perdeu uma ligação de $nomeOuNumero"
  else "Você perdeu $quantidade ligações"

fun textoEsperando(nome: String): String = "$nome está esperando"
