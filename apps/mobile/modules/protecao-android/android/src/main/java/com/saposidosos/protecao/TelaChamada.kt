package com.saposidosos.protecao

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import java.lang.ref.WeakReference

/**
 * Abre as telas React Native da ligação (`saposidosos://chamada`, `saposidosos://chamada-resumo`)
 * com o mesmo mecanismo do alerta: notificação de tela cheia da categoria "ligação" e, com o app
 * na frente, a tela direto. Recebendo, a notificação tem "Atender"/"Recusar" (CallStyle), que
 * funcionam com o aparelho bloqueado. O canal não tem som: quem toca é a [Campainha].
 */
object TelaChamada {
  private const val CANAL = "ligacao"
  private const val ID_NOTIFICACAO = 4002
  private const val TAG = "ServicoChamadas"

  // O que está na notificação agora: nada, "recebendo" (com Atender/Recusar) ou "em andamento".
  @Volatile private var postada = false
  @Volatile private var recebendoPostada = false

  fun linkChamada(): Uri = Uri.parse("saposidosos://chamada")

  fun linkResumo(frase: String, cuidado: Boolean, numero: String?): Uri = Uri.parse(
    "saposidosos://chamada-resumo?frase=${Uri.encode(frase)}&cuidado=$cuidado&numero=${Uri.encode(numero ?: "")}",
  )

  /**
   * `recebendo` = ligação tocando: tela cheia (por cima do bloqueio) e botões Atender/Recusar;
   * senão, só a notificação "em andamento". `textoPublico` substitui o texto na tela bloqueada.
   */
  @SuppressLint("MissingPermission") // sem POST_NOTIFICATIONS o notify é ignorado pelo Android
  fun mostrar(
    context: Context,
    link: Uri,
    titulo: String,
    texto: String,
    recebendo: Boolean,
    textoPublico: String? = null,
  ) {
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
      val notificacoes = NotificationManagerCompat.from(context)
      val base = construtor(context, abrir, titulo, texto, recebendo, textoPublico)
      try {
        if (recebendo) {
          val pessoa = Person.Builder().setName(titulo).setImportant(true).build()
          base.setStyle(NotificationCompat.CallStyle.forIncomingCall(pessoa, acao(context, AcaoChamada.RECUSAR), acao(context, AcaoChamada.ATENDER)))
        }
        notificacoes.notify(ID_NOTIFICACAO, base.build())
      } catch (e: Exception) {
        // CallStyle pode ser recusado (sem permissão de tela cheia no Android 14+): fica a notificação simples.
        Log.w(TAG, "Notificação de ligação sem botões", e)
        notificacoes.notify(ID_NOTIFICACAO, construtor(context, abrir, titulo, texto, recebendo, textoPublico).build())
      }
      postada = true
      recebendoPostada = recebendo
      if (recebendo && AppVisivel.visivel) context.startActivity(intent)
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
    postada = false
    recebendoPostada = false
    NotificationManagerCompat.from(context).cancel(ID_NOTIFICACAO)
  }

  /** Nenhuma ligação visível (acabou, ou o fluxo a escondeu para encerrar): tira a notificação. */
  fun esconderSeVisivel(context: Context) {
    if (postada) cancelar(context)
  }

