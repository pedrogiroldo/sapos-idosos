package com.saposidosos.protecao

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.net.Uri
import android.provider.Telephony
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

  override fun onServiceConnected() {
    super.onServiceConnected()
    instancia = this
    aplicarPacotes(bloqueioDoAparelho(this).bloqueado())
  }

  override fun onDestroy() {
    if (instancia === this) instancia = null
    super.onDestroy()
  }

  /** Fora do bloqueio, só o WhatsApp. Durante o bloqueio, também os apps pausados (só o pacote, sem ler nada). */
  fun aplicarPacotes(bloqueado: Boolean) {
    val info = serviceInfo ?: return
    info.packageNames = if (bloqueado) PacotesBloqueados.lista(smsPadrao()).toTypedArray() else arrayOf(WHATSAPP)
    serviceInfo = info
  }

  /** Tira o idoso do app pausado e leva para a tela inicial do App família, que mostra o quadro de bloqueio. */
  fun desviar() {
    performGlobalAction(GLOBAL_ACTION_HOME)
    if (!ehTelaInicialPadrao(this)) abrirTelaInicial(this)
  }

  private fun smsPadrao(): String? = Telephony.Sms.getDefaultSmsPackage(this)

  override fun onAccessibilityEvent(evento: AccessibilityEvent?) {
    val pacote = evento?.packageName?.toString() ?: return
    if (bloqueioDoAparelho(this).bloqueado()) {
      // Durante o bloqueio não lê conteúdo de nenhum app: só confere qual app abriu.
      if (evento.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && PacotesBloqueados.pausa(pacote, smsPadrao())) {
        desviar()
      }
      return
    }
    if (pacote != WHATSAPP) return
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
    /** O serviço ligado agora (o módulo pede a ele para trocar os pacotes e desviar). */
    @Volatile var instancia: LeitorWhatsappService? = null

    fun ehTelaInicialPadrao(context: android.content.Context): Boolean {
      val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
      val padrao = context.packageManager.resolveActivity(home, android.content.pm.PackageManager.MATCH_DEFAULT_ONLY)
      return padrao?.activityInfo?.packageName == context.packageName
    }

    /** Quando o App família não é a tela inicial padrão, abre ele direto na tela inicial dele. */
    fun abrirTelaInicial(context: android.content.Context) {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("saposidosos://inicio"))
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      try {
        context.startActivity(intent)
      } catch (e: Exception) {
        Log.w(TAG, "Não abriu a tela inicial: ${e.javaClass.simpleName}")
      }
    }

    const val WHATSAPP = "com.whatsapp"
    private const val TAG = "LeitorWhatsapp"
    private const val INTERVALO_MS = 700L
    private const val CONTEXTO = 5
    private const val LIMITE_TEXTO = 4000
    private const val PROFUNDIDADE_MAXIMA = 30
  }
}
