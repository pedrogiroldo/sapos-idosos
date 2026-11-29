package com.saposidosos.protecao

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.util.Log

/**
 * Toque de ligação do próprio app (com IN_CALL_SERVICE_RINGING o Android não toca por nós).
 * Usa o toque padrão do sistema e respeita o modo silencioso/vibrar. Só na main thread.
 */
class Campainha(private val context: Context) {
  private var toque: Ringtone? = null
  private var vibrando = false

  val tocando: Boolean
    get() = toque != null || vibrando

  fun tocar() {
    if (tocando) return
    val audio = context.getSystemService(AudioManager::class.java)
    val modo = audio?.ringerMode ?: AudioManager.RINGER_MODE_NORMAL
    if (modo == AudioManager.RINGER_MODE_SILENT) return
    if (modo == AudioManager.RINGER_MODE_NORMAL) tocarSom()
    vibrar()
  }

  fun parar() {
    try {
      toque?.stop()
    } catch (e: Exception) {
      Log.w(TAG, "Falha ao parar o toque", e)
    }
    toque = null
    if (vibrando) {
      try {
        vibrador()?.cancel()
      } catch (e: Exception) {
        Log.w(TAG, "Falha ao parar a vibração", e)
      }
      vibrando = false
    }
  }

  private fun tocarSom() {
    try {
      val uri = RingtoneManager.getActualDefaultRingtoneUri(context, RingtoneManager.TYPE_RINGTONE)
        ?: Settings.System.DEFAULT_RINGTONE_URI
      val novo = RingtoneManager.getRingtone(context, uri) ?: return
      novo.audioAttributes = ATRIBUTOS
      novo.isLooping = true
      novo.play()
      toque = novo
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível tocar o toque padrão", e)
    }
  }

  private fun vibrar() {
    try {
      val vibrador = vibrador() ?: return
      if (!vibrador.hasVibrator()) return
      // vibrate(efeito, AudioAttributes) é obsoleto no API 33, mas é o que faz a vibração seguir o modo de toque no 29+.
      @Suppress("DEPRECATION")
      vibrador.vibrate(VibrationEffect.createWaveform(PADRAO_VIBRACAO, 0), ATRIBUTOS)
      vibrando = true
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível vibrar", e)
    }
  }

  private fun vibrador(): Vibrator? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      context.getSystemService(VibratorManager::class.java)?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      context.getSystemService(Vibrator::class.java)
    }

  private companion object {
    const val TAG = "ServicoChamadas"
    val PADRAO_VIBRACAO = longArrayOf(0, 1_000, 1_000)
    val ATRIBUTOS: AudioAttributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
  }
}