  /**
   * A ligação foi atendida (pela tela ou pelo botão da notificação): troca "Atender/Recusar" por
   * uma notificação "em andamento" com "Desligar". Barata e idempotente: o serviço chama a cada mudança.
   */
  @SuppressLint("MissingPermission")
  fun emAndamento(context: Context) {
    if (!recebendoPostada) return
    recebendoPostada = false
    try {
      criarCanal(context)
      val intent = Intent(Intent.ACTION_VIEW, linkChamada()).setPackage(context.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val abrir = PendingIntent.getActivity(context, 1, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      // Sem CallStyle: o Android só aceita CallStyle de serviço em primeiro plano ou com tela cheia.
      val notificacao = construtor(context, abrir, "Ligação em andamento", "Toque para voltar à ligação.", false, null)
        .addAction(android.R.drawable.sym_call_missed, "Desligar", acao(context, AcaoChamada.RECUSAR))
        .build()
      NotificationManagerCompat.from(context).notify(ID_NOTIFICACAO, notificacao)
      postada = true
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível trocar a notificação da ligação", e)
    }
  }

  private fun construtor(
    context: Context,
    abrir: PendingIntent,
    titulo: String,
    texto: String,
    recebendo: Boolean,
    textoPublico: String?,
  ): NotificationCompat.Builder {
    val construtor = NotificationCompat.Builder(context, CANAL)
      .setSmallIcon(android.R.drawable.sym_call_incoming)
      .setContentTitle(titulo)
      .setContentText(texto)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setOngoing(true)
      .setSilent(true)
      .setContentIntent(abrir)
    if (textoPublico != null) {
      // A frase da assistente não aparece na tela bloqueada.
      construtor.setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
        .setPublicVersion(
          NotificationCompat.Builder(context, CANAL)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(textoPublico)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .build(),
        )
    } else {
      construtor.setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
    }
    if (recebendo) construtor.setFullScreenIntent(abrir, true)
    return construtor
  }

  private fun acao(context: Context, acao: String): PendingIntent = PendingIntent.getBroadcast(
    context,
    acao.hashCode(),
    Intent(context, AcaoChamada::class.java).setAction(acao),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  private fun criarCanal(context: Context) {
    val canal = NotificationChannel(CANAL, "Ligações", NotificationManager.IMPORTANCE_HIGH)
    canal.description = "Ligação recebendo ou em andamento."
    canal.setSound(null, null)
    canal.enableVibration(false)
    context.getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
  }
}

/** Botões "Atender"/"Recusar" da notificação da ligação (declarado no AndroidManifest do módulo). */
class AcaoChamada : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      ATENDER -> ServicoChamadas.executar {
        atender()
        // O serviço de chamadas ligado pelo Telecom pode abrir a tela; se o Android barrar, fica a notificação.
        TelaChamada.abrirDireto(this, TelaChamada.linkChamada())
      }
      RECUSAR -> ServicoChamadas.executar { recusar() }
    }
  }

  companion object {
    const val ATENDER = "com.saposidosos.protecao.ATENDER"
    const val RECUSAR = "com.saposidosos.protecao.RECUSAR"
  }
}

/**
 * Mostra as telas do app por cima do bloqueio (e acende a tela) só enquanto há ligação visível;
 * desfaz quando ela acaba. Registrado pelo serviço, que já roda antes de a atividade abrir.
 */
class TelaBloqueada(private val app: Application) : Application.ActivityLifecycleCallbacks {
  private var atividade: WeakReference<Activity>? = null
  private var mostrar = false

  fun registrar() = app.registerActivityLifecycleCallbacks(this)

  fun desregistrar() {
    definir(false)
    app.unregisterActivityLifecycleCallbacks(this)
  }

  fun definir(mostrar: Boolean) {
    if (this.mostrar == mostrar) return
    this.mostrar = mostrar
    atividade?.get()?.let { aplicar(it) }
  }

  private fun aplicar(atividade: Activity) {
    try {
      atividade.setShowWhenLocked(mostrar)
      atividade.setTurnScreenOn(mostrar)
    } catch (e: Exception) {
      Log.w("ServicoChamadas", "Não foi possível mudar a tela bloqueada", e)
    }
  }

  private fun guardar(atividade: Activity) {
    this.atividade = WeakReference(atividade)
    aplicar(atividade)
  }

  // Antes de criar/iniciar: a janela já nasce por cima do bloqueio.
  override fun onActivityPreCreated(activity: Activity, savedInstanceState: Bundle?) = guardar(activity)
  override fun onActivityPreStarted(activity: Activity) = guardar(activity)
  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = guardar(activity)
  override fun onActivityStarted(activity: Activity) = guardar(activity)
  override fun onActivityResumed(activity: Activity) = guardar(activity)
  override fun onActivityPaused(activity: Activity) = Unit
  override fun onActivityStopped(activity: Activity) = Unit
  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
  override fun onActivityDestroyed(activity: Activity) {
    if (atividade?.get() == activity) atividade = null
  }
}
