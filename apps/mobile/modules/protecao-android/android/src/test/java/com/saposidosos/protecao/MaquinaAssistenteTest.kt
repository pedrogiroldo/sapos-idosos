package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MaquinaAssistenteTest {
  private val frase = "Ana, da clínica, quer confirmar sua consulta."
  private val numero = "+5511900000001"

  private fun emPedindo(teste: Boolean = false) = MaquinaAssistente(teste).also {
    it.receber(Evento.ChegouDesconhecida(numero))
  }

  private fun emAguardando(teste: Boolean = false) = emPedindo(teste).also {
    it.receber(Evento.ApiAceitou("c1"))
  }

  private fun emConversando() = emAguardando().also {
    it.receber(Evento.ChegouLigacaoAssistente)
    it.receber(Evento.Mesclou)
  }

  private fun emTocando() = emConversando().also {
    it.receber(Evento.ChegouDecisao(TipoDecisao.LEGITIMO, frase))
  }

  // OCIOSA
  @Test fun ociosaDesconhecidaPedeAssistente() {
    val m = MaquinaAssistente(false)
    assertEquals(listOf<Comando>(Comando.PedirAssistente(numero)), m.receber(Evento.ChegouDesconhecida(numero)))
    assertEquals(Estado.PEDINDO, m.estado)
  }

  @Test fun ociosaLigacaoDaAssistenteERecusada() {
    val m = MaquinaAssistente(false)
    assertEquals(listOf<Comando>(Comando.RecusarAssistente), m.receber(Evento.ChegouLigacaoAssistente))
    assertEquals(Estado.OCIOSA, m.estado)
  }

  // PEDINDO
  @Test fun pedindoApiAceitouAtendeMudo() {
    val m = emPedindo()
    assertEquals(listOf<Comando>(Comando.AtenderPrimeira), m.receber(Evento.ApiAceitou("c1")))
    assertEquals(Estado.AGUARDANDO_ASSISTENTE, m.estado)
  }

  @Test fun apiRecusouTocaNormal() {
    val m = emPedindo()
    assertEquals(listOf(Comando.Tocar, Comando.MostrarCuidado), m.receber(Evento.ApiFalhou))
    assertEquals(Estado.OCIOSA, m.estado)
  }

  @Test fun pedindoTempoEsgotouTocaComCuidado() {
    val m = emPedindo()
    assertEquals(listOf(Comando.Tocar, Comando.MostrarCuidado), m.receber(Evento.TempoEsgotou))
    assertEquals(Estado.OCIOSA, m.estado)
  }

  // AGUARDANDO_ASSISTENTE
  @Test fun aguardandoLigacaoDaAssistenteAtendeEJunta() {
    val m = emAguardando()
    assertEquals(
      listOf(Comando.AtenderAssistente, Comando.Juntar),
      m.receber(Evento.ChegouLigacaoAssistente),
    )
    assertEquals(Estado.AGUARDANDO_ASSISTENTE, m.estado)
  }

  @Test fun contaDeTesteApertaTeclaESoJuntaQuandoConecta() {
    val m = emAguardando(teste = true)
    assertEquals(
      listOf(Comando.AtenderAssistente, Comando.ApertarTecla),
      m.receber(Evento.ChegouLigacaoAssistente),
    )
    assertEquals(listOf<Comando>(Comando.Juntar), m.receber(Evento.AssistenteConectou))
    assertEquals(Estado.AGUARDANDO_ASSISTENTE, m.estado)
  }

  @Test fun assistenteConectouSemContaDeTesteNaoFazNada() {
    val m = emAguardando()
    assertEquals(emptyList<Comando>(), m.receber(Evento.AssistenteConectou))
    assertEquals(Estado.AGUARDANDO_ASSISTENTE, m.estado)
  }

  @Test fun aguardandoMesclouAvisaEConversa() {
    val m = emAguardando()
    assertEquals(listOf<Comando>(Comando.AvisarMesclada), m.receber(Evento.Mesclou))
    assertEquals(Estado.CONVERSANDO, m.estado)
  }

  private val falhaAguardando = listOf(
    Comando.DesligarAssistente,
    Comando.AbrirMicrofone,
    Comando.Tocar,
    Comando.MostrarCuidado,
    Comando.AvisarResultado(Resultado.FALHOU),
  )

  @Test fun aguardandoNaoMesclouTocaComCuidado() {
    val m = emAguardando()
    assertEquals(falhaAguardando, m.receber(Evento.NaoMesclou))
    assertEquals(Estado.OCIOSA, m.estado)
  }

  @Test fun aguardandoTempoEsgotouTocaComCuidado() {
    val m = emAguardando()
    assertEquals(falhaAguardando, m.receber(Evento.TempoEsgotou))
    assertEquals(Estado.OCIOSA, m.estado)
  }

  @Test fun aguardandoConsultaFalhouTocaComCuidado() {
    val m = emAguardando()
    assertEquals(falhaAguardando, m.receber(Evento.ConsultaFalhou))
    assertEquals(Estado.OCIOSA, m.estado)
  }

  // CONVERSANDO
  @Test fun decisaoLegitimoTocaResumo() {
    val m = emConversando()
    assertEquals(
      listOf(Comando.Tocar, Comando.MostrarResumo(frase, false)),
      m.receber(Evento.ChegouDecisao(TipoDecisao.LEGITIMO, frase)),
    )
    assertEquals(Estado.TOCANDO_RESUMO, m.estado)
  }

  @Test fun decisaoSemCertezaTocaResumoComCuidado() {
    val m = emConversando()
    assertEquals(
      listOf(Comando.Tocar, Comando.MostrarResumo(frase, true)),
      m.receber(Evento.ChegouDecisao(TipoDecisao.SEM_CERTEZA, frase)),
    )
    assertEquals(Estado.TOCANDO_RESUMO, m.estado)
  }

  @Test fun decisaoGolpeRegistraEDesliga() {
    val m = emConversando()
    assertEquals(
      listOf(Comando.Registrar("golpe_barrado", numero, frase), Comando.DesligarTudo(4000)),
      m.receber(Evento.ChegouDecisao(TipoDecisao.GOLPE, frase)),
    )
    assertEquals(Estado.OCIOSA, m.estado)
  }

  @Test fun conversandoTempoEsgotouTocaComCuidado() {
    val m = emConversando()
    assertEquals(
      listOf(Comando.Tocar, Comando.MostrarResumo("Não deu para saber quem é.", true)),
      m.receber(Evento.TempoEsgotou),
    )
    assertEquals(Estado.TOCANDO_RESUMO, m.estado)
  }

  @Test fun consultaFalhandoTocaComCuidado() {
    val m = emConversando()
    val comandos = m.receber(Evento.ConsultaFalhou)
    assertTrue(Comando.Tocar in comandos)
    assertTrue(comandos.any { it is Comando.MostrarResumo && it.cuidado })
    assertTrue(comandos.none { it is Comando.DesligarTudo })
    assertEquals(Estado.TOCANDO_RESUMO, m.estado)
  }

  // TOCANDO_RESUMO
  @Test fun idosoAtendeuVaiParaComIdoso() {
    val m = emTocando()
    assertEquals(
      listOf(
        Comando.PararToque,
        Comando.AbrirMicrofone,
        Comando.DesligarAssistente,
        Comando.AvisarResultado(Resultado.ATENDEU),
        Comando.Registrar("ligacao_aprovada", numero, frase),
      ),
      m.receber(Evento.IdosoAtendeu),
    )
    assertEquals(Estado.COM_IDOSO, m.estado)
  }

  @Test fun idosoRecusouDesligaTudo() {
    val m = emTocando()
    assertEquals(
      listOf(Comando.PararToque, Comando.AvisarResultado(Resultado.RECUSOU), Comando.DesligarTudo(4000)),
      m.receber(Evento.IdosoRecusou),
    )
    assertEquals(Estado.OCIOSA, m.estado)
  }

  @Test fun tocandoTempoEsgotouTrataComoRecusa() {
    val m = emTocando()
    assertEquals(
      listOf(Comando.PararToque, Comando.AvisarResultado(Resultado.RECUSOU), Comando.DesligarTudo(4000)),
      m.receber(Evento.TempoEsgotou),
    )
    assertEquals(Estado.OCIOSA, m.estado)
  }

  // QuemLigouDesligou
  @Test fun quemLigouDesligouEmAguardandoDesiste() {
    val m = emAguardando()
    assertEquals(
      listOf(
        Comando.PararToque,
        Comando.DesligarTudo(0),
        Comando.AvisarResultado(Resultado.DESISTIU),
        Comando.Registrar("desistiu", numero, null),
      ),
      m.receber(Evento.QuemLigouDesligou),
    )
    assertEquals(Estado.OCIOSA, m.estado)
  }

  @Test fun quemLigouDesligouEmPedindoNaoAvisaResultado() {
    val m = emPedindo()
    assertEquals(
      listOf(Comando.PararToque, Comando.DesligarTudo(0), Comando.Registrar("desistiu", numero, null)),
      m.receber(Evento.QuemLigouDesligou),
    )
    assertEquals(Estado.OCIOSA, m.estado)
  }

  @Test fun quemLigouDesligouEmConversandoETocandoDesiste() {
    val esperado = listOf(
      Comando.PararToque,
      Comando.DesligarTudo(0),
      Comando.AvisarResultado(Resultado.DESISTIU),
      Comando.Registrar("desistiu", numero, null),
    )
    for (m in listOf(emConversando(), emTocando())) {
      assertEquals(esperado, m.receber(Evento.QuemLigouDesligou))
      assertEquals(Estado.OCIOSA, m.estado)
    }
  }

  @Test fun outraLigacaoERecusadaSemMudarEstado() {
    val maquinas = listOf(emPedindo(), emAguardando(), emConversando(), emTocando())
    for (m in maquinas) {
      val antes = m.estado
      assertEquals(listOf<Comando>(Comando.RecusarOutra), m.receber(Evento.ChegouOutraLigacao))
      assertEquals(antes, m.estado)
    }
  }

  @Test fun segundaLigacaoDuranteFluxoERecusada() {
    val m = emConversando()
    assertEquals(listOf<Comando>(Comando.RecusarOutra), m.receber(Evento.ChegouOutraLigacao))
    assertEquals(Estado.CONVERSANDO, m.estado)
  }

  // COM_IDOSO
  @Test fun comIdosoQuemLigouDesligouVoltaOciosa() {
    val m = emTocando().also { it.receber(Evento.IdosoAtendeu) }
    assertEquals(emptyList<Comando>(), m.receber(Evento.QuemLigouDesligou))
    assertEquals(Estado.OCIOSA, m.estado)
  }

  // Outros
  @Test fun ligacaoDaAssistenteForaDeHoraERecusada() {
    val m = MaquinaAssistente(false)
    m.receber(Evento.ChegouDesconhecida(numero))
    m.receber(Evento.ApiAceitou("c1"))
    m.receber(Evento.QuemLigouDesligou)
    assertEquals(listOf<Comando>(Comando.RecusarAssistente), m.receber(Evento.ChegouLigacaoAssistente))
  }

  @Test fun eventoNaoListadoDevolveListaVazia() {
    val m = MaquinaAssistente(false)
    assertEquals(emptyList<Comando>(), m.receber(Evento.Mesclou))
    assertEquals(Estado.OCIOSA, m.estado)
  }

  @Test fun voltarParaOciosaLimpaDadosDaChamada() {
    val m = emConversando()
    m.receber(Evento.ChegouDecisao(TipoDecisao.GOLPE, frase))
    assertEquals(Estado.OCIOSA, m.estado)
    m.receber(Evento.ChegouDesconhecida(null))
    val comandos = m.receber(Evento.QuemLigouDesligou)
    assertTrue(Comando.Registrar("desistiu", null, null) in comandos)
    assertTrue(comandos.none { it is Comando.AvisarResultado })
  }

  @Test fun ligacaoDaAssistenteEmConversandoTocandoEComIdosoERecusada() {
    val maquinas = listOf(
      emConversando(),
      emTocando(),
      emTocando().also { it.receber(Evento.IdosoAtendeu) },
    )
    for (m in maquinas) {
      val antes = m.estado
      assertEquals(listOf<Comando>(Comando.RecusarAssistente), m.receber(Evento.ChegouLigacaoAssistente))
      assertEquals(antes, m.estado)
    }
  }

  @Test fun pedindoLigacaoDaAssistenteFicaLembradaESemComandos() {
    val m = emPedindo()
    assertEquals(emptyList<Comando>(), m.receber(Evento.ChegouLigacaoAssistente))
    assertEquals(Estado.PEDINDO, m.estado)
  }

  @Test fun corridaApiAceitouDepoisDaAssistenteAtendeEJunta() {
    val m = emPedindo()
    m.receber(Evento.ChegouLigacaoAssistente)
    assertEquals(
      listOf(Comando.AtenderPrimeira, Comando.AtenderAssistente, Comando.Juntar),
      m.receber(Evento.ApiAceitou("c1")),
    )
    assertEquals(Estado.AGUARDANDO_ASSISTENTE, m.estado)
  }

  @Test fun corridaApiAceitouComContaDeTesteApertaTecla() {
    val m = emPedindo(teste = true)
    m.receber(Evento.ChegouLigacaoAssistente)
    assertEquals(
      listOf(Comando.AtenderPrimeira, Comando.AtenderAssistente, Comando.ApertarTecla),
      m.receber(Evento.ApiAceitou("c1")),
    )
    assertEquals(Estado.AGUARDANDO_ASSISTENTE, m.estado)
  }

  @Test fun corridaApiFalhouRecusaAssistenteEToca() {
    for (falha in listOf(Evento.ApiFalhou, Evento.TempoEsgotou)) {
      val m = emPedindo()
      m.receber(Evento.ChegouLigacaoAssistente)
      assertEquals(
        listOf(Comando.RecusarAssistente, Comando.Tocar, Comando.MostrarCuidado),
        m.receber(falha),
      )
      assertEquals(Estado.OCIOSA, m.estado)
    }
  }

  @Test fun corridaQuemLigouDesligouTambemRecusaAssistente() {
    val m = emPedindo()
    m.receber(Evento.ChegouLigacaoAssistente)
    assertEquals(
      listOf(
        Comando.PararToque,
        Comando.DesligarTudo(0),
        Comando.Registrar("desistiu", numero, null),
        Comando.RecusarAssistente,
      ),
      m.receber(Evento.QuemLigouDesligou),
    )
    assertEquals(Estado.OCIOSA, m.estado)
  }

  @Test fun corridaNaoVazaParaProximaChamada() {
    val m = emPedindo()
    m.receber(Evento.ChegouLigacaoAssistente)
    m.receber(Evento.ApiFalhou)
    m.receber(Evento.ChegouDesconhecida(numero))
    assertEquals(listOf<Comando>(Comando.AtenderPrimeira), m.receber(Evento.ApiAceitou("c2")))
  }

  @Test fun caminhoFelizLegitimo() {
    val m = MaquinaAssistente(false)
    val todos = mutableListOf<Comando>()
    todos += m.receber(Evento.ChegouDesconhecida(numero))
    todos += m.receber(Evento.ApiAceitou("c1"))
    todos += m.receber(Evento.ChegouLigacaoAssistente)
    todos += m.receber(Evento.Mesclou)
    todos += m.receber(Evento.ChegouDecisao(TipoDecisao.LEGITIMO, frase))
    todos += m.receber(Evento.IdosoAtendeu)
    assertEquals(
      listOf(
        Comando.PedirAssistente(numero),
        Comando.AtenderPrimeira,
        Comando.AtenderAssistente,
        Comando.Juntar,
        Comando.AvisarMesclada,
        Comando.Tocar,
        Comando.MostrarResumo(frase, false),
        Comando.PararToque,
        Comando.AbrirMicrofone,
        Comando.DesligarAssistente,
        Comando.AvisarResultado(Resultado.ATENDEU),
        Comando.Registrar("ligacao_aprovada", numero, frase),
      ),
      todos,
    )
    assertEquals(Estado.COM_IDOSO, m.estado)
  }

  @Test fun nuncaDesligaPorFalhaAntesDoIdoso() {
    val falhas = listOf(Evento.ApiFalhou, Evento.NaoMesclou, Evento.TempoEsgotou, Evento.ConsultaFalhou)
    for (prepara in listOf({ emPedindo() }, { emAguardando() })) {
      for (falha in falhas) {
        val comandos = prepara().receber(falha)
        assertFalse("$falha", comandos.any { it is Comando.DesligarTudo })
      }
    }
  }

  @Test fun tempoLimiteMs() {
    val m = MaquinaAssistente(false)
    assertNull(m.tempoLimiteMs())
    m.receber(Evento.ChegouDesconhecida(numero))
    assertEquals(3000L, m.tempoLimiteMs())
    m.receber(Evento.ApiAceitou("c1"))
    assertEquals(10000L, m.tempoLimiteMs())
    m.receber(Evento.ChegouLigacaoAssistente)
    m.receber(Evento.Mesclou)
    assertEquals(120000L, m.tempoLimiteMs())
    m.receber(Evento.ChegouDecisao(TipoDecisao.LEGITIMO, frase))
    assertEquals(30000L, m.tempoLimiteMs())
    m.receber(Evento.IdosoAtendeu)
    assertNull(m.tempoLimiteMs())
    assertEquals(20000L, emAguardando(teste = true).tempoLimiteMs())
  }
}
