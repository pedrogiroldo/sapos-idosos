package com.saposidosos.protecao

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.util.Log

/**
 * Só responde se há notificação ativa do WhatsApp, para a tela de bloqueio dizer "Há mensagens no
 * WhatsApp". Não lê título nem texto e não guarda nada: pergunta ao Android na hora.
 */
class OuvinteNotificacoes : NotificationListenerService() {
  override fun onListenerConnected() {
    super.onListenerConnected()
    instancia = this
  }

  override fun onListenerDisconnected() {
    if (instancia === this) instancia = null
    super.onListenerDisconnected()
  }

  override fun onDestroy() {
    if (instancia === this) instancia = null
    super.onDestroy()
  }

  companion object {
    private const val TAG = "OuvinteNotificacoes"

    @Volatile var instancia: OuvinteNotificacoes? = null
      private set

    fun temMensagemWhatsapp(): Boolean {
      val ouvinte = instancia ?: return false
      return try {
        ouvinte.activeNotifications.orEmpty().any { sbn ->
          ehMensagemWhatsapp(
            sbn.packageName,
            resumoDeGrupo = (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0,
            fixa = sbn.isOngoing,
          )
        }
      } catch (e: Exception) {
        Log.w(TAG, "Não deu para ler as notificações ativas", e)
        false
      }
    }
  }
}
