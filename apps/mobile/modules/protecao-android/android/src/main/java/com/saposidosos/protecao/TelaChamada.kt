package com.saposidosos.protecao

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/**
 * Abre as telas React Native da ligação (`saposidosos://chamada`, `saposidosos://chamada-resumo`)
 * com o mesmo mecanismo do alerta: notificação de tela cheia da categoria "ligação" e, com o app
 * na frente, a tela direto. O canal não tem som: quem toca é a [Campainha].
 */
object TelaChamada {
  private const val CANAL = "ligacao"
  private const val ID_NOTIFICACAO = 4002
  private const val TAG = "ServicoChamadas"

  fun linkChamada(): Uri = Uri.parse("saposidosos://chamada")

  fun linkResumo(frase: String, cuidado: Boolean, numero: String?): Uri = Uri.parse(
    "saposidosos://chamada-resumo?frase=${Uri.encode(frase)}&cuidado=$cuidado&numero=${Uri.encode(numero ?: "")}",
  )

  /** `telaCheia` = pode abrir por cima da tela bloqueada (ligação tocando); senão só a notificação. */
  @SuppressLint("MissingPermission") // sem POST_NOTIFICATIONS o notify é ignorado pelo Android
  fun mostrar(context: Context, link: Uri, titulo: String, texto: String, telaCheia: Boolean) {
    try {
      criarCanal(context)
      val intent = Intent(Intent.ACTION_VIEW, link)
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val abrir = PendingIntent.getActivity(
        context,
        1,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val construtor = NotificationCompat.Builder(context, CANAL)
        .setSmallIcon(android.R.drawable.sym_call_incoming)
        .setContentTitle(titulo)
        .setContentText(texto)
        .setCategory(NotificationCompat.CATEGORY_CALL)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setSilent(true)
        .setContentIntent(abrir)
      if (telaCheia) construtor.setFullScreenIntent(abrir, true)
      NotificationManagerCompat.from(context).notify(ID_NOTIFICACAO, construtor.build())
      if (telaCheia && AppVisivel.visivel) context.startActivity(intent)
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível mostrar a tela da ligação", e)
    }
  }

  /** Abre a tela direto (o usuário já está mexendo no telefone: ligação feita por ele, onBringToForeground). */
  fun abrirDireto(context: Context, link: Uri) {
    try {
      context.startActivity(
        Intent(Intent.ACTION_VIEW, link).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível abrir a tela da ligação", e)
    }
  }

  fun cancelar(context: Context) {
    NotificationManagerCompat.from(context).cancel(ID_NOTIFICACAO)
  }

  private fun criarCanal(context: Context) {
    val canal = NotificationChannel(CANAL, "Ligações", NotificationManager.IMPORTANCE_HIGH)
    canal.description = "Ligação recebendo ou em andamento."
    canal.setSound(null, null)
    canal.enableVibration(false)
    context.getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
  }
}
