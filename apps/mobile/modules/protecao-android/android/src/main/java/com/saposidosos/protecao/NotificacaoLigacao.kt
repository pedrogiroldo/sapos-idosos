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
  val canal: String = if (telaCheia) NotificacaoLigacao.CANAL else NotificacaoLigacao.CANAL_EM_CURSO,
  val id: Int = if (telaCheia) NotificacaoLigacao.ID_TOQUE else NotificacaoLigacao.ID_EM_CURSO,
  // Só a contínua alerta uma vez: a de toque precisa alertar (e abrir em tela cheia) a cada ligação.
  val alertaUmaVez: Boolean = !telaCheia,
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
 * Notificações da ligação, em dois canais e dois IDs:
 * - `ligacao` (alta): "tocando" e "golpe", tela cheia com Atender/Recusar (reserva se a activity não abrir);
 * - `ligacao_em_curso` (baixa, silenciosa): "chamando" e "em ligação", contínua, levando de volta à tela.
 * Assim a segunda ligação nunca vira só uma atualização silenciosa da contínua.
 */
object NotificacaoLigacao {
  const val CANAL = "ligacao"
  const val CANAL_EM_CURSO = "ligacao_em_curso"
  const val ID_TOQUE = 4101
  const val ID_EM_CURSO = 4102
  private const val TAG = "SaposLigacao"

  @SuppressLint("MissingPermission") // sem permissão o Android só não mostra; a activity abre direto
  fun mostrar(context: Context, tela: Tela) {
    try {
      val conteudo = conteudoNotificacao(tela) ?: return cancelar(context)
      criarCanais(context)
      val abrirTela = PendingIntent.getActivity(
        context,
        0,
        intentTela(context),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val builder = NotificationCompat.Builder(context, conteudo.canal)
        .setSmallIcon(android.R.drawable.sym_action_call)
        .setContentTitle(conteudo.titulo)
        .setContentText(conteudo.texto)
        .setCategory(NotificationCompat.CATEGORY_CALL)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setOnlyAlertOnce(conteudo.alertaUmaVez)
        .setContentIntent(abrirTela)
      if (conteudo.telaCheia) {
        builder.setPriority(NotificationCompat.PRIORITY_MAX).setFullScreenIntent(abrirTela, true)
      } else {
        builder.setPriority(NotificationCompat.PRIORITY_LOW).setSilent(true)
      }
      if (tela is Tela.EmLigacao && tela.inicioMs > 0) {
        builder.setWhen(tela.inicioMs).setShowWhen(true).setUsesChronometer(true)
      }
      conteudo.acoes.forEach { a ->
        builder.addAction(0, a.rotulo, AcoesLigacaoReceiver.pendente(context, a.acao))
      }
      val gerenciador = NotificationManagerCompat.from(context)
      // Passou a tocar → em curso: a de toque sai. (Uma segunda ligação tocando não tira a contínua.)
      if (!conteudo.telaCheia) gerenciador.cancel(ID_TOQUE)
      gerenciador.notify(conteudo.id, builder.build())
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível mostrar a notificação da ligação", e)
    }
  }

  fun cancelar(context: Context) {
    try {
      val gerenciador = NotificationManagerCompat.from(context)
      gerenciador.cancel(ID_TOQUE)
      gerenciador.cancel(ID_EM_CURSO)
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível cancelar a notificação da ligação", e)
    }
  }

  fun intentTela(context: Context): Intent =
    Intent(context, ChamadaActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  // Sem som nem vibração: quem toca é o Android (Telecom).
  private fun criarCanais(context: Context) {
    val toque = NotificationChannel(CANAL, "Ligações", NotificationManager.IMPORTANCE_HIGH)
    toque.description = "Mostra a ligação que está tocando."
    toque.setSound(null, null)
    toque.enableVibration(false)
    val emCurso = NotificationChannel(CANAL_EM_CURSO, "Ligação em andamento", NotificationManager.IMPORTANCE_LOW)
    emCurso.description = "Leva de volta à ligação em andamento."
    emCurso.setSound(null, null)
    emCurso.enableVibration(false)
    context.getSystemService(NotificationManager::class.java)
      .createNotificationChannels(listOf(toque, emCurso))
  }
}
