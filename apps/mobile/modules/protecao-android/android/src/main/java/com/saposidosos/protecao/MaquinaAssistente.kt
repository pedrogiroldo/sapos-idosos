package com.saposidosos.protecao

enum class Estado { OCIOSA, PEDINDO, AGUARDANDO_ASSISTENTE, CONVERSANDO, TOCANDO_RESUMO, COM_IDOSO }
enum class TipoDecisao { LEGITIMO, GOLPE, SEM_CERTEZA }
enum class Resultado { ATENDEU, RECUSOU, DESISTIU, FALHOU }

sealed class Evento {
  data class ChegouDesconhecida(val numero: String?) : Evento()
  data class ApiAceitou(val id: String) : Evento()
  object ApiFalhou : Evento() // erro, 409, 429, 5xx ou 3 s sem resposta
  object ChegouLigacaoAssistente : Evento()
  object AssistenteConectou : Evento() // GET deu estado "conectada"
  object Mesclou : Evento()
  object NaoMesclou : Evento()
  data class ChegouDecisao(val tipo: TipoDecisao, val frase: String) : Evento()
  object ConsultaFalhou : Evento() // 5 consultas seguidas com erro
  object IdosoAtendeu : Evento()
  object IdosoRecusou : Evento()
  object QuemLigouDesligou : Evento()
  object TempoEsgotou : Evento() // o serviço agenda conforme tempoLimiteMs()
  object ChegouOutraLigacao : Evento()
}

sealed class Comando {
  object AtenderPrimeira : Comando() // atende mudo
  data class PedirAssistente(val numero: String?) : Comando()
  object AtenderAssistente : Comando()
  object ApertarTecla : Comando()
  object Juntar : Comando()
  object AvisarMesclada : Comando()
  object Tocar : Comando()
  object PararToque : Comando()
  data class MostrarResumo(val frase: String, val cuidado: Boolean) : Comando()
  object MostrarCuidado : Comando() // tela de chamada comum com a faixa "Atenda com cuidado"
  object AbrirMicrofone : Comando()
  object DesligarAssistente : Comando()
  object RecusarAssistente : Comando()
  object RecusarOutra : Comando()
  data class DesligarTudo(val aposMs: Long) : Comando()
  data class AvisarResultado(val resultado: Resultado) : Comando()
  data class Registrar(val tipo: String, val numero: String?, val frase: String?) : Comando() // lista local
}

/**
 * Decide o que fazer a cada evento da chamada assistida. Kotlin puro: o serviço traduz
 * os [Comando]s em ações do Android e agenda [Evento.TempoEsgotou] conforme [tempoLimiteMs].
 *
 * Regra de ouro: antes de o idoso entrar na conversa, qualquer falha nossa vira
 * "toca + tela de cuidado". Nunca desligamos por falha própria.
 */
class MaquinaAssistente(private val contaDeTeste: Boolean) {
  var estado: Estado = Estado.OCIOSA
    private set

  private var id: String? = null
  private var numero: String? = null
  private var frase: String? = null
  private var assistenteJaChegou = false

  fun tempoLimiteMs(): Long? = when (estado) {
    Estado.PEDINDO -> 3_000L
    Estado.AGUARDANDO_ASSISTENTE -> if (contaDeTeste) 20_000L else 10_000L
    Estado.CONVERSANDO -> 120_000L
    Estado.TOCANDO_RESUMO -> 30_000L
    else -> null
  }

  fun receber(evento: Evento): List<Comando> {
    val emFluxo = estado == Estado.PEDINDO || estado == Estado.AGUARDANDO_ASSISTENTE ||
      estado == Estado.CONVERSANDO || estado == Estado.TOCANDO_RESUMO
    if (emFluxo) {
      when (evento) {
        Evento.QuemLigouDesligou -> {
          val comandos = mutableListOf<Comando>(Comando.PararToque, Comando.DesligarTudo(0))
          avisar(Resultado.DESISTIU)?.let { comandos += it }
          comandos += Comando.Registrar("desistiu", numero, null)
          if (assistenteJaChegou) comandos += Comando.RecusarAssistente
          voltarOciosa()
          return comandos
        }
        Evento.ChegouOutraLigacao -> return listOf(Comando.RecusarOutra)
        // Corrida: a ligação da assistente chegou antes de a API ser processada.
        Evento.ChegouLigacaoAssistente -> if (estado == Estado.PEDINDO) {
          assistenteJaChegou = true
          return emptyList()
        } else if (estado != Estado.AGUARDANDO_ASSISTENTE) {
          return listOf(Comando.RecusarAssistente)
        }
        else -> Unit
      }
    }
    return when (estado) {
      Estado.OCIOSA -> ociosa(evento)
      Estado.PEDINDO -> pedindo(evento)
      Estado.AGUARDANDO_ASSISTENTE -> aguardando(evento)
      Estado.CONVERSANDO -> conversando(evento)
      Estado.TOCANDO_RESUMO -> tocandoResumo(evento)
      Estado.COM_IDOSO -> comIdoso(evento)
    }
  }

