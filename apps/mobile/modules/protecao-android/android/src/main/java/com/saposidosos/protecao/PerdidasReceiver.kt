package com.saposidosos.protecao

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.telecom.TelecomManager
import android.util.Log

/**
 * Recebe `SHOW_MISSED_CALLS_NOTIFICATION`, que o Android manda ao Telefone padrão.
 * Exportado (o Telecom precisa alcançá-lo), então os extras não são confiáveis: a contagem e o
 * número mostrados vêm do histórico de ligações. O único extra usado é a contagem 0, e só para
 * tirar o aviso (o pior que um app falso consegue é esconder o aviso, nunca mostrar um falso).
 * Ela também evita reaparecer o aviso antes de o Android terminar de marcar as perdidas como vistas.
 */
class PerdidasReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    try {
      if (intent.action != TelecomManager.ACTION_SHOW_MISSED_CALLS_NOTIFICATION) return
      val app = context.applicationContext
      if (intent.getIntExtra(TelecomManager.EXTRA_NOTIFICATION_COUNT, -1) == 0) {
        NotificacaoPerdidas.cancelarSoONosso(app)
        return
      }
      // Ler o histórico é acesso a disco: fora da thread principal.
      val pendente = goAsync()
      Thread {
        try {
          NotificacaoPerdidas.atualizar(app)
        } catch (e: Throwable) {
          Log.w(TAG, "Falha ao tratar a ligação perdida", e)
        } finally {
          pendente.finish()
        }
      }.start()
    } catch (e: Throwable) {
      Log.w(TAG, "Falha ao receber o aviso de ligação perdida", e)
    }
  }

  private companion object {
    const val TAG = "SaposLigacao"
  }
}
