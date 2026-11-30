package com.saposidosos.protecao

import java.time.LocalDateTime

private fun aceitaDia(a: AlarmeLocal, diaDaSemana: Int): Boolean = when (a.repetir) {
  "semana" -> diaDaSemana in 1..5
  "dias" -> diaDaSemana in a.dias
  else -> true // todoDia e umaVez
}

/** Próxima vez que o alarme toca, estritamente depois de `agora`. `null` se desligado. Mesma regra de `src/alarmes.ts`. */
fun proximoDisparo(a: AlarmeLocal, agora: LocalDateTime): LocalDateTime? {
  if (!a.ligado) return null
  val hoje = agora.toLocalDate()
  for (i in 0L..7L) {
    val d = hoje.plusDays(i).atTime(a.hora, a.minuto)
    // java.time: domingo = 7; nos dados, domingo = 0.
    if (d.isAfter(agora) && aceitaDia(a, d.dayOfWeek.value % 7)) return d
  }
  return null
}
