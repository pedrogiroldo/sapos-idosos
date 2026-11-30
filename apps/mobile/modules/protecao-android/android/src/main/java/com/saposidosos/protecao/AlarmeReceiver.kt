package com.saposidosos.protecao

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

/** Hora do alarme: começa o serviço que toca. */
class AlarmeReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra(AgendadorAlarmes.EXTRA_ID) ?: return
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
