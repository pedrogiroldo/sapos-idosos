package com.saposidosos.protecao

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Lê as mensagens recebidas da conversa aberta no WhatsApp e manda as novas para a análise.
 * A configuração (res/xml/leitor_whatsapp.xml) limita os eventos ao pacote com.whatsapp.
 * Nada do que é lido vai para log ou disco: só os hashes das mensagens já vistas, em memória.
 */
class LeitorWhatsappService : AccessibilityService() {
  private val repetidas = Repetidas()
  private var ultimaLeitura = 0L

  override fun onAccessibilityEvent(evento: AccessibilityEvent?) {
    if (evento?.packageName?.toString() != WHATSAPP) return
    val agora = System.currentTimeMillis()
    if (agora - ultimaLeitura < INTERVALO_MS) return
    ultimaLeitura = agora
    val raiz = rootInActiveWindow ?: return
    if (raiz.packageName?.toString() != WHATSAPP) return
    val leitura = ExtratorWhatsapp.extrair(converter(raiz, 0))
    val novas = repetidas.novas(leitura.recebidas)
    if (novas.isEmpty()) return
    analisar(novas, leitura.recebidas.takeLast(CONTEXTO), sha256(leitura.conversa.orEmpty()))
  }

  private fun analisar(novas: List<String>, contexto: List<String>, conversa: String) {
    val intent = Intent(this, AnaliseTaskService::class.java)
      .putStringArrayListExtra(AnaliseTaskService.EXTRA_NOVAS, ArrayList(novas.map { it.take(LIMITE_TEXTO) }))
      .putStringArrayListExtra(AnaliseTaskService.EXTRA_CONTEXTO, ArrayList(contexto.map { it.take(LIMITE_TEXTO) }))
      .putExtra(AnaliseTaskService.EXTRA_CONVERSA, conversa)
    try {
      startService(intent)
    } catch (e: Exception) {
      // Só o tipo do erro: a mensagem poderia carregar dados da tela.
      Log.w(TAG, "Não iniciou a análise: ${e.javaClass.simpleName}")
    }
  }

  private fun converter(no: AccessibilityNodeInfo, profundidade: Int): No {
    val filhos = if (profundidade >= PROFUNDIDADE_MAXIMA) {
      emptyList()
    } else {
      (0 until no.childCount).mapNotNull { i -> no.getChild(i)?.let { converter(it, profundidade + 1) } }
    }
    return No(no.viewIdResourceName, no.text?.toString(), filhos)
  }

  override fun onInterrupt() = Unit

  companion object {
    const val WHATSAPP = "com.whatsapp"
    private const val TAG = "LeitorWhatsapp"
    private const val INTERVALO_MS = 700L
    private const val CONTEXTO = 5
    private const val LIMITE_TEXTO = 4000
    private const val PROFUNDIDADE_MAXIMA = 30
  }
}
