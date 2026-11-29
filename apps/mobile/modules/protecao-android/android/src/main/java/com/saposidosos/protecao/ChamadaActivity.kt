package com.saposidosos.protecao

import android.app.Activity
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.telecom.CallAudioState
import android.telephony.PhoneNumberUtils
import android.text.TextUtils
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Tela de toda ligação (mockups 1d, 3a e 3b): tocando, golpe, chamando e em ligação.
 * Views simples criadas em código; lê `EstadoLigacao` e pede as ações por ele.
 * Sempre clara, fixa (sem rolagem) e só com toques simples.
 */
class ChamadaActivity : Activity() {
  private val principal = Handler(Looper.getMainLooper())
  private var pararDeObservar: (() -> Unit)? = null
  private var visivel = false
  private var proximidade: PowerManager.WakeLock? = null
  private var textoTempo: TextView? = null

  private val relogio = object : Runnable {
    override fun run() = seguro("atualizar o tempo") {
      val tela = EstadoLigacao.tela
      val texto = textoTempo
      if (!visivel || tela !is Tela.EmLigacao || texto == null) return@seguro
      texto.text = tempoDe(tela)
      principal.postDelayed(this, 1000L)
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    seguro("abrir a tela") {
      configurarJanela()
      if (EstadoLigacao.tela == Tela.Fechar) finish() else desenhar()
    }
  }

  override fun onNewIntent(intent: Intent?) {
    super.onNewIntent(intent)
    seguro("reabrir a tela") { setIntent(intent) }
  }

  override fun onStart() {
    super.onStart()
    seguro("começar a observar") {
      visivel = true
      pararDeObservar?.invoke()
      pararDeObservar = EstadoLigacao.observar {
        // O estado muda na thread principal; o post é só uma garantia.
        if (Looper.myLooper() == Looper.getMainLooper()) aoMudar() else principal.post { aoMudar() }
      }
      aoMudar()
    }
  }

  override fun onStop() {
    seguro("parar de observar") {
      visivel = false
      pararDeObservar?.invoke()
      pararDeObservar = null
      principal.removeCallbacksAndMessages(null)
      soltarProximidade()
    }
    super.onStop()
  }

  override fun onDestroy() {
    seguro("fechar a tela") {
      principal.removeCallbacksAndMessages(null)
      soltarProximidade()
    }
    super.onDestroy()
  }

  @Deprecated("Voltar do Android; o app usa enableOnBackInvokedCallback=false")
  override fun onBackPressed() {
    seguro("voltar") {
      when (EstadoLigacao.tela) {
        // Tocando e golpe: voltar não faz nada (a pessoa decide pelos botões).
        is Tela.Tocando, is Tela.Golpe -> Unit
        // Com a ligação seguindo, vai para a tela inicial; a notificação contínua traz de volta.
        is Tela.Chamando, is Tela.EmLigacao -> moveTaskToBack(true)
        Tela.Fechar -> finish()
      }
    }
  }

  private fun aoMudar() = seguro("atualizar a tela") {
    if (!visivel) return@seguro
    if (EstadoLigacao.tela == Tela.Fechar) {
      soltarProximidade()
      finish()
      return@seguro
    }
    desenhar()
  }

  // ---------- desenho ----------

  /** Refaz a tela inteira: botões novos voltam habilitados a cada mudança de estado. */
  private fun desenhar() {
    val tela = EstadoLigacao.tela
    val rota = EstadoLigacao.rotaAudio
    principal.removeCallbacksAndMessages(null)
    textoTempo = null

    val fundo = cor(if (tela is Tela.Golpe) R.color.ligacao_sos_surface else R.color.ligacao_surface)
    val raiz = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setBackgroundColor(fundo)
    }
    val topo = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
    }
    val base = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    raiz.addView(topo, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
    raiz.addView(base, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

    when (tela) {
      is Tela.Tocando -> desenharTocando(tela, topo, base)
      is Tela.Golpe -> desenharGolpe(tela, topo, base)
      is Tela.Chamando -> desenharLigacao("Chamando…", tela.nome, tela.relacao, tela.numero, null, rota, topo, base)
      is Tela.EmLigacao -> desenharLigacao("Em ligação com", tela.nome, tela.relacao, tela.numero, tela, rota, topo, base)
      Tela.Fechar -> return
    }

    aplicarMargens(raiz)
    setContentView(raiz)
    pintarBarras(fundo)
    atualizarProximidade(tela, rota)
    if (tela is Tela.EmLigacao && visivel) principal.post(relogio)
  }

  private fun desenharTocando(tela: Tela.Tocando, topo: LinearLayout, base: LinearLayout) {
    topo.addView(status("Estão ligando para você"))
    adicionarPessoa(topo, tela.nome, tela.relacao, tela.numero)
    base.addView(
      botao("Atender", R.drawable.ic_ligacao_telefone, Estilo.CHEIO, R.color.ligacao_fn_ligar, R.dimen.ligacao_botao_principal) {
        EstadoLigacao.atender()
      },
    )
    base.addView(espaco(R.dimen.ligacao_espaco_botoes))
    base.addView(
      botao("Recusar", R.drawable.ic_ligacao_x, Estilo.CONTORNO, R.color.ligacao_sos, R.dimen.ligacao_botao_secundario) {
        EstadoLigacao.recusar()
      },
    )
    base.addView(espaco(R.dimen.ligacao_espaco))
    base.addView(texto("Toque uma vez. Não precisa arrastar.", R.dimen.ligacao_texto_dica, R.color.ligacao_ink_muted, negrito = false))
  }

  private fun desenharGolpe(tela: Tela.Golpe, topo: LinearLayout, base: LinearLayout) {
    topo.addView(status("Estão ligando para você"))
    topo.addView(espaco(R.dimen.ligacao_espaco))
    val lado = tamanhoCirculo(R.dimen.ligacao_circulo_golpe)
    val circulo = FrameLayout(this).apply {
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(cor(R.color.ligacao_sos))
      }
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
      addView(icone(R.drawable.ic_ligacao_alerta, R.color.ligacao_ink_inverse, R.dimen.ligacao_icone_circulo), centro(R.dimen.ligacao_icone_circulo))
    }
    topo.addView(circulo, LinearLayout.LayoutParams(lado, lado).apply { topMargin = dp(R.dimen.ligacao_espaco) })
    topo.addView(
      texto("Cuidado!", R.dimen.ligacao_texto_titulo, R.color.ligacao_sos_ink, linhas = 1),
      comMargem(R.dimen.ligacao_espaco_pequeno),
    )
    topo.addView(texto(textoGolpe(tela.tipo), R.dimen.ligacao_texto_descricao, R.color.ligacao_ink, linhas = 3), comMargem(R.dimen.ligacao_espaco))
    tela.numero?.let {
      topo.addView(texto(numeroLegivel(it), R.dimen.ligacao_texto_relacao, R.color.ligacao_ink_muted, negrito = false, linhas = 1), comMargem(R.dimen.ligacao_espaco))
    }
    base.addView(
      botao("Não atender", R.drawable.ic_ligacao_x, Estilo.CHEIO, R.color.ligacao_sos, R.dimen.ligacao_botao_principal) {
        EstadoLigacao.recusar()
      },
    )
    base.addView(espaco(R.dimen.ligacao_espaco_botoes))
    base.addView(
      botao("Atender mesmo assim", null, Estilo.CONTORNO, R.color.ligacao_ink, R.dimen.ligacao_botao_secundario) {
        EstadoLigacao.atender()
      },
    )
  }

