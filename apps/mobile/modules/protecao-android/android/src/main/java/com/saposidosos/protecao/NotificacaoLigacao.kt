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

/**
 * Qual notificação a ligação mostra:
 * - `TOQUE_ALERTA`: tocando/golpe sem a nossa tela à vista — alta importância, tela cheia (reserva e tela bloqueada);
 * - `TOQUE_ALERTA_SEM_TELA_CHEIA`: a tela de toque saiu da frente com o aparelho apagado — alta importância (aparece
 *   na tela de bloqueio, com os botões), mas sem tela cheia, que reacenderia o aparelho;
 * - `TOQUE_SILENCIOSO`: tocando/golpe com a `ChamadaActivity` visível — mesmos botões, sem pop-up por cima dela;
 * - `EM_CURSO`: chamando/em ligação, contínua e silenciosa;
 * - `NENHUMA`: ligação fechada.
 */
enum class TipoNotificacao { TOQUE_ALERTA, TOQUE_ALERTA_SEM_TELA_CHEIA, TOQUE_SILENCIOSO, EM_CURSO, NENHUMA }

/** Com a tela da ligação à vista o Android ainda mostraria a de alta importância como pop-up: ela desce de canal. */
fun qualNotificacao(tela: Tela, telaVisivel: Boolean): TipoNotificacao = when (tela) {
  is Tela.Tocando, is Tela.Golpe, is Tela.Resumo -> if (telaVisivel) TipoNotificacao.TOQUE_SILENCIOSO else TipoNotificacao.TOQUE_ALERTA
  is Tela.Chamando, is Tela.EmLigacao -> TipoNotificacao.EM_CURSO
  Tela.Fechar -> TipoNotificacao.NENHUMA
}

/** IDs que saem ao postar cada tipo. Uma segunda ligação tocando não tira a contínua. */
fun idsACancelar(tipo: TipoNotificacao): Set<Int> = when (tipo) {
  TipoNotificacao.TOQUE_ALERTA, TipoNotificacao.TOQUE_ALERTA_SEM_TELA_CHEIA -> setOf(NotificacaoLigacao.ID_TOQUE_SILENCIOSO)
  TipoNotificacao.TOQUE_SILENCIOSO -> setOf(NotificacaoLigacao.ID_TOQUE)
  TipoNotificacao.EM_CURSO -> setOf(NotificacaoLigacao.ID_TOQUE, NotificacaoLigacao.ID_TOQUE_SILENCIOSO)
  TipoNotificacao.NENHUMA ->
    setOf(NotificacaoLigacao.ID_TOQUE, NotificacaoLigacao.ID_TOQUE_SILENCIOSO, NotificacaoLigacao.ID_EM_CURSO)
}

/**
 * A tela de toque deixou de ser visível: volta a de alta importância, para a ligação não sumir. Acordado (ex.: o idoso
 * apertou Home) com tela cheia; apagado (por tempo ou pelo botão) sem ela, que reacenderia o aparelho — a notificação
 * fica na tela de bloqueio com Atender/Recusar, mesmo que a activity não volte por cima dela.
 * `null`: fora do toque, nada muda.
 */
fun aoSairDaTela(tela: Tela, aparelhoAcordado: Boolean): TipoNotificacao? = when (tela) {
  is Tela.Tocando, is Tela.Golpe, is Tela.Resumo ->
    if (aparelhoAcordado) TipoNotificacao.TOQUE_ALERTA else TipoNotificacao.TOQUE_ALERTA_SEM_TELA_CHEIA
  else -> null
}

data class ConteudoNotificacao(
  val titulo: String,
  val texto: String,
  val acoes: List<AcaoNotificacao>,
  val tipo: TipoNotificacao,
) {
  val telaCheia: Boolean get() = tipo == TipoNotificacao.TOQUE_ALERTA
  /** Canal `ligacao`, de alta importância (com ou sem tela cheia). */
  val altaImportancia: Boolean
    get() = tipo == TipoNotificacao.TOQUE_ALERTA || tipo == TipoNotificacao.TOQUE_ALERTA_SEM_TELA_CHEIA
  val canal: String get() = if (altaImportancia) NotificacaoLigacao.CANAL else NotificacaoLigacao.CANAL_EM_CURSO
  val id: Int get() = when (tipo) {
    TipoNotificacao.TOQUE_ALERTA, TipoNotificacao.TOQUE_ALERTA_SEM_TELA_CHEIA -> NotificacaoLigacao.ID_TOQUE
    TipoNotificacao.TOQUE_SILENCIOSO -> NotificacaoLigacao.ID_TOQUE_SILENCIOSO
    else -> NotificacaoLigacao.ID_EM_CURSO
  }
  // Só a de alta importância alerta a cada vez: ela precisa alertar (e abrir em tela cheia) a cada ligação.
  val alertaUmaVez: Boolean get() = !altaImportancia
}

