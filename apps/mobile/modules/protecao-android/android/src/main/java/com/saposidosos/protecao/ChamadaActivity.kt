package com.saposidosos.protecao

import android.app.Activity
import android.content.Context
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
import android.text.TextPaint
import android.text.TextUtils
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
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
  /** Esta instância está somada em `EstadoLigacao.telasVisiveis`. */
  private var contada = false
  private var proximidade: PowerManager.WakeLock? = null
  private var textoTempo: TextView? = null
  private var raizAtual: Raiz? = null

  private val relogio = object : Runnable {
    override fun run() = seguro("atualizar o tempo") {
      val tela = EstadoLigacao.tela
      val texto = textoTempo
      if (!visivel || tela !is Tela.EmLigacao || texto == null) return@seguro
      texto.text = tempoDe(tela)
      // Próximo tique na virada do segundo, para o tempo não andar "atrasado".
      val decorrido = if (tela.inicioMs > 0) System.currentTimeMillis() - tela.inicioMs else 0L
      principal.postDelayed(this, 1000L - (decorrido.coerceAtLeast(0L) % 1000L))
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
    seguro("rebaixar a notificação de toque") {
      if (!contada) {
        EstadoLigacao.telasVisiveis++
        contada = true
      }
      // A tela está à vista: a notificação de toque sai do canal de pop-up (fica a silenciosa, com os botões).
      val tela = EstadoLigacao.tela
      if (tela is Tela.Tocando || tela is Tela.Golpe || tela is Tela.Resumo) {
        NotificacaoLigacao.mostrar(this, tela, TipoNotificacao.TOQUE_SILENCIOSO)
      }
    }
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
    seguro("devolver a notificação de toque") {
      if (contada) {
        EstadoLigacao.telasVisiveis = (EstadoLigacao.telasVisiveis - 1).coerceAtLeast(0)
        contada = false
      }
      // Saiu da frente ainda tocando (Home, ou a tela apagou): volta a de alta importância, para achar a ligação.
      val tela = EstadoLigacao.tela
      val acordado = getSystemService(PowerManager::class.java)?.isInteractive ?: true
      val tipo = aoSairDaTela(tela, acordado)
      if (!EstadoLigacao.telaVisivel && tipo != null) NotificacaoLigacao.mostrar(this, tela, tipo)
    }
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
        is Tela.Tocando, is Tela.Golpe, is Tela.Resumo -> Unit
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
    // Textos em cima e botões embaixo (o `margin-top: auto` do mockup); os botões são medidos primeiro.
    val raiz = Raiz(this).apply { setBackgroundColor(fundo) }
    raizAtual = raiz
    val topo: LinearLayout = raiz.topo
    val base: LinearLayout = raiz.base

    when (tela) {
      is Tela.Tocando -> desenharTocando(tela, topo, base)
      is Tela.Golpe -> desenharGolpe(tela, topo, base)
      is Tela.Resumo -> desenharResumo(tela, topo, base)
      is Tela.Chamando -> desenharLigacao("Chamando…", tela.nome, tela.relacao, tela.numero, null, rota, topo, base)
      is Tela.EmLigacao -> desenharLigacao("Em ligação com", tela.nome, tela.relacao, tela.numero, tela, rota, topo, base)
      Tela.Fechar -> return
    }

    aplicarMargens(raiz)
    setContentView(raiz)
    pintarBarras(fundo)
    manterTelaAcesa(tela is Tela.Tocando || tela is Tela.Golpe || tela is Tela.Resumo)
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

  /** A assistente atendeu antes: o resumo dela (ou o aviso de cuidado), com Atender e Recusar. */
  private fun desenharResumo(tela: Tela.Resumo, topo: LinearLayout, base: LinearLayout) {
    topo.addView(status("Estão ligando para você"))
    val circulo = Circulo(this, R.dimen.ligacao_circulo_golpe).apply {
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(cor(if (tela.cuidado) R.color.ligacao_sos else R.color.ligacao_fn_ligar))
      }
      setIcone(icone(if (tela.cuidado) R.drawable.ic_ligacao_alerta else R.drawable.ic_ligacao_telefone, R.color.ligacao_ink_inverse))
    }
    adicionarCirculo(topo, circulo)
    topo.addView(
      texto(tituloResumo(tela), R.dimen.ligacao_texto_titulo, if (tela.cuidado) R.color.ligacao_sos_ink else R.color.ligacao_ink, linhas = 2),
      comMargem(R.dimen.ligacao_espaco_pequeno),
    )
    topo.addView(
      secundario(texto(textoResumo(tela), R.dimen.ligacao_texto_descricao, R.color.ligacao_ink, linhas = 4)),
      comMargem(R.dimen.ligacao_espaco),
    )
    // Com a frase da assistente e cuidado, o lembrete vem embaixo dela.
    if (tela.cuidado && tela.frase != null) {
      topo.addView(
        secundario(texto(TEXTO_CUIDADO, R.dimen.ligacao_texto_relacao, R.color.ligacao_sos_ink, linhas = 2)),
        comMargem(R.dimen.ligacao_espaco),
      )
    }
    topo.addView(
      secundario(texto(tela.numero?.let { numeroLegivel(it) } ?: NUMERO_ESCONDIDO, R.dimen.ligacao_texto_relacao, R.color.ligacao_ink_muted, negrito = false, linhas = 1)),
      comMargem(R.dimen.ligacao_espaco),
    )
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
  }

  private fun desenharGolpe(tela: Tela.Golpe, topo: LinearLayout, base: LinearLayout) {
    topo.addView(status("Estão ligando para você"))
    val circulo = Circulo(this, R.dimen.ligacao_circulo_golpe).apply {
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(cor(R.color.ligacao_sos))
      }
      setIcone(icone(R.drawable.ic_ligacao_alerta, R.color.ligacao_ink_inverse))
    }
    adicionarCirculo(topo, circulo)
    topo.addView(
      texto("Cuidado!", R.dimen.ligacao_texto_titulo, R.color.ligacao_sos_ink, linhas = 1),
      comMargem(R.dimen.ligacao_espaco_pequeno),
    )
    topo.addView(
      secundario(texto(textoGolpe(tela.tipo), R.dimen.ligacao_texto_descricao, R.color.ligacao_ink, linhas = 3)),
      comMargem(R.dimen.ligacao_espaco),
    )
    topo.addView(
      secundario(texto(tela.numero?.let { numeroLegivel(it) } ?: NUMERO_ESCONDIDO, R.dimen.ligacao_texto_relacao, R.color.ligacao_ink_muted, negrito = false, linhas = 1)),
      comMargem(R.dimen.ligacao_espaco),
    )
    base.addView(
      botao("Não atender", R.drawable.ic_ligacao_x, Estilo.CHEIO, R.color.ligacao_sos, R.dimen.ligacao_botao_principal) {
        EstadoLigacao.recusar()
      },
    )
    base.addView(espaco(R.dimen.ligacao_espaco_botoes))
    base.addView(
      botao("Atender mesmo assim", null, Estilo.CONTORNO, R.color.ligacao_ink, R.dimen.ligacao_botao_secundario, R.dimen.ligacao_texto_botao_golpe) {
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
        topo.addView(secundario(texto(textoEsperando(it), R.dimen.ligacao_texto_relacao, R.color.ligacao_ink, linhas = 2)), comMargem(R.dimen.ligacao_espaco))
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
    val circulo = Circulo(this, R.dimen.ligacao_avatar)
    if (nome != null) {
      circulo.background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(cor(R.color.ligacao_fn_mensagens))
      }
      circulo.setInicial(texto(inicialDe(nome), R.dimen.ligacao_texto_inicial, R.color.ligacao_ink_inverse, linhas = 1))
    } else {
      circulo.background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setStroke(dp(R.dimen.ligacao_contorno), cor(R.color.ligacao_ink))
      }
      circulo.setIcone(icone(R.drawable.ic_ligacao_pessoa, R.color.ligacao_ink))
    }
    adicionarCirculo(topo, circulo)

    if (nome != null) {
      val textoNome = texto(nome, R.dimen.ligacao_texto_nome, R.color.ligacao_ink, linhas = 2)
      raizAtual?.nome = textoNome
      topo.addView(textoNome, comMargem(R.dimen.ligacao_espaco_pequeno, 2))
      relacao?.let {
        topo.addView(secundario(texto(it, R.dimen.ligacao_texto_relacao, R.color.ligacao_ink_muted, negrito = false, linhas = 1)), comMargem(R.dimen.ligacao_espaco_pequeno))
      }
    } else {
      val exibido = numero?.let { numeroLegivel(it) } ?: NUMERO_ESCONDIDO
      topo.addView(secundario(texto(exibido, R.dimen.ligacao_texto_numero, R.color.ligacao_ink, linhas = 1)), comMargem(R.dimen.ligacao_espaco_pequeno, 2))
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
  private fun botao(
    rotulo: String,
    iconeId: Int?,
    estilo: Estilo,
    corId: Int,
    alturaId: Int,
    textoId: Int? = null,
    acao: () -> Unit,
  ): View {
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
    val tamanhoId = textoId ?: if (principalAlto) R.dimen.ligacao_texto_botao else R.dimen.ligacao_texto_botao_secundario
    val texto = TextoQueEncolhe(this, tamanhoTexto(tamanhoId), tamanhoMinimo(), duasLinhas = false).apply {
      text = rotulo
      setTextColor(corTexto)
      typeface = fonte(true)
      includeFontPadding = false
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    caixa.addView(texto, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    caixa.setOnClickListener { v ->
      seguro("tocar em $rotulo") {
        if (!v.isEnabled) return@seguro
        v.isEnabled = false
        v.alpha = OPACIDADE_DESABILITADO // retorno leve de que o toque foi recebido
        // Se o Android falhar calado e a tela não mudar, o botão volta depois da janela de toque duplo.
        principal.postDelayed({
          v.isEnabled = true
          v.alpha = 1f
        }, EstadoLigacao.JANELA_MS)
        acao()
      }
    }
    caixa.layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(alturaId))
    return caixa
  }

  /** Status: encolhe até o mínimo para caber numa linha; se nem assim couber, usa duas. */
  private fun status(valor: String) =
    TextoQueEncolhe(this, tamanhoTexto(R.dimen.ligacao_texto_status), tamanhoMinimo(), duasLinhas = true).apply {
      text = valor
      setTextColor(cor(R.color.ligacao_ink_muted))
      typeface = fonte(true)
      gravity = Gravity.CENTER_HORIZONTAL
      accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
      layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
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

  private fun icone(id: Int, corId: Int) = ImageView(this).apply {
    setImageDrawable(tingido(id, cor(corId)))
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  /** Marca um texto secundário: ele encolhe (até 18) quando a tela não tem altura para tudo. */
  private fun secundario(t: TextView): TextView {
    raizAtual?.secundario(t)
    return t
  }

  private fun adicionarCirculo(coluna: LinearLayout, circulo: Circulo) {
    val lado = dp(circulo.maximoId)
    coluna.addView(circulo, LinearLayout.LayoutParams(lado, lado).apply { topMargin = dp(R.dimen.ligacao_espaco) * 2 })
    raizAtual?.circulo = circulo
  }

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

  /** Enquanto toca, a tela não apaga sozinha por tempo (o botão liga/desliga ainda apaga). */
  private fun manterTelaAcesa(manter: Boolean) {
    try {
      if (manter) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    } catch (e: Throwable) {
      Log.w(TAG, "Falha ao manter a tela acesa", e)
    }
  }

  private fun configurarJanela() {
    // Fundo claro desde o primeiro quadro, mesmo com o aparelho no tema escuro.
    window.decorView.setBackgroundColor(cor(R.color.ligacao_surface))
    try {
      // Nenhum modo escuro forçado (ex.: Samsung) pode escurecer a tela.
      window.decorView.isForceDarkAllowed = false
    } catch (e: Throwable) {
      Log.w(TAG, "Falha ao travar o tema claro", e)
    }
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

  /** Mínimo dos textos que encolhem (rótulos e status): 20, com a mesma escala dos outros textos. */
  private fun tamanhoMinimo(): Float = tamanhoTexto(R.dimen.ligacao_texto_minimo)

  // ---------- views de medida ----------

  /**
   * Raiz da tela: `topo` (textos e círculo) e `base` (botões). Os botões são medidos primeiro e
   * ficam sempre com a altura inteira; o topo fica com o resto. Quando falta espaço, `orcamento`
   * decide: o círculo encolhe ou some, o nome vai para uma linha e os secundários encolhem até 18.
   * Se nem assim couber, o topo é que é cortado embaixo, nunca os botões.
   */
  private inner class Raiz(context: Context) : LinearLayout(context) {
    val topo = LinearLayout(context).apply {
      orientation = VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
    }
    val base = LinearLayout(context).apply {
      orientation = VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
    }
    var circulo: Circulo? = null
    var nome: TextView? = null
    private val secundarios = mutableListOf<Pair<TextView, Float>>()

    init {
      orientation = VERTICAL
      // Peso só no topo: o LinearLayout mede a base primeiro e dá ao topo o que sobrar (nunca negativo).
      addView(topo, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
      addView(base, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    }

    fun secundario(t: TextView) {
      secundarios += t to t.textSize
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
      if (MeasureSpec.getMode(heightMeasureSpec) == MeasureSpec.UNSPECIFIED) {
        super.onMeasure(widthMeasureSpec, heightMeasureSpec)
        return
      }
      val larguraUtil = (MeasureSpec.getSize(widthMeasureSpec) - paddingLeft - paddingRight).coerceAtLeast(0)
      val alturaUtil = MeasureSpec.getSize(heightMeasureSpec) - paddingTop - paddingBottom
      val largura = MeasureSpec.makeMeasureSpec(larguraUtil, MeasureSpec.EXACTLY)
      val solta = MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)

      // 0) Ponto de partida: textos no tamanho normal e círculo fora da conta. Só mexe no que mudou
      //    e nos campos do LayoutParams (sem setLayoutParams), para não pedir outro layout à toa.
      val c = circulo
      val lpCirculo = c?.layoutParams as LayoutParams?
      lpCirculo?.apply {
        width = 0
        height = 0
        topMargin = 0
      }
      nome?.let { linhas(it, LINHAS_NOME) }
      secundarios.forEach { (t, normal) -> tamanho(t, normal) }

      // 1) Botões primeiro: a medida deles nunca é reduzida.
      base.measure(largura, solta)
      val alturaBotoes = base.measuredHeight
      // 2) Textos sem o círculo; o nome em uma linha só é medido se faltar espaço.
      topo.measure(largura, solta)
      val alturaTextos = topo.measuredHeight
      val alturaTopo = alturaUtil - alturaBotoes
      val n = nome
      val alturaNomeUmaLinha = if (alturaTextos > alturaTopo && n != null) {
        linhas(n, 1)
        topo.measure(largura, solta)
        topo.measuredHeight
      } else {
        alturaTextos
      }
      val margem = dp(R.dimen.ligacao_espaco) * 2
      val decisao = orcamento(
        alturaUtil = alturaUtil,
        alturaBotoes = alturaBotoes,
        alturaTextos = alturaTextos,
        alturaTextosNomeUmaLinha = alturaNomeUmaLinha,
        secundarios = secundarios.map { (t, normal) -> Secundario(t.measuredHeight, normal) },
        tamanhoMinimo = tamanhoTexto(R.dimen.ligacao_texto_secundario_minimo),
        circuloMaximo = if (c != null) minOf(dp(c.maximoId), larguraUtil) else 0,
        circuloMinimo = dp(R.dimen.ligacao_circulo_minimo),
        margemCirculo = margem,
      )

      // 3) Aplica as decisões e mede de verdade (o peso dá ao topo só o que sobrou dos botões).
      n?.let { linhas(it, if (decisao.nomeEmUmaLinha) 1 else LINHAS_NOME) }
      decisao.tetoSecundarios?.let { teto ->
        secundarios.forEach { (t, normal) -> tamanho(t, minOf(normal, teto)) }
      }
      val lado = decisao.ladoCirculo
      if (c != null && lpCirculo != null && lado != null) {
        lpCirculo.width = lado
        lpCirculo.height = lado
        lpCirculo.topMargin = margem
        c.ajustarConteudo(lado)
      }
      super.onMeasure(widthMeasureSpec, heightMeasureSpec)
    }

    private fun linhas(t: TextView, quantas: Int) {
      if (t.maxLines != quantas) t.maxLines = quantas
    }

    private fun tamanho(t: TextView, px: Float) {
      if (t.textSize != px) t.setTextSize(TypedValue.COMPLEX_UNIT_PX, px)
    }
  }

  /** Círculo do avatar ou do alerta; a inicial e o ícone acompanham o tamanho dele. */
  private inner class Circulo(context: Context, val maximoId: Int) : FrameLayout(context) {
    private var inicial: TextView? = null
    private var icone: View? = null

    init {
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    }

    fun setInicial(t: TextView) {
      inicial = t
      addView(t, LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
    }

    fun setIcone(v: View) {
      icone = v
      val lado = dp(R.dimen.ligacao_icone_circulo)
      addView(v, LayoutParams(lado, lado, Gravity.CENTER))
    }

    /** Mantém a proporção do mockup (inicial 80 e ícone 84 num círculo de 180/160). */
    fun ajustarConteudo(lado: Int) {
      val proporcao = lado.toFloat() / dp(maximoId)
      inicial?.let {
        val alvo = tamanhoTexto(R.dimen.ligacao_texto_inicial) * proporcao
        if (it.textSize != alvo) it.setTextSize(TypedValue.COMPLEX_UNIT_PX, alvo)
      }
      icone?.let {
        val lp = it.layoutParams as LayoutParams
        val alvo = (dp(R.dimen.ligacao_icone_circulo) * proporcao).toInt()
        lp.width = alvo
        lp.height = alvo
      }
    }
  }

  /**
   * Texto que encolhe até `minimo` para caber numa linha (mesmo efeito do autosize uniforme do
   * Android, mas funciona com largura `wrap_content`, ao lado do ícone). Com `duasLinhas`, se nem
   * no mínimo couber, volta ao tamanho normal em até duas linhas.
   */
  private class TextoQueEncolhe(
    context: Context,
    private val maximo: Float,
    private val minimo: Float,
    private val duasLinhas: Boolean,
  ) : TextView(context) {
    private val medidor = TextPaint()

    init {
      setTextSize(TypedValue.COMPLEX_UNIT_PX, maximo)
      maxLines = if (duasLinhas) 2 else 1
      if (!duasLinhas) isSingleLine = true
      ellipsize = TextUtils.TruncateAt.END
      includeFontPadding = false
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
      if (MeasureSpec.getMode(widthMeasureSpec) != MeasureSpec.UNSPECIFIED) {
        val largura = (MeasureSpec.getSize(widthMeasureSpec) - totalPaddingLeft - totalPaddingRight).toFloat()
        medidor.set(paint)
        val texto = text?.toString() ?: ""
        val medir = { t: Float -> medidor.textSize = t; medidor.measureText(texto) }
        var alvo = tamanhoQueCabe(maximo, minimo, PASSO_PX * resources.displayMetrics.density, largura, medir)
        if (duasLinhas && medir(alvo) > largura) alvo = maximo // nem no mínimo cabe: duas linhas no tamanho normal
        if (textSize != alvo) setTextSize(TypedValue.COMPLEX_UNIT_PX, alvo)
      }
      super.onMeasure(widthMeasureSpec, heightMeasureSpec)
    }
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
    const val OPACIDADE_DESABILITADO = 0.6f
    const val PASSO_PX = 1f // passo de 1dp ao encolher um texto
    const val LINHAS_NOME = 2
    // Copy para a usuária conferir: ligação sem número e sem contato.
    const val NUMERO_ESCONDIDO = "Número escondido"
  }
}