  private fun desenharLigacao(
    situacao: String,
    nome: String?,
    relacao: String?,
    numero: String?,
    emLigacao: Tela.EmLigacao?,
    rota: Int,
    topo: LinearLayout,
    base: LinearLayout,
  ) {
    topo.addView(status(situacao))
    adicionarPessoa(topo, nome, relacao, numero, avisoForaDosContatos = false)
    if (emLigacao != null) {
      val tempo = texto(tempoDe(emLigacao), R.dimen.ligacao_texto_tempo, R.color.ligacao_ink, linhas = 1).apply {
        fontFeatureSettings = "tnum" // algarismos de mesma largura: o tempo não "pula"
      }
      textoTempo = tempo
      topo.addView(tempo, comMargem(R.dimen.ligacao_espaco))
      emLigacao.esperando?.let {
        topo.addView(texto(textoEsperando(it), R.dimen.ligacao_texto_relacao, R.color.ligacao_ink, linhas = 2), comMargem(R.dimen.ligacao_espaco))
      }
    }
    val ligado = rota == CallAudioState.ROUTE_SPEAKER
    base.addView(
      botao(
        rotuloVivaVoz(rota),
        R.drawable.ic_ligacao_alto_falante,
        if (ligado) Estilo.VIVA_VOZ_LIGADO else Estilo.CONTORNO,
        R.color.ligacao_ink,
        R.dimen.ligacao_botao_viva_voz,
      ) { EstadoLigacao.alternarVivaVoz() },
    )
    base.addView(espaco(R.dimen.ligacao_espaco_botoes))
    base.addView(
      botao("Desligar", R.drawable.ic_ligacao_desligar, Estilo.CHEIO, R.color.ligacao_sos, R.dimen.ligacao_botao_principal) {
        EstadoLigacao.desligar()
      },
    )
  }