/** Dados da notificação de cada tela (puro, testável na JVM); `null` em `Fechar`. */
fun conteudoNotificacao(tela: Tela, telaVisivel: Boolean = false): ConteudoNotificacao? =
  conteudoNotificacao(tela, qualNotificacao(tela, telaVisivel))

/** Conteúdo com o tipo já escolhido (ex.: `aoSairDaTela`). */
fun conteudoNotificacao(tela: Tela, tipo: TipoNotificacao): ConteudoNotificacao? {
  return when (tela) {
    is Tela.Tocando -> ConteudoNotificacao(
      "Estão ligando para você",
      quem(tela.nome, tela.numero),
      listOf(
        AcaoNotificacao(AcaoLigacao.ATENDER, "Atender"),
        AcaoNotificacao(AcaoLigacao.RECUSAR, "Recusar"),
      ),
      tipo,
    )
    // No golpe, a ação segura vem primeiro.
    is Tela.Golpe -> ConteudoNotificacao(
      "Cuidado!",
      textoGolpe(tela.tipo),
      listOf(
        AcaoNotificacao(AcaoLigacao.RECUSAR, "Não atender"),
        AcaoNotificacao(AcaoLigacao.ATENDER, "Atender mesmo assim"),
      ),
      tipo,
    )
    is Tela.Resumo -> ConteudoNotificacao(
      tituloResumo(tela),
      textoResumo(tela),
      listOf(
        AcaoNotificacao(AcaoLigacao.ATENDER, "Atender"),
        AcaoNotificacao(AcaoLigacao.RECUSAR, "Recusar"),
      ),
      tipo,
    )
    is Tela.Chamando -> ConteudoNotificacao("Chamando…", quem(tela.nome, tela.numero), emptyList(), tipo)
    is Tela.EmLigacao -> ConteudoNotificacao("Em ligação com", quem(tela.nome, tela.numero), emptyList(), tipo)
    Tela.Fechar -> null
  }
}

/** Rótulos dos botões da notificação. */
fun acoesPara(tela: Tela): List<String> = conteudoNotificacao(tela)?.acoes?.map { it.rotulo } ?: emptyList()

private fun quem(nome: String?, numero: String?): String = nome ?: numero ?: ""

/**
 * Notificações da ligação, em dois canais e três IDs:
 * - `ligacao` (alta), ID_TOQUE: "tocando" e "golpe", tela cheia com Atender/Recusar (reserva se a activity não abrir);
 * - `ligacao_em_curso` (baixa, silenciosa), ID_TOQUE_SILENCIOSO: o mesmo toque enquanto a activity está visível;
 * - `ligacao_em_curso`, ID_EM_CURSO: "chamando" e "em ligação", contínua, levando de volta à tela.
 * Assim a segunda ligação nunca vira só uma atualização silenciosa da contínua.
 */
object NotificacaoLigacao {
  const val CANAL = "ligacao"
  const val CANAL_EM_CURSO = "ligacao_em_curso"
  const val ID_TOQUE = 4101
  const val ID_EM_CURSO = 4102
  // ID próprio (e não 4101 no outro canal): cancelar o 4101 tira o pop-up na hora; reaproveitá-lo seria uma
  // atualização da notificação já em pop-up, e o Android pode mantê-la no topo até o tempo dela acabar.
  const val ID_TOQUE_SILENCIOSO = 4103
  private const val TAG = "SaposLigacao"

  @SuppressLint("MissingPermission") // sem permissão o Android só não mostra; a activity abre direto
  fun mostrar(context: Context, tela: Tela, tipo: TipoNotificacao = qualNotificacao(tela, EstadoLigacao.telaVisivel)) {
    try {
      val conteudo = conteudoNotificacao(tela, tipo) ?: return cancelar(context)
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
      if (conteudo.altaImportancia) {
        builder.setPriority(NotificationCompat.PRIORITY_MAX)
        if (conteudo.telaCheia) builder.setFullScreenIntent(abrirTela, true)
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
      // Primeiro sai a outra (ex.: a de alta importância antes da silenciosa, levando o pop-up junto).
      idsACancelar(conteudo.tipo).forEach { gerenciador.cancel(it) }
      gerenciador.notify(conteudo.id, builder.build())
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível mostrar a notificação da ligação", e)
    }
  }

  fun cancelar(context: Context) {
    try {
      val gerenciador = NotificationManagerCompat.from(context)
      idsACancelar(TipoNotificacao.NENHUMA).forEach { gerenciador.cancel(it) }
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível cancelar a notificação da ligação", e)
    }
  }

  fun intentTela(context: Context): Intent =
    Intent(context, ChamadaActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

  // Sem som nem vibração: quem toca é a Campainha do ServicoChamadas.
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
