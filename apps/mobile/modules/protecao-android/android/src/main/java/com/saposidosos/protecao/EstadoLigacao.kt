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
 * Fonte única do que a tela de ligação mostra. O `SaposInCallService` escreve `tela` e `rotaAudio`;
 * a `ChamadaActivity` e as notificações leem e pedem ações por aqui.
 * Usado sempre na thread principal (callbacks do Telecom, da activity e do receiver).
 */
object EstadoLigacao {
  private const val VIVA_VOZ = "vivaVoz"

  var tela: Tela = Tela.Fechar
    set(valor) {
      if (valor == field) return
      field = valor
      feitas.clear()
      avisar()
    }

  /** `CallAudioState.ROUTE_*` atual; 0 enquanto o Android não informou. */
  var rotaAudio: Int = 0
    set(valor) {
      if (valor == field) return
      field = valor
      feitas.remove(VIVA_VOZ)
      avisar()
    }

  /** O serviço se registra aqui enquanto está vivo. */
  @Volatile var controle: ControleLigacao? = null

  /** Para onde vão os erros (o serviço liga no `Log.w`); fora do Android fica mudo. */
  var aoErro: (String, Throwable) -> Unit = { _, _ -> }

  private val ouvintes = CopyOnWriteArrayList<() -> Unit>()

  // Ações já pedidas no estado atual: toque duplo (ou tela + notificação) age uma vez só.
  private val feitas = mutableSetOf<String>()

  /** Devolve a função que cancela a observação. */
  fun observar(ouvinte: () -> Unit): () -> Unit {
    ouvintes.add(ouvinte)
    return { ouvintes.remove(ouvinte) }
  }

  fun atender() = umaVez("atender") { it.atender() }
  fun recusar() = umaVez("recusar") { it.recusar() }
  fun desligar() = umaVez("desligar") { it.desligar() }
  fun alternarVivaVoz() = umaVez(VIVA_VOZ) { it.alternarVivaVoz() }

  /** Volta ao estado inicial (testes). */
  fun reiniciar() {
    ouvintes.clear()
    feitas.clear()
    controle = null
    aoErro = { _, _ -> }
    tela = Tela.Fechar
    rotaAudio = 0
  }

  private fun umaVez(acao: String, bloco: (ControleLigacao) -> Unit) {
    try {
      val c = controle ?: return // sem serviço, não marca: a próxima tentativa pode agir
      if (!feitas.add(acao)) return
      try {
        bloco(c)
      } catch (e: Exception) {
        feitas.remove(acao) // falhou: deixa tentar de novo
        aoErro("Falha ao $acao", e)
      }
    } catch (e: Exception) {
      aoErro("Falha ao pedir $acao", e)
    }
  }

  private fun avisar() {
    for (ouvinte in ouvintes) {
      try {
        ouvinte()
      } catch (e: Exception) {
        aoErro("Ouvinte da ligação falhou", e)
      }
    }
  }
}
