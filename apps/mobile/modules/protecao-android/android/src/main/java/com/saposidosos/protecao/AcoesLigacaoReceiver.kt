package com.saposidosos.protecao

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Botões Atender/Recusar da notificação da ligação. Não exportado: só a nossa notificação chama. */
class AcoesLigacaoReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    try {
      when (intent.action) {
        ATENDER -> EstadoLigacao.atender()
        RECUSAR -> EstadoLigacao.recusar()
      }
    } catch (e: Throwable) {
      Log.w("SaposLigacao", "Falha na ação da notificação ${intent.action}", e)
    }
  }

  companion object {
    const val ATENDER = "com.saposidosos.protecao.ATENDER"
    const val RECUSAR = "com.saposidosos.protecao.RECUSAR"

    fun pendente(context: Context, acao: AcaoLigacao): PendingIntent {
      val (nome, codigo) = when (acao) {
        AcaoLigacao.ATENDER -> ATENDER to 1
        AcaoLigacao.RECUSAR -> RECUSAR to 2
      }
      val intent = Intent(context, AcoesLigacaoReceiver::class.java).setAction(nome)
      return PendingIntent.getBroadcast(
        context,
        codigo,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }
  }
}
