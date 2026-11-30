package com.saposidosos.protecao

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/** Acorda o JavaScript do app para a tarefa `AnalisarMensagens` (registrada em apps/mobile/index.js). */
class AnaliseTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val extras = intent?.extras ?: return null
    val dados = Arguments.createMap().apply {
      putArray("novas", Arguments.fromList(extras.getStringArrayList(EXTRA_NOVAS) ?: arrayListOf<String>()))
      putArray("contexto", Arguments.fromList(extras.getStringArrayList(EXTRA_CONTEXTO) ?: arrayListOf<String>()))
      putArray("chaves", Arguments.fromList(extras.getStringArrayList(EXTRA_CHAVES) ?: arrayListOf<String>()))
      putString("conversa", extras.getString(EXTRA_CONVERSA).orEmpty())
    }
    return HeadlessJsTaskConfig(TAREFA, dados, TIMEOUT_MS, true)
  }

  companion object {
    const val TAREFA = "AnalisarMensagens"
    const val EXTRA_NOVAS = "novas"
    const val EXTRA_CONTEXTO = "contexto"
    const val EXTRA_CHAVES = "chaves"
    const val EXTRA_CONVERSA = "conversa"
    private const val TIMEOUT_MS = 30_000L
  }
}
