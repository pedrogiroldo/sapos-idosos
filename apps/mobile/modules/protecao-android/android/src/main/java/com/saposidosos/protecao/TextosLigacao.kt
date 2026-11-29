package com.saposidosos.protecao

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

/** `mm:ss`; a partir de 1 hora, `h:mm:ss`. */
fun formatarTempo(segundos: Long): String {
  val h = segundos / 3600
  val m = (segundos % 3600) / 60
  val s = segundos % 60
  return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
}

fun textoPerdidas(nomeOuNumero: String, quantidade: Int): String =
  if (quantidade == 1) "Você perdeu uma ligação de $nomeOuNumero"
  else "Você perdeu $quantidade ligações"

fun textoEsperando(nome: String): String = "$nome está esperando"