  /** Contato: inicial num círculo, nome e relação. Fora dos contatos: pessoa com contorno e o número. */
  private fun adicionarPessoa(
    topo: LinearLayout,
    nome: String?,
    relacao: String?,
    numero: String?,
    avisoForaDosContatos: Boolean = true,
  ) {
    val lado = tamanhoCirculo(R.dimen.ligacao_avatar)
    val circulo = FrameLayout(this).apply {
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    }
    if (nome != null) {
      circulo.background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(cor(R.color.ligacao_fn_mensagens))
      }
      val inicial = texto(inicialDe(nome), R.dimen.ligacao_texto_inicial, R.color.ligacao_ink_inverse, linhas = 1)
      circulo.addView(inicial, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
    } else {
      circulo.background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setStroke(dp(R.dimen.ligacao_contorno), cor(R.color.ligacao_ink))
      }
      circulo.addView(icone(R.drawable.ic_ligacao_pessoa, R.color.ligacao_ink, R.dimen.ligacao_icone_circulo), centro(R.dimen.ligacao_icone_circulo))
    }
    topo.addView(circulo, LinearLayout.LayoutParams(lado, lado).apply { topMargin = dp(R.dimen.ligacao_espaco) * 2 })

    if (nome != null) {
      topo.addView(texto(nome, R.dimen.ligacao_texto_nome, R.color.ligacao_ink, linhas = 2), comMargem(R.dimen.ligacao_espaco_pequeno, 2))
      relacao?.let {
        topo.addView(texto(it, R.dimen.ligacao_texto_relacao, R.color.ligacao_ink_muted, negrito = false, linhas = 1), comMargem(R.dimen.ligacao_espaco_pequeno))
      }
    } else {
      numero?.let {
        topo.addView(texto(numeroLegivel(it), R.dimen.ligacao_texto_numero, R.color.ligacao_ink, linhas = 1), comMargem(R.dimen.ligacao_espaco_pequeno, 2))
      }
      if (avisoForaDosContatos) {
        val aviso = texto("Não está nos seus contatos", R.dimen.ligacao_texto_relacao, R.color.ligacao_ink, linhas = 2).apply {
          val h = dp(16f)
          val v = dp(6f)
          setPadding(h, v, h, v)
          background = GradientDrawable().apply {
            cornerRadius = dp(999f).toFloat()
            setColor(cor(R.color.ligacao_surface_muted))
          }
        }
        topo.addView(aviso, comMargem(R.dimen.ligacao_espaco_pequeno))
      }
    }
  }

  // ---------- peças ----------

  private enum class Estilo { CHEIO, CONTORNO, VIVA_VOZ_LIGADO }

  /** Botão grande com ícone e texto lado a lado; desabilita no primeiro toque até a tela mudar. */
  private fun botao(rotulo: String, iconeId: Int?, estilo: Estilo, corId: Int, alturaId: Int, acao: () -> Unit): View {
    val principalAlto = alturaId == R.dimen.ligacao_botao_principal
    val corTexto = when (estilo) {
      Estilo.CHEIO, Estilo.VIVA_VOZ_LIGADO -> cor(R.color.ligacao_ink_inverse)
      Estilo.CONTORNO -> cor(corId)
    }
    val forma = GradientDrawable().apply {
      cornerRadius = dp(R.dimen.ligacao_raio).toFloat()
      when (estilo) {
        Estilo.CHEIO -> setColor(cor(corId))
        Estilo.VIVA_VOZ_LIGADO -> {
          setColor(cor(R.color.ligacao_ink))
          setStroke(dp(R.dimen.ligacao_contorno), cor(R.color.ligacao_ink))
        }
        Estilo.CONTORNO -> {
          // Viva-voz desligado tem fundo branco (mockup 3a); os outros contornos são vazados.
          setColor(if (alturaId == R.dimen.ligacao_botao_viva_voz) cor(R.color.ligacao_ink_inverse) else Color.TRANSPARENT)
          setStroke(dp(R.dimen.ligacao_contorno), cor(corId))
        }
      }
    }
    val mascara = GradientDrawable().apply {
      cornerRadius = dp(R.dimen.ligacao_raio).toFloat()
      setColor(Color.WHITE)
    }
    val corToque = if (estilo == Estilo.CONTORNO) cor(corId) else Color.WHITE
    val caixa = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      background = RippleDrawable(ColorStateList.valueOf((corToque and 0x00FFFFFF) or 0x40000000), forma, mascara)
      isClickable = true
      isFocusable = true
      contentDescription = rotulo
      if (Build.VERSION.SDK_INT >= 30 && alturaId == R.dimen.ligacao_botao_viva_voz) {
        stateDescription = if (estilo == Estilo.VIVA_VOZ_LIGADO) "ligado" else "desligado"
      }
      setPadding(dp(16f), 0, dp(16f), 0)
    }
    if (iconeId != null) {
      val tamanhoIcone = when (alturaId) {
        R.dimen.ligacao_botao_principal -> R.dimen.ligacao_icone_principal
        R.dimen.ligacao_botao_viva_voz -> R.dimen.ligacao_icone_viva_voz
        else -> R.dimen.ligacao_icone_secundario
      }
      val img = ImageView(this).apply {
        setImageDrawable(tingido(iconeId, corTexto))
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      }
      caixa.addView(img, LinearLayout.LayoutParams(dp(tamanhoIcone), dp(tamanhoIcone)).apply { marginEnd = dp(14f) })
    }
    val texto = TextView(this).apply {
      text = rotulo
      setTextColor(corTexto)
      typeface = fonte(true)
      setTextSize(TypedValue.COMPLEX_UNIT_PX, tamanhoTexto(if (principalAlto) R.dimen.ligacao_texto_botao else R.dimen.ligacao_texto_botao_secundario))
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
      includeFontPadding = false
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    caixa.addView(texto, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    caixa.setOnClickListener { v ->
      seguro("tocar em $rotulo") {
        if (!v.isEnabled) return@seguro
        v.isEnabled = false
        // Se o Android falhar calado e a tela não mudar, o botão volta depois da janela de toque duplo.
        principal.postDelayed({ v.isEnabled = true }, EstadoLigacao.JANELA_MS)
        acao()
      }
    }
    caixa.layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(alturaId))
    return caixa
  }

  private fun status(texto: String) = texto(texto, R.dimen.ligacao_texto_status, R.color.ligacao_ink_muted, linhas = 1).apply {
    accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
  }

  private fun texto(valor: String, tamanhoId: Int, corId: Int, negrito: Boolean = true, linhas: Int = 2) = TextView(this).apply {
    text = valor
    setTextColor(cor(corId))
    typeface = fonte(negrito)
    setTextSize(TypedValue.COMPLEX_UNIT_PX, tamanhoTexto(tamanhoId))
    gravity = Gravity.CENTER_HORIZONTAL
    maxLines = linhas
    ellipsize = TextUtils.TruncateAt.END
    setLineSpacing(0f, 1.05f)
  }

  private fun icone(id: Int, corId: Int, tamanhoId: Int) = ImageView(this).apply {
    setImageDrawable(tingido(id, cor(corId)))
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    layoutParams = FrameLayout.LayoutParams(dp(tamanhoId), dp(tamanhoId))
  }

  private fun centro(tamanhoId: Int) = FrameLayout.LayoutParams(dp(tamanhoId), dp(tamanhoId), Gravity.CENTER)

  private fun espaco(alturaId: Int) = View(this).apply {
    layoutParams = LinearLayout.LayoutParams(1, dp(alturaId))
  }

  private fun comMargem(margemId: Int, vezes: Int = 1) =
    LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
      topMargin = dp(margemId) * vezes
    }

  private fun tingido(id: Int, cor: Int): Drawable? =
    getDrawable(id)?.mutate()?.apply { setTint(cor) }

  // ---------- janela ----------

  private fun configurarJanela() {
    // Fundo claro desde o primeiro quadro, mesmo com o aparelho no tema escuro.
    window.decorView.setBackgroundColor(cor(R.color.ligacao_surface))
  }

  /** Android 15+ desenha atrás das barras: as margens somam a área das barras do sistema. */
  private fun aplicarMargens(raiz: View) {
    val topoBase = dp(R.dimen.ligacao_margem_topo)
    val lado = dp(R.dimen.ligacao_margem_lado)
    val baixo = dp(R.dimen.ligacao_margem_base)
    raiz.setPadding(lado, topoBase, lado, baixo)
    raiz.setOnApplyWindowInsetsListener { v, insets ->
      try {
        val barras = if (Build.VERSION.SDK_INT >= 30) {
          insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
        } else {
          @Suppress("DEPRECATION")
          android.graphics.Insets.of(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
        }
        v.setPadding(lado + barras.left, topoBase + barras.top, lado + barras.right, baixo + barras.bottom)
      } catch (e: Throwable) {
        Log.w(TAG, "Falha ao aplicar as margens", e)
      }
      insets
    }
    raiz.requestApplyInsets()
  }

  /** Ícones escuros nas barras: a tela é sempre clara. */
  private fun pintarBarras(fundo: Int) {
    try {
      @Suppress("DEPRECATION")
      if (Build.VERSION.SDK_INT < 35) {
        window.statusBarColor = fundo
        window.navigationBarColor = fundo
      }
      if (Build.VERSION.SDK_INT >= 30) {
        val claras = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        window.insetsController?.setSystemBarsAppearance(claras, claras)
      } else {
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = window.decorView.systemUiVisibility or
          View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
      }
    } catch (e: Throwable) {
      Log.w(TAG, "Falha ao pintar as barras", e)
    }
  }

  // ---------- sensor de proximidade ----------

  private fun atualizarProximidade(tela: Tela, rota: Int) {
    val querApagar = visivel && (tela is Tela.Chamando || tela is Tela.EmLigacao) && rota != CallAudioState.ROUTE_SPEAKER
    if (querApagar) segurarProximidade() else soltarProximidade()
  }

  private fun segurarProximidade() {
    try {
      if (proximidade?.isHeld == true) return
      val energia = getSystemService(PowerManager::class.java) ?: return
      if (!energia.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) return
      val trava = proximidade ?: energia.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "SaposIdosos:proximidade").apply {
        setReferenceCounted(false)
      }
      proximidade = trava
      // Teto de segurança: a trava é solta antes, ao sair da ligação ou da tela.
      trava.acquire(4 * 60 * 60 * 1000L)
    } catch (e: Throwable) {
      Log.w(TAG, "Falha ao ligar o sensor de proximidade", e)
    }
  }

  private fun soltarProximidade() {
    try {
      val trava = proximidade ?: return
      // Se ainda estiver perto da orelha, a tela só acende quando afastar.
      if (trava.isHeld) trava.release(PowerManager.RELEASE_FLAG_WAIT_FOR_NO_PROXIMITY)
    } catch (e: Throwable) {
      Log.w(TAG, "Falha ao soltar o sensor de proximidade", e)
    }
  }

  // ---------- utilidades ----------

  private fun tempoDe(tela: Tela.EmLigacao): String =
    formatarTempo(if (tela.inicioMs > 0) (System.currentTimeMillis() - tela.inicioMs) / 1000 else 0)

  private fun inicialDe(nome: String): String {
    val limpo = nome.trim()
    if (limpo.isEmpty()) return "?"
    val fim = limpo.offsetByCodePoints(0, 1)
    return limpo.substring(0, fim).uppercase()
  }

  private fun numeroLegivel(numero: String): String =
    try {
      PhoneNumberUtils.formatNumber(numero, "BR") ?: numero
    } catch (e: Throwable) {
      numero
    }

  private var negrito: Typeface? = null
  private var regular: Typeface? = null

  private fun fonte(emNegrito: Boolean): Typeface {
    try {
      if (emNegrito) {
        return negrito ?: resources.getFont(R.font.atkinson_hyperlegible_bold).also { negrito = it }
      }
      return regular ?: resources.getFont(R.font.atkinson_hyperlegible_regular).also { regular = it }
    } catch (e: Throwable) {
      Log.w(TAG, "Fonte Atkinson indisponível", e)
      return if (emNegrito) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    }
  }

  private fun cor(id: Int): Int = getColor(id)

  private fun dp(id: Int): Int = resources.getDimensionPixelSize(id)

  private fun dp(valor: Float): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, valor, resources.displayMetrics).toInt()

  /**
   * Os tamanhos vêm em dp; a escala de fonte do aparelho é respeitada até 1,3×,
   * para a tela fixa continuar cabendo sem rolagem.
   */
  private fun tamanhoTexto(id: Int): Float =
    resources.getDimension(id) * resources.configuration.fontScale.coerceIn(1f, ESCALA_MAXIMA)

  /** Círculo de 180 (160 no golpe) encolhe em telas baixas para não empurrar os botões. */
  private fun tamanhoCirculo(id: Int): Int {
    val alturaDp = resources.configuration.screenHeightDp
    val fator = when {
      alturaDp in 1 until 640 -> 0.6f
      alturaDp in 640 until 740 -> 0.8f
      else -> 1f
    }
    return (resources.getDimension(id) * fator).toInt()
  }

  private inline fun seguro(oQue: String, bloco: () -> Unit) {
    try {
      bloco()
    } catch (e: Throwable) {
      Log.w(TAG, "Falha ao $oQue", e)
    }
  }

  private companion object {
    const val TAG = "SaposLigacao"
    const val ESCALA_MAXIMA = 1.3f
  }
}
