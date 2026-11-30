package com.saposidosos.protecao

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

/**
 * Hora do alarme: confere se ainda deve tocar, já agenda o próximo disparo (setAlarmClock dispara uma
 * vez só; se o serviço morrer tocando, o "Todo dia" continua no dia seguinte) e começa o serviço.
 */
class AlarmeReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra(AgendadorAlarmes.EXTRA_ID) ?: return
    val adiado = intent.getBooleanExtra(AgendadorAlarmes.EXTRA_ADIADO, false)
    val locais = AlarmesLocais.abrir(context)
    val alarme = locais.acharPorId(id)
    if (!DecisaoAlarme.deveTocarDisparo(alarme != null, alarme?.ligado == true, adiado)) return
    if (!adiado) locais.desligarSeUmaVez(id)
    AgendadorAlarmes.reagendarTodos(context)
    ContextCompat.startForegroundService(
      context,
      Intent(context, AlarmeSomService::class.java).putExtra(AgendadorAlarmes.EXTRA_ID, id),
    )
  }
}

/** Depois de reiniciar ou de mudar a hora/fuso, agenda tudo de novo. */
class ReagendarReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    AgendadorAlarmes.reagendarTodos(context)
  }
}
