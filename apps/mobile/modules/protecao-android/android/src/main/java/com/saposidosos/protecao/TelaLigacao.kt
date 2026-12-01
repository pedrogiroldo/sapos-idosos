package com.saposidosos.protecao

/** Estado da ligação, mapeado pelo serviço a partir de `Call.STATE_*`. */
enum class EstadoCall { TOCANDO, DISCANDO, ATIVA, ESPERA, DESCONECTADA }

/** O que a tela de ligação deve mostrar. */
sealed interface Tela {
  data class Tocando(val nome: String?, val relacao: String?, val numero: String?) : Tela
  data class Golpe(val numero: String?, val tipo: String) : Tela
  /** A assistente atendeu antes: `frase` é o resumo dela; `cuidado` quando ela não teve certeza (ou falhou). */
  data class Resumo(val frase: String?, val cuidado: Boolean, val numero: String?) : Tela
  data class Chamando(val nome: String?, val relacao: String?, val numero: String?) : Tela
  data class EmLigacao(
    val nome: String?,
    val relacao: String?,
    val numero: String?,
    val inicioMs: Long,
    val esperando: String?,
  ) : Tela
  object Fechar : Tela
}

// Mesmo valor de CallAudioState.ROUTE_SPEAKER (mantido local para não importar android.*).
private const val ROTA_VIVA_VOZ = 8

/** `decisao` só vale para TOCANDO; nos outros estados é ignorada. */
fun telaPara(
  estado: EstadoCall,
  decisao: Decisao?,
  contato: Contato?,
  numero: String?,
  inicioMs: Long?,
  esperando: String?,
): Tela = when (estado) {
  EstadoCall.TOCANDO -> when (decisao) {
    is Decisao.Bloquear -> Tela.Fechar
    is Decisao.Avisar -> Tela.Golpe(numero, decisao.tipo)
    else -> Tela.Tocando(contato?.nome, contato?.relacao, numero)
  }
  EstadoCall.DISCANDO -> Tela.Chamando(contato?.nome, contato?.relacao, numero)
  EstadoCall.ATIVA, EstadoCall.ESPERA ->
    Tela.EmLigacao(contato?.nome, contato?.relacao, numero, inicioMs ?: 0L, esperando)
  EstadoCall.DESCONECTADA -> Tela.Fechar
}

fun rotuloVivaVoz(rotaAtual: Int): String =
  if (rotaAtual == ROTA_VIVA_VOZ) "Viva-voz ligado" else "Viva-voz"

/**
 * Ligação do fluxo da assistente (ServicoChamadas): tocando para o idoso com o resumo ou com o aviso de cuidado.
 * `null` = a tela comum da ligação vale (sem resumo, ou já atendida).
 */
fun telaDoFluxo(recebendo: Boolean, frase: String?, cuidado: Boolean, numero: String?): Tela? =
  if (recebendo && (frase != null || cuidado)) Tela.Resumo(frase, cuidado, numero) else null

const val TEXTO_CUIDADO = "Não passe senha nem código."

fun tituloResumo(tela: Tela.Resumo): String = if (tela.cuidado) "Atenda com cuidado" else "A assistente atendeu"

fun textoResumo(tela: Tela.Resumo): String = tela.frase ?: if (tela.cuidado) TEXTO_CUIDADO else ""
