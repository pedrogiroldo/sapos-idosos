package com.saposidosos.protecao

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

/** No máximo uma notificação por conversa a cada 10 min. Grava só hash da conversa → hora. */
class PodeNotificar(private val prefs: SharedPreferences, private val agora: () -> Long) {
  fun tentar(conversa: String): Boolean {
    val chave = sha256(conversa)
    val ultima = prefs.getLong(chave, Long.MIN_VALUE)
    if (ultima != Long.MIN_VALUE && agora() - ultima < JANELA_MS) return false
    prefs.edit().putLong(chave, agora()).commit()
    return true
  }

  companion object {
    const val JANELA_MS = 10 * 60_000L
  }
}

/** Notificação "Pare. É golpe." que abre a tela de instruções (veredito) ao ser tocada. */
object AlertaMensagem {
  const val CANAL = "alerta_mensagem"
  private const val ID_NOTIFICACAO = 4002
  private const val PREFS = "protecao_alerta_mensagem"

  fun podeNotificar(context: Context) =
    PodeNotificar(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)) { System.currentTimeMillis() }

  /** `resultadoJson` tem só { veredito, tipo, frase, motivos, origem }: nunca o texto da mensagem. */
  @SuppressLint("MissingPermission") // sem permissão, notify() não mostra nada: não há o que fazer além disso
  fun mostrar(context: Context, resultadoJson: String, conversa: String) {
    if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
    if (!podeNotificar(context).tentar(conversa)) return
    criarCanal(context)
    val link = Uri.parse("saposidosos://veredito?r=${Uri.encode(resultadoJson)}")
    val intent = Intent(Intent.ACTION_VIEW, link).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val abrir = PendingIntent.getActivity(context, 1, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val motivo = JSONObject(resultadoJson).optJSONArray("motivos")?.optString(0).orEmpty()
    val notificacao = NotificationCompat.Builder(context, CANAL)
      .setSmallIcon(android.R.drawable.stat_sys_warning)
      .setContentTitle("Pare. É golpe.")
      .setContentText(motivo)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(abrir)
      .setAutoCancel(true)
      .build()
    NotificationManagerCompat.from(context).notify(ID_NOTIFICACAO, notificacao)
  }

  private fun criarCanal(context: Context) {
    val canal = NotificationChannel(CANAL, "Alerta de mensagem", NotificationManager.IMPORTANCE_HIGH)
    canal.description = "Avisa quando uma mensagem do WhatsApp é golpe."
    context.getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
  }
}
