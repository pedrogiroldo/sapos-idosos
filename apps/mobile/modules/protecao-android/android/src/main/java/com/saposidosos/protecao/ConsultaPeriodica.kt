package com.saposidosos.protecao

import android.os.Handler
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

/**
 * Traduz as respostas de `GET /chamadas/:id` em eventos da máquina (Kotlin puro).
 * `conectada` → [Evento.AssistenteConectou] (uma vez); `decisao` → [Evento.ChegouDecisao] (uma vez);
 * 5 falhas seguidas, ou `encerrada` sem decisão, → [Evento.ConsultaFalhou]. Depois disso, [terminou].
 */
class AcompanhamentoConsulta {
  var terminou = false
    private set
  private var conectou = false
  private var falhasSeguidas = 0

  fun ler(consulta: Consulta?): List<Evento> {
    if (terminou) return emptyList()
    if (consulta == null) {
      falhasSeguidas++
      if (falhasSeguidas < MAX_FALHAS) return emptyList()
      terminou = true
      return listOf(Evento.ConsultaFalhou)
    }
    falhasSeguidas = 0
    val eventos = mutableListOf<Evento>()
    if (!conectou && consulta.estado == "conectada") {
      conectou = true
      eventos += Evento.AssistenteConectou
    }
    if (consulta.decisao != null) {
      terminou = true
      eventos += Evento.ChegouDecisao(tipo(consulta.decisao), consulta.frase ?: "")
    } else if (consulta.estado == "encerrada") {
      // A ligação da assistente acabou sem decidir (falha na telefonia): não adianta esperar.
      terminou = true
      eventos += Evento.ConsultaFalhou
    }
    return eventos
  }

  private fun tipo(decisao: String): TipoDecisao = when (decisao) {
    "legitimo" -> TipoDecisao.LEGITIMO
    "golpe" -> TipoDecisao.GOLPE
    else -> TipoDecisao.SEM_CERTEZA
  }

  private companion object {
    const val MAX_FALHAS = 5
  }
}

/** Consulta a API a cada 1 s numa thread própria e entrega os eventos na main thread. */
class ConsultaPeriodica(
  private val cliente: () -> ClienteChamadas?,
  private val principal: Handler,
  private val aoEvento: (Evento) -> Unit,
) {
  private val agendador = Executors.newSingleThreadScheduledExecutor()
  private var tarefa: ScheduledFuture<*>? = null
  @Volatile private var geracao = 0

  @Synchronized
  fun iniciar(id: String) {
    parar()
    val minha = geracao
    val acompanhamento = AcompanhamentoConsulta()
    tarefa = agendador.scheduleWithFixedDelay({
      if (acompanhamento.terminou) return@scheduleWithFixedDelay
      val consulta = try {
        cliente()?.consultar(id)
      } catch (e: Exception) {
        null
      }
      val eventos = acompanhamento.ler(consulta)
      if (acompanhamento.terminou) cancelarTarefa() // sem mudar a geração: os últimos eventos ainda valem
      // Uma consulta que já estava no ar quando a ligação acabou não pode vazar para a próxima.
      for (evento in eventos) principal.post { if (minha == geracao) aoEvento(evento) }
    }, INTERVALO_MS, INTERVALO_MS, TimeUnit.MILLISECONDS)
  }

  /** Para de consultar e descarta eventos ainda a caminho da main thread. */
  @Synchronized
  fun parar() {
    geracao++
    cancelarTarefa()
  }

  @Synchronized
  private fun cancelarTarefa() {
    tarefa?.cancel(false)
    tarefa = null
  }

  fun encerrar() {
    parar()
    agendador.shutdown()
  }

  private companion object {
    const val INTERVALO_MS = 1_000L
  }
}
