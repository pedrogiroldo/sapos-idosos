package com.saposidosos.protecao

import java.util.concurrent.CopyOnWriteArrayList

/** O que o serviço de ligação sabe fazer com a ligação em foco. */
interface ControleLigacao {
  fun atender()
  fun recusar()
  fun desligar()
  fun alternarVivaVoz()
}

/**
 * Fonte única do que a tela de ligação mostra. O `ServicoChamadas` escreve `tela` e `rotaAudio`;
 * a `ChamadaActivity` e as notificações leem e pedem ações por aqui.
 * Usado sempre na thread principal (callbacks do Telecom, da activity e do receiver).
 */
object EstadoLigacao {
  /** Toque repetido da mesma ação dentro desta janela é ignorado. */
  const val JANELA_MS = 1500L

  // Mesmo valor de CallAudioState.ROUTE_EARPIECE (fone do ouvido), a rota sem ligação.
  private const val ROTA_FONE = 1

  var tela: Tela = Tela.Fechar
    set(valor) {
      if (valor == field) return
      // Outra tela ou outra ligação: o primeiro toque nela nunca pode cair na janela da anterior.
      if (chaveDe(valor) != chaveDe(field)) ultimaVez.clear()
      field = valor
      if (valor == Tela.Fechar) rotaAudio = ROTA_FONE
      avisar()
    }

  /** `CallAudioState.ROUTE_*` atual; volta ao fone do ouvido quando a ligação fecha. */
  var rotaAudio: Int = ROTA_FONE
    set(valor) {
      if (valor == field) return
      field = valor
      avisar()
    }

  /**
   * A `ChamadaActivity` está à vista (entre onStart e onStop). Com ela visível, a notificação de toque vai para o
   * canal silencioso: senão o Android a mostraria como pop-up por cima da própria tela.
   * Contagem, não booleano: a instância que fecha pode parar depois de a nova já ter aparecido.
   */
  var telasVisiveis: Int = 0
  val telaVisivel: Boolean get() = telasVisiveis > 0

  /** Relógio monotônico em ms (injetável nos testes). */
  var agora: () -> Long = { System.nanoTime() / 1_000_000 }

  /** O serviço se registra aqui enquanto está vivo. */
  @Volatile var controle: ControleLigacao? = null

  /** Para onde vão os erros (o serviço liga no `Log.w`); fora do Android fica mudo. */
  var aoErro: (String, Throwable) -> Unit = { _, _ -> }

  private val ouvintes = CopyOnWriteArrayList<() -> Unit>()

  // Quando cada ação rodou pela última vez: toque duplo (ou tela + notificação) age uma vez só, mas uma
  // falha silenciosa do Android não deixa o botão morto — passada a janela, ele volta a funcionar.
  private val ultimaVez = mutableMapOf<String, Long>()

  /** Devolve a função que cancela a observação. */
  fun observar(ouvinte: () -> Unit): () -> Unit {
    ouvintes.add(ouvinte)
    return { ouvintes.remove(ouvinte) }
  }

  fun atender() = umaVez("atender") { it.atender() }
  fun recusar() = umaVez("recusar") { it.recusar() }
  fun desligar() = umaVez("desligar") { it.desligar() }
  fun alternarVivaVoz() = umaVez("vivaVoz") { it.alternarVivaVoz() }

  /** Volta ao estado inicial (testes). */
  fun reiniciar() {
    ouvintes.clear()
    ultimaVez.clear()
    controle = null
    telasVisiveis = 0
    aoErro = { _, _ -> }
    agora = { System.nanoTime() / 1_000_000 }
    tela = Tela.Fechar
    rotaAudio = ROTA_FONE
  }

  private fun umaVez(acao: String, bloco: (ControleLigacao) -> Unit) {
    try {
      val c = controle ?: return // sem serviço, não marca: a próxima tentativa pode agir
      val instante = agora()
      val anterior = ultimaVez[acao]
      if (anterior != null && instante - anterior < JANELA_MS) return
      ultimaVez[acao] = instante
      try {
        bloco(c)
      } catch (e: Throwable) {
        ultimaVez.remove(acao) // falhou: deixa tentar de novo
        aoErro("Falha ao $acao", e)
      }
    } catch (e: Throwable) {
      aoErro("Falha ao pedir $acao", e)
    }
  }

  /** Tipo da tela + quem está na ligação; muda só quando é outra tela ou outra ligação. */
  private fun chaveDe(t: Tela): String = when (t) {
    is Tela.Tocando -> "tocando|${t.numero}|${t.nome}"
    is Tela.Golpe -> "golpe|${t.numero}"
    is Tela.Resumo -> "resumo|${t.numero}|${t.cuidado}|${t.frase}"
    is Tela.Chamando -> "chamando|${t.numero}|${t.nome}"
    is Tela.EmLigacao -> "emLigacao|${t.numero}|${t.nome}|${t.inicioMs}"
    Tela.Fechar -> "fechar"
  }

  private fun avisar() {
    for (ouvinte in ouvintes) {
      try {
        ouvinte()
      } catch (e: Throwable) {
        aoErro("Ouvinte da ligação falhou", e)
      }
    }
  }
}
