package com.saposidosos.protecao

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/**
 * Toca o alarme: som de alarme em repetição, vibração e a tela "Hora do alarme" em tela cheia.
 * Espera a ligação acabar, se houver uma, e para sozinho depois de 10 minutos.
 */
class AlarmeSomService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var toque: Ringtone? = null
  private var idAtual: String? = null
  private val tentar = Runnable { tentarTocar() }
  private val tempoEsgotado = Runnable { encerrar() }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACAO_PARAR) {
      encerrar()
      return START_NOT_STICKY
    }
    val id = intent?.getStringExtra(AgendadorAlarmes.EXTRA_ID)
    if (id == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    if (idAtual != null) pararSom() // um alarme novo substitui o que estava tocando
    idAtual = id
    instancia = this
    criarCanal(this)
    iniciarPrimeiroPlano(notificacao(id, telaCheia = false))
    handler.removeCallbacks(tempoEsgotado)
    handler.postDelayed(tempoEsgotado, DecisaoAlarme.TOCAR_NO_MAXIMO_MINUTOS * 60_000L)
    tentarTocar()
    return START_NOT_STICKY
  }

  private fun tentarTocar() {
    val id = idAtual ?: return
    val modo = getSystemService(AudioManager::class.java).mode
    if (!DecisaoAlarme.podeTocarAgora(modo)) {
      handler.postDelayed(tentar, 5_000)
      return
    }
    tocar()
    NotificationManagerCompat.from(this).let {
      @SuppressLint("MissingPermission") // sem permissão de avisos o som toca do mesmo jeito
      if (it.areNotificationsEnabled()) it.notify(ID_NOTIFICACAO, notificacao(id, telaCheia = true))
    }
  }

  private fun tocar() {
    try {
      val uri = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM)
        ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
      toque = RingtoneManager.getRingtone(this, uri)?.apply {
        audioAttributes = AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ALARM)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
        isLooping = true
        play()
      }
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível tocar o som do alarme", e)
    }
    vibrador()?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 800, 600), 0))
  }

  private fun pararSom() {
    handler.removeCallbacks(tentar)
    toque?.stop()
    toque = null
    vibrador()?.cancel()
  }

  private fun encerrar() {
    pararSom()
    handler.removeCallbacks(tempoEsgotado)
    idAtual?.let { AlarmesLocais.abrir(this).desligarSeUmaVez(it) }
    AgendadorAlarmes.reagendarTodos(this)
    idAtual = null
    instancia = null
    NotificationManagerCompat.from(this).cancel(ID_NOTIFICACAO)
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    pararSom()
    handler.removeCallbacksAndMessages(null)
    if (instancia === this) instancia = null
    super.onDestroy()
  }

  @Suppress("DEPRECATION")
  private fun vibrador(): Vibrator? = getSystemService(Vibrator::class.java)

  private fun iniciarPrimeiroPlano(n: Notification) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(ID_NOTIFICACAO, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
    } else {
      startForeground(ID_NOTIFICACAO, n)
    }
  }

  private fun notificacao(id: String, telaCheia: Boolean): Notification {
    val abrir = PendingIntent.getActivity(
      this,
      1,
      Intent(Intent.ACTION_VIEW, Uri.parse("saposidosos://alarme-tocando?id=${Uri.encode(id)}"))
        .setPackage(packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val b = NotificationCompat.Builder(this, CANAL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle("Hora do alarme")
      .setContentText(if (telaCheia) "Toque para desligar" else "Vai tocar quando a ligação acabar")
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setSilent(true)
      .setContentIntent(abrir)
    if (telaCheia) b.setFullScreenIntent(abrir, true)
    return b.build()
  }

  companion object {
    const val CANAL = "alarme"
    private const val TAG = "AlarmeSom"
    private const val ID_NOTIFICACAO = 4002
    private const val ACAO_PARAR = "com.saposidosos.protecao.PARAR_ALARME"

    @Volatile var instancia: AlarmeSomService? = null
      private set

    /** Id do alarme tocando agora, ou `null`. */
    fun idTocando(): String? = instancia?.idAtual

    fun parar(context: Context) {
      if (instancia == null) return
      context.startService(Intent(context, AlarmeSomService::class.java).setAction(ACAO_PARAR))
    }

    fun criarCanal(context: Context) {
      val canal = NotificationChannel(CANAL, "Alarmes", NotificationManager.IMPORTANCE_HIGH)
      canal.description = "Toca na hora dos alarmes."
      canal.setSound(null, null)
      context.getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
    }
  }
}
