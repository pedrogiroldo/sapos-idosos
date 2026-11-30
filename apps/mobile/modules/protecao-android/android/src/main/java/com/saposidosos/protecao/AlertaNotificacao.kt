package com.saposidosos.protecao

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/**
 * O app só avisa com notificações ligadas, tela cheia permitida e os canais do alerta e das ligações
 * não desligados. A importância é `null` enquanto o canal ainda não foi criado (ele nasce alta).
 */
fun podeAvisarCom(
  notificacoesAtivas: Boolean,
  fsiPermitido: Boolean,
  importanciaCanal: Int?,
  importanciaCanalLigacao: Int? = null,
): Boolean =
  notificacoesAtivas && fsiPermitido &&
    importanciaCanal != NotificationManager.IMPORTANCE_NONE &&
    importanciaCanalLigacao != NotificationManager.IMPORTANCE_NONE

/** Notificação em tela cheia que abre o alerta do app durante uma ligação suspeita. */
object AlertaNotificacao {
  const val CANAL = "alerta_ligacao"
  private const val ID_NOTIFICACAO = 4001

  /**
   * Notificações ligadas, canais do alerta e das ligações ativos e, no Android 14+, permissão de abrir
   * em tela cheia. O canal das ligações conta porque a notificação dele é a reserva para atender.
   */
  fun podeAvisar(context: Context): Boolean {
    val gerenciador = context.getSystemService(NotificationManager::class.java)
    return podeAvisarCom(
      NotificationManagerCompat.from(context).areNotificationsEnabled(),
      podeUsarTelaCheia(context),
      gerenciador.getNotificationChannel(CANAL)?.importance,
      gerenciador.getNotificationChannel(NotificacaoLigacao.CANAL)?.importance,
    )
  }

  /** Abaixo do Android 14 a tela cheia não depende de permissão do usuário. */
  fun podeUsarTelaCheia(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE ||
      context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()

  fun cancelar(context: Context) {
    NotificationManagerCompat.from(context).cancel(ID_NOTIFICACAO)
  }

  fun linkAlerta(numero: String, tipo: String, eventoId: String): Uri =
    Uri.parse(
      "saposidosos://alerta-ligacao?numero=${Uri.encode(numero)}&tipo=${Uri.encode(tipo)}" +
        "&evento=${Uri.encode(eventoId)}",
    )

  fun intentAlerta(context: Context, numero: String, tipo: String, eventoId: String): Intent =
    Intent(Intent.ACTION_VIEW, linkAlerta(numero, tipo, eventoId))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  @SuppressLint("MissingPermission") // podeAvisar() confere antes de a triagem chamar mostrar()
  fun mostrar(context: Context, numero: String, tipo: String, eventoId: String) {
    criarCanal(context)
    val intent = intentAlerta(context, numero, tipo, eventoId)
    val abrirAlerta = PendingIntent.getActivity(
      context,
      0,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val notificacao = NotificationCompat.Builder(context, CANAL)
      .setSmallIcon(android.R.drawable.stat_sys_warning)
      .setContentTitle("Cuidado!")
      .setContentText("Pode ser golpe. Não atenda.")
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(abrirAlerta)
      .setFullScreenIntent(abrirAlerta, true)
      .setAutoCancel(true)
      .build()
    NotificationManagerCompat.from(context).notify(ID_NOTIFICACAO, notificacao)
  }

  private fun criarCanal(context: Context) {
    val canal = NotificationChannel(CANAL, "Alerta de ligação", NotificationManager.IMPORTANCE_HIGH)
    canal.description = "Avisa quando uma ligação pode ser golpe."
    context.getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
  }
}
