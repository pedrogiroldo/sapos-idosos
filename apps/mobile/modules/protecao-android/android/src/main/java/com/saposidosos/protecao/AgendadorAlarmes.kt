package com.saposidosos.protecao

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import java.time.LocalDateTime
import java.time.ZoneId

/** Agenda cada alarme ligado com `setAlarmClock`, o tipo que o Android trata como despertador. */
object AgendadorAlarmes {
  const val EXTRA_ID = "id"
  const val EXTRA_ADIADO = "adiado"
  private const val ARQUIVO = "launcher_alarmes_agendados"
  private const val CHAVE = "ids"

  fun podeAgendar(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
      context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

  /** Cancela tudo o que foi agendado antes e agenda de novo o próximo disparo de cada alarme ligado. */
  fun reagendarTodos(context: Context) {
    val am = context.getSystemService(AlarmManager::class.java)
    val prefs = context.getSharedPreferences(ARQUIVO, Context.MODE_PRIVATE)
    prefs.getStringSet(CHAVE, emptySet()).orEmpty().forEach { am.cancel(disparo(context, it, adiado = false)) }
    if (!podeAgendar(context)) {
      prefs.edit().putStringSet(CHAVE, emptySet()).apply()
      return
    }
    val agora = LocalDateTime.now()
    val agendados = mutableSetOf<String>()
    AlarmesLocais.abrir(context).lista().forEach { a ->
      val quando = proximoDisparo(a, agora) ?: return@forEach
      val ms = quando.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
      am.setAlarmClock(AlarmManager.AlarmClockInfo(ms, abrirAlarmes(context)), disparo(context, a.id, adiado = false))
      agendados += a.id
    }
    prefs.edit().putStringSet(CHAVE, agendados).apply()
  }

  /** "Tocar de novo em 10 minutos": um disparo único, separado do agendamento normal. */
  fun adiar(context: Context, id: String) {
    if (!podeAgendar(context)) return
    val ms = System.currentTimeMillis() + DecisaoAlarme.ADIAR_MINUTOS * 60_000L
    context.getSystemService(AlarmManager::class.java)
      .setAlarmClock(AlarmManager.AlarmClockInfo(ms, abrirAlarmes(context)), disparo(context, id, adiado = true))
  }

  fun cancelarAdiado(context: Context, id: String) {
    context.getSystemService(AlarmManager::class.java).cancel(disparo(context, id, adiado = true))
  }

  private fun disparo(context: Context, id: String, adiado: Boolean): PendingIntent {
    val intent = Intent(context, AlarmeReceiver::class.java).putExtra(EXTRA_ID, id).putExtra(EXTRA_ADIADO, adiado)
    val codigo = if (adiado) id.hashCode() xor 0x5A5A else id.hashCode()
    return PendingIntent.getBroadcast(
      context,
      codigo,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  // Tocar no ícone de alarme do Android abre a nossa lista.
  private fun abrirAlarmes(context: Context): PendingIntent =
    PendingIntent.getActivity(
      context,
      0,
      Intent(Intent.ACTION_VIEW, Uri.parse("saposidosos://alarmes"))
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}