  private fun ociosa(evento: Evento): List<Comando> = when (evento) {
    is Evento.ChegouDesconhecida -> {
      id = null
      frase = null
      numero = evento.numero
      estado = Estado.PEDINDO
      listOf(Comando.PedirAssistente(evento.numero))
    }
    Evento.ChegouLigacaoAssistente -> listOf(Comando.RecusarAssistente)
    else -> emptyList()
  }

  private fun pedindo(evento: Evento): List<Comando> = when (evento) {
    is Evento.ApiAceitou -> {
      id = evento.id
      estado = Estado.AGUARDANDO_ASSISTENTE
      if (assistenteJaChegou) {
        assistenteJaChegou = false
        listOf(Comando.AtenderPrimeira, Comando.AtenderAssistente, juntarOuApertar())
      } else {
        listOf(Comando.AtenderPrimeira)
      }
    }
    Evento.ApiFalhou, Evento.TempoEsgotou -> {
      val recusar = if (assistenteJaChegou) listOf(Comando.RecusarAssistente) else emptyList()
      voltarOciosa()
      recusar + listOf(Comando.Tocar, Comando.MostrarCuidado)
    }
    else -> emptyList()
  }

  private fun aguardando(evento: Evento): List<Comando> = when (evento) {
    Evento.ChegouLigacaoAssistente ->
      listOf(Comando.AtenderAssistente, juntarOuApertar())
    Evento.AssistenteConectou -> if (contaDeTeste) listOf(Comando.Juntar) else emptyList()
    Evento.Mesclou -> {
      estado = Estado.CONVERSANDO
      listOf(Comando.AvisarMesclada)
    }
    Evento.NaoMesclou, Evento.TempoEsgotou, Evento.ConsultaFalhou -> {
      val comandos = mutableListOf(
        Comando.DesligarAssistente,
        Comando.AbrirMicrofone,
        Comando.Tocar,
        Comando.MostrarCuidado,
      )
      avisar(Resultado.FALHOU)?.let { comandos += it }
      voltarOciosa()
      comandos
    }
    else -> emptyList()
  }

  private fun conversando(evento: Evento): List<Comando> = when (evento) {
    is Evento.ChegouDecisao -> {
      frase = evento.frase
      when (evento.tipo) {
        TipoDecisao.LEGITIMO -> {
          estado = Estado.TOCANDO_RESUMO
          listOf(Comando.Tocar, Comando.MostrarResumo(evento.frase, false))
        }
        TipoDecisao.SEM_CERTEZA -> {
          estado = Estado.TOCANDO_RESUMO
          listOf(Comando.Tocar, Comando.MostrarResumo(evento.frase, true))
        }
        TipoDecisao.GOLPE -> {
          val comandos = listOf(
            Comando.Registrar("golpe_barrado", numero, evento.frase),
            Comando.DesligarTudo(4_000),
          )
          voltarOciosa()
          comandos
        }
      }
    }
    Evento.TempoEsgotou, Evento.ConsultaFalhou -> {
      frase = FRASE_SEM_CERTEZA
      estado = Estado.TOCANDO_RESUMO
      listOf(Comando.Tocar, Comando.MostrarResumo(FRASE_SEM_CERTEZA, true))
    }
    else -> emptyList()
  }

  private fun tocandoResumo(evento: Evento): List<Comando> = when (evento) {
    Evento.IdosoAtendeu -> {
      val comandos = mutableListOf(Comando.PararToque, Comando.AbrirMicrofone, Comando.DesligarAssistente)
      avisar(Resultado.ATENDEU)?.let { comandos += it }
      comandos += Comando.Registrar("ligacao_aprovada", numero, frase)
      estado = Estado.COM_IDOSO
      comandos
    }
    Evento.IdosoRecusou, Evento.TempoEsgotou -> {
      val comandos = mutableListOf<Comando>(Comando.PararToque)
      avisar(Resultado.RECUSOU)?.let { comandos += it }
      comandos += Comando.DesligarTudo(4_000)
      voltarOciosa()
      comandos
    }
    else -> emptyList()
  }

  private fun comIdoso(evento: Evento): List<Comando> {
    if (evento == Evento.ChegouLigacaoAssistente) return listOf(Comando.RecusarAssistente)
    if (evento == Evento.QuemLigouDesligou) voltarOciosa()
    return emptyList()
  }

  private fun juntarOuApertar(): Comando = if (contaDeTeste) Comando.ApertarTecla else Comando.Juntar

  /** O resultado só existe para a API se ela já aceitou a chamada. */
  private fun avisar(resultado: Resultado): Comando? =
    if (id != null) Comando.AvisarResultado(resultado) else null

  private fun voltarOciosa() {
    estado = Estado.OCIOSA
    id = null
    numero = null
    frase = null
    assistenteJaChegou = false
  }

  private companion object {
    const val FRASE_SEM_CERTEZA = "Não deu para saber quem é."
  }
}
