package com.saposidosos.protecao

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

enum class AcaoLigacao { ATENDER, RECUSAR }

data class AcaoNotificacao(val acao: AcaoLigacao, val rotulo: String)

data class ConteudoNotificacao(
  val titulo: String,
  val texto: String,
  val telaCheia: Boolean,
  val acoes: List<AcaoNotificacao>,
)

/** Dados da notificação de cada tela (puro, testável na JVM); `null` em `Fechar`. */
fun conteudoNotificacao(tela: Tela): ConteudoNotificacao? = when (tela) {
  is Tela.Tocando -> ConteudoNotificacao(
    "Estão ligando para você",
    quem(tela.nome, tela.numero),
    telaCheia = true,
    acoes = listOf(
      AcaoNotificacao(AcaoLigacao.ATENDER, "Atender"),
      AcaoNotificacao(AcaoLigacao.RECUSAR, "Recusar"),
    ),
  )
  // No golpe, a ação segura vem primeiro.
  is Tela.Golpe -> ConteudoNotificacao(
    "Cuidado!",
    textoGolpe(tela.tipo),
    telaCheia = true,
    acoes = listOf(
      AcaoNotificacao(AcaoLigacao.RECUSAR, "Não atender"),
      AcaoNotificacao(AcaoLigacao.ATENDER, "Atender mesmo assim"),
    ),
  )
  is Tela.Chamando -> ConteudoNotificacao("Chamando…", quem(tela.nome, tela.numero), false, emptyList())
  is Tela.EmLigacao -> ConteudoNotificacao("Em ligação com", quem(tela.nome, tela.numero), false, emptyList())
  Tela.Fechar -> null
}

/** Rótulos dos botões da notificação. */
fun acoesPara(tela: Tela): List<String> = conteudoNotificacao(tela)?.acoes?.map { it.rotulo } ?: emptyList()

private fun quem(nome: String?, numero: String?): String = nome ?: numero ?: ""

/**
 * Notificação da ligação: em "tocando" e "golpe", tela cheia com Atender/Recusar (reserva se a
 * activity não abrir); em "chamando" e "em ligação", contínua, levando de volta à tela.
 */
object NotificacaoLigacao {
  const val CANAL = "ligacao"
  private const val ID_NOTIFICACAO = 4101
  private const val TAG = "SaposLigacao"

  @SuppressLint("MissingPermission") // sem permissão o Android só não mostra; a activity abre direto
  fun mostrar(context: Context, tela: Tela) {
    try {
      val conteudo = conteudoNotificacao(tela) ?: return cancelar(context)
      criarCanal(context)
      val abrirTela = PendingIntent.getActivity(
        context,
        0,
        intentTela(context),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val builder = NotificationCompat.Builder(context, CANAL)
        .setSmallIcon(android.R.drawable.sym_action_call)
        .setContentTitle(conteudo.titulo)
        .setContentText(conteudo.texto)
        .setCategory(NotificationCompat.CATEGORY_CALL)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setContentIntent(abrirTela)
      if (conteudo.telaCheia) {
        builder.setPriority(NotificationCompat.PRIORITY_MAX).setFullScreenIntent(abrirTela, true)
      } else {
        builder.setPriority(NotificationCompat.PRIORITY_DEFAULT).setSilent(true)
      }
      if (tela is Tela.EmLigacao && tela.inicioMs > 0) {
        builder.setWhen(tela.inicioMs).setShowWhen(true).setUsesChronometer(true)
      }
      conteudo.acoes.forEach { a ->
        builder.addAction(0, a.rotulo, AcoesLigacaoReceiver.pendente(context, a.acao))
      }
      NotificationManagerCompat.from(context).notify(ID_NOTIFICACAO, builder.build())
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível mostrar a notificação da ligação", e)
    }
  }

  fun cancelar(context: Context) {
    try {
      NotificationManagerCompat.from(context).cancel(ID_NOTIFICACAO)
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível cancelar a notificação da ligação", e)
    }
  }

  fun intentTela(context: Context): Intent =
    Intent(context, ChamadaActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  // Sem som nem vibração: quem toca é o Android (Telecom).
  private fun criarCanal(context: Context) {
    val canal = NotificationChannel(CANAL, "Ligações", NotificationManager.IMPORTANCE_HIGH)
    canal.description = "Mostra a ligação que está tocando ou em andamento."
    canal.setSound(null, null)
    canal.enableVibration(false)
    context.getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
  }
}
