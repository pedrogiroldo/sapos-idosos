package com.saposidosos.protecao

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.Settings
import android.telecom.TelecomManager
import android.util.Log
import android.view.accessibility.AccessibilityEvent

/**
 * O "vigia": percebe a janela da frente e, com o bloqueio ligado, leva de volta à tela inicial
 * quando ela não está liberada. A barra de cima só é fechada, sem aviso.
 */
class VigiaService : AccessibilityService() {
  private val ciclo = ProtecaoCiclo { SystemClock.elapsedRealtime() }
  private var ultimoAviso: Long? = null
  private var liberados: Set<String> = emptySet()
  private var outrasTelasIniciais: Set<String> = emptySet()
  private var pacoteConfiguracoes = "com.android.settings"
  private var calculadoEm = 0L
  private var receptorTela: BroadcastReceiver? = null

  override fun onServiceConnected() {
    super.onServiceConnected()
    instancia = this
    EstadoLauncher.abrir(this).ativo = true
    recalcular()
    registrarReceptorTela()
  }

  /** Tela apagou: abre a nossa tela de bloqueio, para ela já estar lá ao acender. Acendeu: vê se a trava do Android apareceu. */
  private fun registrarReceptorTela() {
    if (receptorTela != null) return
    val receptor = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        val keyguard = getSystemService(KeyguardManager::class.java)
        when (intent.action) {
          Intent.ACTION_SCREEN_OFF -> {
            if (SystemClock.elapsedRealtime() - calculadoEm > RECALCULAR_MS) recalcular()
            val deve = deveMostrarTelaBloqueio(
              EntradaTelaBloqueio(
                ativo = EstadoLauncher.abrir(this@VigiaService).ativo,
                ehTelaInicial = ehTelaInicialPadrao(),
                emLigacao = emLigacao(),
                alarmeTocando = AlarmeSomService.idTocando() != null,
                comSenha = keyguard.isDeviceSecure,
              ),
            )
            if (deve) abrirTelaBloqueio()
          }
          Intent.ACTION_SCREEN_ON ->
            EstadoLauncher.abrir(this@VigiaService).viuTravaDoAndroid =
              keyguard.isKeyguardLocked && !keyguard.isDeviceSecure
        }
      }
    }
    val filtro = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_OFF)
      addAction(Intent.ACTION_SCREEN_ON)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      registerReceiver(receptor, filtro, Context.RECEIVER_NOT_EXPORTED)
    } else {
      registerReceiver(receptor, filtro)
    }
    receptorTela = receptor
  }

  private fun removerReceptorTela() {
    val receptor = receptorTela ?: return
    receptorTela = null
    try {
      unregisterReceiver(receptor)
    } catch (_: IllegalArgumentException) {
    }
  }

  private fun abrirTelaBloqueio() {
    try {
      startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse("saposidosos://bloqueio"))
          .setPackage(packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível abrir a tela de bloqueio", e)
    }
  }

  override fun onAccessibilityEvent(evento: AccessibilityEvent?) {
    if (evento?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pacote = evento.packageName?.toString() ?: return
    if (pacote == packageName) {
      ciclo.viuOApp()
      return
    }
    if (SystemClock.elapsedRealtime() - calculadoEm > RECALCULAR_MS) recalcular()
    val estado = EstadoLauncher.abrir(this)
    val acao = decidirVigia(
      EntradaVigia(
        pacote = pacote,
        ativo = estado.ativo,
        ehTelaInicial = ehTelaInicialPadrao(),
        telaBloqueada = getSystemService(KeyguardManager::class.java).isKeyguardLocked,
        liberados = liberados,
        sistemaUi = SISTEMA_UI,
        outrasTelasIniciais = outrasTelasIniciais,
        pacoteConfiguracoes = pacoteConfiguracoes,
        janelaWifiLiberada = estado.janelaWifiLiberada,
        emLigacao = emLigacao(),
      ),
    )
    when (acao) {
      AcaoVigia.LIBERAR -> Unit
      AcaoVigia.FECHAR_BARRA ->
        performGlobalAction(
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE
          } else {
            GLOBAL_ACTION_BACK
          },
        )
      AcaoVigia.INICIO_SEM_AVISO, AcaoVigia.INICIO_COM_AVISO -> {
        if (!ciclo.registrarInicio()) return
        performGlobalAction(GLOBAL_ACTION_HOME)
        val agora = SystemClock.elapsedRealtime()
        if (acao == AcaoVigia.INICIO_COM_AVISO && podeMostrarAviso(ultimoAviso, agora)) {
          ultimoAviso = agora
          mostrarAviso()
        }
      }
    }
  }

  override fun onInterrupt() = Unit

  override fun onUnbind(intent: Intent?): Boolean {
    removerReceptorTela()
    if (instancia === this) instancia = null
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    removerReceptorTela()
    if (instancia === this) instancia = null
    super.onDestroy()
  }

  private fun mostrarAviso() {
    try {
      startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse("saposidosos://parte-fechada"))
          .setPackage(packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível mostrar o aviso", e)
    }
  }

  private fun emLigacao(): Boolean = when (getSystemService(AudioManager::class.java).mode) {
    AudioManager.MODE_RINGTONE, AudioManager.MODE_IN_CALL, AudioManager.MODE_IN_COMMUNICATION -> true
    else -> false
  }

  private fun ehTelaInicialPadrao(): Boolean {
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    return packageManager.resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY)
      ?.activityInfo?.packageName == packageName
  }

  private fun pacoteDe(intent: Intent): String? =
    packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
      ?.takeIf { it != "android" }

  private fun recalcular() {
    calculadoEm = SystemClock.elapsedRealtime()
    val lista = mutableSetOf(packageName, "com.whatsapp", "android", *PACOTES_FIXOS)
    listOf(
      Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA),
      Intent(MediaStore.ACTION_VIDEO_CAPTURE),
      Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_GALLERY),
    ).forEach { pacoteDe(it)?.let(lista::add) }
    // Telas de chamada de todos os fabricantes (no Xiaomi e em AOSP são um pacote separado do discador).
    packageManager.queryIntentServices(Intent("android.telecom.InCallService"), 0)
      .forEach { lista += it.serviceInfo.packageName }
    try {
      getSystemService(TelecomManager::class.java).defaultDialerPackage?.let(lista::add)
    } catch (_: Exception) {
    }
    Settings.Secure.getString(contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD)
      ?.let { ComponentName.unflattenFromString(it)?.packageName ?: it.substringBefore('/') }
      ?.let(lista::add)
    liberados = lista
    outrasTelasIniciais = packageManager
      .queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0)
      .map { it.activityInfo.packageName }
      .filter { it != packageName && it != "android" }
      .toSet()
    pacoteConfiguracoes = pacoteDe(Intent(Settings.ACTION_SETTINGS)) ?: "com.android.settings"
  }

  companion object {
    private const val TAG = "Vigia"
    private const val SISTEMA_UI = "com.android.systemui"
    private const val RECALCULAR_MS = 60_000L
    private val PACOTES_FIXOS = arrayOf(
      "com.samsung.android.incallui",
      "com.google.android.permissioncontroller",
      "com.android.permissioncontroller",
    )

    @Volatile var instancia: VigiaService? = null
      private set

    /** O nosso serviço aparece na lista de acessibilidade ligada. */
    fun ligado(context: Context): Boolean {
      val nome = ComponentName(context, VigiaService::class.java).flattenToString()
      val lista = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
        ?: return false
      return lista.split(':').any { it.equals(nome, ignoreCase = true) }
    }
  }
}
