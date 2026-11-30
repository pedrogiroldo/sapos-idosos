package com.saposidosos.protecao

import android.Manifest
import android.app.role.RoleManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.app.Activity
import android.content.pm.PackageManager
import android.hardware.camera2.CameraAccessException
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.telecom.TelecomManager
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import android.util.Log
import java.security.SecureRandom
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import org.json.JSONArray
import org.json.JSONObject

class NumeroGolpe : Record {
  @Field val numero: String = ""
  @Field val tipo: String = ""
}

class ContatoRecord : Record {
  @Field var id: String = ""
  @Field var nome: String = ""
  @Field var numero: String = ""
  @Field var relacao: String? = null
}

class AlarmeRecord : Record {
  @Field var id: String = ""
  @Field var hora: Int = 0
  @Field var minuto: Int = 0
  @Field var repetir: String = "todoDia"
  @Field var dias: List<Int> = emptyList()
  @Field var ligado: Boolean = true
}

class RedeWifiRecord : Record {
  @Field var nome: String = ""
  @Field var nivel: Int = 1
  @Field var comSenha: Boolean = true
  @Field var atual: Boolean = false
}

class EstadoVigiaRecord : Record {
  @Field var vigiaLigado: Boolean = false
  @Field var ativo: Boolean = false
}

class EstadoTravaRecord : Record {
  @Field var comSenha: Boolean = false
  @Field var viuTrava: Boolean = false
}

class PerdidaDeContatoRecord : Record {
  @Field var nome: String = ""
  @Field var numero: String = ""
  @Field var quantidade: Int = 0
}

class ConfigAssistente : Record {
  @Field val ligada: Boolean = false
  @Field val numeroAssistente: String? = null
  @Field val contaDeTeste: Boolean = false
  @Field val modoLigar: Boolean = false
  @Field val numeroDiscagem: String? = null
}

class ProtecaoAndroidModule : Module() {
  private var pedidoPapel: Promise? = null
  private var pedidoRede: Promise? = null
  private var pedidoTelefone: Promise? = null
  private var pedidoPainelInternet: Promise? = null
  private var segredoPendente: ByteArray? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val roleManager: RoleManager
    get() = context.getSystemService(RoleManager::class.java)

  private fun temPapelTelefone() = roleManager.isRoleHeld(RoleManager.ROLE_DIALER)

  private fun base() = TriagemService.base(context)

  private fun temPapel() = roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)


  private fun permitido(permissao: String) =
    ContextCompat.checkSelfPermission(context, permissao) == PackageManager.PERMISSION_GRANTED

  override fun definition() = ModuleDefinition {
    Name("ProtecaoAndroid")

    Function("temPapelTriagem") { temPapel() }

    AsyncFunction("pedirPapelTriagem") { promise: Promise ->
      if (temPapel()) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val atividade = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      val intent = roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING)
      pedidoPapel?.resolve(false)
      pedidoPapel = null
      atividade.startActivityForResult(intent, PEDIDO_PAPEL_TRIAGEM)
      pedidoPapel = promise // só guarda depois de iniciar: se a activity falhar, nada fica pendurado
    }.runOnQueue(Queues.MAIN) // pedidoPapel só é tocado na main thread (como OnActivityResult)

    Function("ehTelefonePadrao") { temPapelTelefone() }

    AsyncFunction("pedirPapelTelefone") { promise: Promise ->
      if (temPapelTelefone()) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val atividade = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      val intent = roleManager.createRequestRoleIntent(RoleManager.ROLE_DIALER)
      pedidoTelefone?.resolve(false)
      pedidoTelefone = null
      atividade.startActivityForResult(intent, PEDIDO_PAPEL_TELEFONE)
      pedidoTelefone = promise // só guarda depois de iniciar: se a activity falhar, nada fica pendurado
    }.runOnQueue(Queues.MAIN)

    // Liga pelo Telecom; como telefone padrão, a chamada cai na nossa tela. Nunca lança.
    Function("ligarComoTelefone") { numero: String ->
      try {
        if (!temPapelTelefone()) return@Function false
        context.getSystemService(TelecomManager::class.java)
          .placeCall(Uri.fromParts("tel", numero, null), Bundle())
        true
      } catch (e: Exception) {
        Log.w(TAG, "Não foi possível ligar", e)
        false
      }
    }

    OnActivityResult { _, payload ->
      when (payload.requestCode) {
        PEDIDO_PAPEL_TRIAGEM -> {
          pedidoPapel?.resolve(temPapel())
          pedidoPapel = null
        }
        PEDIDO_SALVAR_REDE -> {
          EstadoLauncher.abrir(context).janelaWifiLiberada = false
          pedidoRede?.resolve(resultadoSalvarRede(payload.resultCode, payload.data))
          pedidoRede = null
        }
        PEDIDO_PAPEL_TELEFONE -> {
          pedidoTelefone?.resolve(temPapelTelefone())
          pedidoTelefone = null
        }
        PEDIDO_PAINEL_INTERNET -> {
          EstadoLauncher.abrir(context).janelaWifiLiberada = false
          pedidoPainelInternet?.resolve(true)
          pedidoPainelInternet = null
        }
      }
    }

    AsyncFunction("procurarRedes") { promise: Promise ->
      try {
        Wifi(context).procurar { resultado ->
          resultado
            .onSuccess { redes ->
              promise.resolve(
                redes.map { r ->
                  RedeWifiRecord().apply {
                    nome = r.nome
                    nivel = r.nivel
                    comSenha = r.comSenha
                    atual = r.atual
                  }
                },
              )
            }
            .onFailure { promise.reject("SEM_PERMISSAO", "Não deu para ver as redes", it) }
        }
      } catch (e: SecurityException) {
        promise.reject("SEM_PERMISSAO", "Não deu para ver as redes", e)
      }
    }.runOnQueue(Queues.MAIN)

    // 'salva' | 'cancelada' | 'falhou'
    AsyncFunction("salvarRede") { nome: String, senha: String?, promise: Promise ->
      val wifi = Wifi(context)
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
        promise.resolve(if (wifi.sugerir(nome, senha)) "salva" else "falhou")
        return@AsyncFunction
      }
      val atividade = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      pedidoRede?.resolve("cancelada")
      pedidoRede = promise
      val intent = Intent(Settings.ACTION_WIFI_ADD_NETWORKS)
        .putParcelableArrayListExtra(Settings.EXTRA_WIFI_NETWORK_LIST, arrayListOf(wifi.sugestao(nome, senha)))
      EstadoLauncher.abrir(context).janelaWifiLiberada = true
      try {
        atividade.startActivityForResult(intent, PEDIDO_SALVAR_REDE)
      } catch (e: Exception) {
        Log.w(TAG, "Não foi possível abrir Salvar esta rede", e)
        EstadoLauncher.abrir(context).janelaWifiLiberada = false
        pedidoRede = null
        promise.resolve("falhou")
      }
    }.runOnQueue(Queues.MAIN)

    Function("estadoVigia") {
      EstadoVigiaRecord().apply {
        vigiaLigado = VigiaService.ligado(context)
        ativo = EstadoLauncher.abrir(context).ativo
      }
    }

    // Tela de bloqueio: "Há mensagens no WhatsApp" e o passo "Tirar a senha da tela".
    Function("temMensagemWhatsapp") { OuvinteNotificacoes.temMensagemWhatsapp() }

    Function("acessoNotificacoesLigado") {
      androidx.core.app.NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
    }

    Function("abrirAcessoNotificacoes") {
      abrirTela(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }

    Function("estadoTrava") {
      EstadoTravaRecord().apply {
        comSenha = context.getSystemService(android.app.KeyguardManager::class.java).isDeviceSecure
        viuTrava = EstadoLauncher.abrir(context).viuTravaDoAndroid
      }
    }

    // Zera o que o vigia viu: depois de escolher "Nenhum", o passo conta como feito até a trava aparecer de novo.
    Function("abrirTravaDoAndroid") {
      EstadoLauncher.abrir(context).viuTravaDoAndroid = false
      abrirTela(Intent(Settings.ACTION_SECURITY_SETTINGS))
    }

    Function("definirVigia") { ativo: Boolean -> EstadoLauncher.abrir(context).ativo = ativo }

    Function("abrirAcessibilidade") {
      val vigia = android.content.ComponentName(context, VigiaService::class.java).flattenToString()
      abrirTela(
        Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
          .putExtra(EXTRA_DESTAQUE, chaveDestaqueAcessibilidade(Build.MANUFACTURER, vigia)),
      )
    }

    Function("abrirInfoDoApp") {
      abrirTela(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:${context.packageName}")),
      )
    }

    Function("restaurarCelular") {
      restaurar(
        EstadoLauncher.abrir(context),
        VigiaService.instancia?.let { vigia -> { vigia.disableSelf() } },
        { abrirTela(Intent(Settings.ACTION_HOME_SETTINGS)) },
      )
    }

    Function("redeAtual") { Wifi(context).redeAtual() }

    // 'ligada' | 'desligada' | 'semChip' | null
    Function("dadosMoveis") { lerDadosMoveis(context) }

    // Abre a janelinha "Internet" do Android (chave Dados móveis). true quando ela fecha; false se não abriu.
    AsyncFunction("abrirInternetDoChip") { promise: Promise ->
      val atividade = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      pedidoPainelInternet?.resolve(true)
      pedidoPainelInternet = promise
      EstadoLauncher.abrir(context).janelaWifiLiberada = true
      try {
        atividade.startActivityForResult(Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY), PEDIDO_PAINEL_INTERNET)
      } catch (e: Exception) {
        Log.w(TAG, "Não foi possível abrir a janela Internet", e)
        EstadoLauncher.abrir(context).janelaWifiLiberada = false
        pedidoPainelInternet = null
        promise.resolve(false)
      }
    }.runOnQueue(Queues.MAIN)

    Function("explicouSalvarRede") { EstadoLauncher.abrir(context).explicouSalvarRede }

    Function("marcarExplicouSalvarRede") { EstadoLauncher.abrir(context).explicouSalvarRede = true }

    Events("aoMudarChamada")

    OnDestroy { ServicoChamadas.ouvinte = null }

    Function("devolverPapelDiscador") {
      val intent = Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)
      val atividade = appContext.currentActivity
      if (atividade != null) {
        atividade.startActivity(intent)
      } else {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    // O token nunca vai para o log.
    Function("definirConexao") { url: String, token: String ->
      val base = base()
      base.urlApi = url
      base.tokenApi = token
    }

    Function("definirAssistente") { config: ConfigAssistente ->
      val base = base()
      base.numeroAssistente = config.numeroAssistente
      base.contaDeTeste = config.contaDeTeste
      base.modoLigar = config.modoLigar
      base.numeroDiscagem = config.numeroDiscagem
      base.assistenteLigada = config.ligada
    }

    Function("assistenteLigada") { base().assistenteLigada }

    // Teste da instalação: a API liga duas vezes do número da assistente; true se juntaram (até 40 s).
    AsyncFunction("testarConferencia") { promise: Promise ->
      try {
        TesteConferencia.iniciar(base().numeroAssistente, ServicoChamadas.ocupado()) { passou -> promise.resolve(passou) }
      } catch (e: Exception) {
        Log.w(TAG, "Falha ao começar o teste de conferência", e)
        promise.resolve(false)
      }
    }.runOnQueue(Queues.MAIN) // o teste e o serviço só são tocados na main thread

    Function("estadoChamada") { mapa(ServicoChamadas.ultimoEstado) }

    Function("atender") { ServicoChamadas.executar { atender() } }
    Function("recusar") { ServicoChamadas.executar { recusar() } }
    Function("desligar") { ServicoChamadas.executar { desligar() } }
    Function("alternarMudo") { ServicoChamadas.executar { alternarMudo() } }
    Function("alternarVivaVoz") { ServicoChamadas.executar { alternarVivaVoz() } }

    Function("enviarTecla") { digito: String ->
      val tecla = digito.singleOrNull()?.takeIf { it in TECLAS } ?: throw IllegalArgumentException("Tecla inválida")
      ServicoChamadas.executar { enviarTecla(tecla) }
    }

    Function("ligar") { numero: String ->
      // O papel de discador concede CALL_PHONE; sem ele, não há como ligar por aqui.
      if (!permitido(Manifest.permission.CALL_PHONE)) {
        Log.w(TAG, "Sem CALL_PHONE; não dá para ligar")
        return@Function
      }
      try {
        context.getSystemService(TelecomManager::class.java)
          .placeCall(Uri.fromParts("tel", numero, null), Bundle())
      } catch (e: Exception) {
        Log.w(TAG, "Não foi possível ligar", e)
      }
    }

    Function("atendidas") {
      RegistroLocal.abrir(context).listar().map {
        mapOf("tipo" to it.tipo, "numero" to it.numero, "frase" to it.frase, "quando" to it.quandoMs.toDouble())
      }
    }

    Function("numeroDoAparelho") { numeroDoAparelho() }

    Function("ehTelaInicialPadrao") {
      val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
      val padrao = context.packageManager.resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY)
      padrao?.activityInfo?.packageName == context.packageName
    }

    Function("abrirEscolhaTelaInicial") {
      abrirTela(Intent(Settings.ACTION_HOME_SETTINGS))
    }

    // A 6f aparece por cima da tela de bloqueio do Android e acende a tela enquanto o alarme toca.
    AsyncFunction("mostrarSobreBloqueio") { mostrar: Boolean ->
      appContext.currentActivity?.run {
        setShowWhenLocked(mostrar)
        setTurnScreenOn(mostrar)
      }
    }.runOnQueue(Queues.MAIN)

    // Uma parada forçada apaga os alarmes do AlarmManager: ao abrir o app, agenda tudo de novo.
    // A tela de chamada (JS) do Pedro ouve o serviço de chamadas por este evento.
    OnCreate {
      ServicoChamadas.ouvinte = { estado -> sendEvent("aoMudarChamada", mapa(estado)) }
      try {
        AgendadorAlarmes.reagendarTodos(context)
      } catch (e: Exception) {
        Log.w(TAG, "Não foi possível reagendar os alarmes", e)
      }
    }

    // O serviço de triagem consulta isto para abrir o alerta direto quando o app está na frente.
    OnActivityEntersForeground { AppVisivel.visivel = true }
    OnActivityEntersBackground { AppVisivel.visivel = false }
    OnActivityDestroys { AppVisivel.visivel = false }

    Function("podeAvisar") { AlertaNotificacao.podeAvisar(context) }

    Function("podeUsarTelaCheia") { AlertaNotificacao.podeUsarTelaCheia(context) }

    Function("cancelarAlerta") { AlertaNotificacao.cancelar(context) }

    // Tira o aviso de ligação perdida e marca as perdidas como vistas (se for o Telefone padrão).
    Function("cancelarAvisoPerdidas") { NotificacaoPerdidas.cancelar(context) }

    // Perdida mais recente de um contato da lista (com a quantidade), para a tela inicial; null se não há.
    Function("perdidaDeContato") {
      NotificacaoPerdidas.perdidaDeContato(context)?.let { p ->
        PerdidaDeContatoRecord().apply {
          nome = p.nome
          numero = p.numero
          quantidade = p.quantidade
        }
      }
    }

    // Abre outro app pelo pacote (tela inicial dele). Devolve false se não estiver instalado.
    Function("abrirApp") { pacote: String ->
      val intent = context.packageManager.getLaunchIntentForPackage(pacote) ?: return@Function false
      try {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
      } catch (e: Exception) {
        Log.w(TAG, "Não foi possível abrir $pacote", e)
        false
      }
    }

    // Traz a tela da ligação do Android para a frente. Sem READ_PHONE_STATE, só tira o app da frente.
    Function("mostrarTelaChamada") {
      val permitido = ContextCompat.checkSelfPermission(context, Manifest.permission.READ_PHONE_STATE) ==
        PackageManager.PERMISSION_GRANTED
      if (permitido) {
        context.getSystemService(TelecomManager::class.java).showInCallScreen(false)
      } else {
        val atividade = appContext.currentActivity
        atividade?.runOnUiThread { atividade.moveTaskToBack(true) }
      }
      Unit
    }

    Function("gravarBase") { numeros: List<NumeroGolpe>, versao: Int ->
      base().gravar(numeros.associate { it.numero to it.tipo }, versao)
    }

    Function("adicionarNumeroTeste") { numero: String, tipo: String ->
      base().adicionarTeste(numero, tipo)
    }

    Function("gravarExtras") { numeros: List<String> -> base().gravarExtras(numeros) }

    // Fila de eventos: o JS lê como texto JSON, envia ao servidor e confirma os recebidos.
    Function("eventosPendentes") { JSONArray(FilaEventos.abrir(context).pendentes()).toString() }

    Function("confirmarEventos") { ids: List<String> -> FilaEventos.abrir(context).confirmar(ids.toSet()) }

    Function("enfileirarEvento") { eventoJson: String ->
      FilaEventos.abrir(context).acrescentar(JSONObject(eventoJson))
    }

    Function("versaoBase") { base().versao() }

    Function("totalNumeros") { base().numeros().size }

    Function("definirRegra") { regra: String ->
      base().regra = when (regra) {
        "avisar" -> Regra.AVISAR
        "bloquear" -> Regra.BLOQUEAR
        else -> throw IllegalArgumentException("Regra desconhecida: $regra")
      }
    }

    Function("regra") {
      when (base().regra) {
        Regra.AVISAR -> "avisar"
        Regra.BLOQUEAR -> "bloquear"
      }
    }

    Function("contatos") {
      ContatosLocais.abrir(context).lista().map { c ->
        ContatoRecord().apply {
          id = c.id
          nome = c.nome
          numero = c.numero
          relacao = c.relacao
        }
      }
    }

    Function("gravarContatos") { lista: List<ContatoRecord> ->
      ContatosLocais.abrir(context).gravar(lista.map { Contato(it.id, it.nome, it.numero, it.relacao) })
    }

    Function("lanternaDisponivel") { idLanterna() != null }

    // Devolve se a lanterna ficou no estado pedido. Não precisa de permissão de câmera.
    Function("definirLanterna") { acesa: Boolean ->
      val id = idLanterna() ?: return@Function false
      try {
        context.getSystemService(CameraManager::class.java).setTorchMode(id, acesa)
        true
      } catch (e: CameraAccessException) {
        Log.w(TAG, "Não foi possível mudar a lanterna", e)
        false
      } catch (e: IllegalArgumentException) {
        Log.w(TAG, "Não foi possível mudar a lanterna", e)
        false
      }
    }

    Function("alarmes") {
      AlarmesLocais.abrir(context).lista().map { a ->
        AlarmeRecord().apply {
          id = a.id
          hora = a.hora
          minuto = a.minuto
          repetir = a.repetir
          dias = a.dias
          ligado = a.ligado
        }
      }
    }

    // Grava e reagenda. false se o Android não deixa agendar ou se a lista foi recusada.
    Function("gravarAlarmes") { lista: List<AlarmeRecord> ->
      if (!AgendadorAlarmes.podeAgendar(context)) return@Function false
      val locais = AlarmesLocais.abrir(context)
      val antes = locais.lista()
      val depois = lista.map { AlarmeLocal(it.id, it.hora, it.minuto, it.repetir, it.dias, it.ligado) }
      val ok = locais.gravar(depois)
      if (ok) {
        DecisaoAlarme.adiadosParaCancelar(antes, depois).forEach { AgendadorAlarmes.cancelarAdiado(context, it) }
        AgendadorAlarmes.reagendarTodos(context)
      }
      ok
    }

    Function("podeAgendarAlarmes") { AgendadorAlarmes.podeAgendar(context) }

    Function("pararAlarme") { AlarmeSomService.parar(context) }

    Function("adiarAlarme") {
      val id = AlarmeSomService.idTocando()
      AlarmeSomService.parar(context)
      if (id != null) AgendadorAlarmes.adiar(context, id)
    }

    // 0 a 4; -1 quando não dá para ler.
    Function("nivelSinal") {
      try {
        context.getSystemService(TelephonyManager::class.java).signalStrength?.level ?: -1
      } catch (e: Exception) {
        -1
      }
    }

    // Leitura do WhatsApp: o serviço de acessibilidade está ligado nas configurações?
    Function("leitorAtivo") {
      val ligados = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
      val nosso = ComponentName(context, LeitorWhatsappService::class.java)
      ligados.split(':').any { ComponentName.unflattenFromString(it) == nosso }
    }

    Function("abrirConfiguracaoAcessibilidade") {
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
      val atividade = appContext.currentActivity
      if (atividade != null) atividade.startActivity(intent)
      else context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    Function("mostrarAlertaMensagem") { resultadoJson: String, conversa: String ->
      AlertaMensagem.mostrar(context, resultadoJson, conversa)
    }

    // Golpe (das regras ou da IA): pausa os apps. Sem chave do responsável não bloqueia (false).
    Function("bloquear") { motivo: String, frase: String, chaves: List<String>, conversa: String ->
      if (!bloqueioDoAparelho(context).bloquear(motivo, frase, conversa)) return@Function false
      LeitorWhatsappService.tratadas(context).marcar(chaves)
      val leitor = LeitorWhatsappService.instancia
      if (leitor != null) {
        leitor.aplicarPacotes(true)
        leitor.desviar()
      } else if (!LeitorWhatsappService.ehTelaInicialPadrao(context)) {
        LeitorWhatsappService.abrirTelaInicial(context)
      }
      true
    }

    Function("estadoBloqueio") {
      val b = bloqueioDoAparelho(context)
      mapOf("bloqueado" to b.bloqueado(), "motivo" to b.motivo(), "frase" to b.frase())
    }

    Function("liberar") { codigo: String ->
      when (bloqueioDoAparelho(context).liberar(codigo)) {
        Bloqueio.Resultado.LIBERADO -> {
          LeitorWhatsappService.instancia?.aplicarPacotes(false)
          "liberado"
        }
        Bloqueio.Resultado.CODIGO_ERRADO -> "codigo_errado"
        Bloqueio.Resultado.TRAVADO -> "travado"
      }
    }

    Function("temTotp") { Segredo.existe(context) }

    // Código fixo de 4 dígitos do responsável: o celular só guarda sal e hash.
    Function("definirCodigoDestravar") { sal: String, hash: String ->
      CodigoDestravar.abrir(context).definir(sal, hash)
    }

    Function("conferirCodigoDestravar") { codigo: String ->
      CodigoDestravar.abrir(context).conferir(codigo).name.lowercase()
    }

    // A chave pendente fica só na memória do módulo até o primeiro código confirmar.
    Function("gerarSegredoTotp") {
      val novo = ByteArray(20).also { SecureRandom().nextBytes(it) }
      segredoPendente = novo
      Base32.codificar(novo)
    }

    Function("confirmarTotp") { codigo: String ->
      val pendente = segredoPendente ?: return@Function false
      if (Totp.periodoValido(pendente, codigo, System.currentTimeMillis() / 1000, -1) == null) return@Function false
      Segredo.gravar(context, pendente)
      segredoPendente = null
      true
    }

    Function("encerrarChamada") {
      val permitido = ContextCompat.checkSelfPermission(context, Manifest.permission.ANSWER_PHONE_CALLS) ==
        PackageManager.PERMISSION_GRANTED
      if (!permitido) return@Function false
      try {
        @Suppress("DEPRECATION")
        context.getSystemService(TelecomManager::class.java).endCall()
      } catch (e: Exception) {
        Log.w(TAG, "Não foi possível encerrar a ligação", e)
        false
      }
    }
  }

  private fun mapa(estado: EstadoChamada) = mapOf(
    "ativa" to estado.ativa,
    "recebendo" to estado.recebendo,
    "numero" to estado.numero,
    "mudo" to estado.mudo,
    "vivaVoz" to estado.vivaVoz,
    "cuidado" to estado.cuidado,
  )

  /**
   * Número do próprio aparelho em E.164, se o Android souber. Usa a assinatura padrão de voz
   * (no aparelho de referência o número vem do IMS). Sem permissão ou desconhecido → null.
   */
  private fun numeroDoAparelho(): String? = try {
    val assinatura = SubscriptionManager.getDefaultVoiceSubscriptionId()
    val bruto = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      if (!permitido(Manifest.permission.READ_PHONE_NUMBERS)) {
        null
      } else {
        val assinaturas = context.getSystemService(SubscriptionManager::class.java)
        val id = if (assinatura != SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
          assinatura
        } else {
          SubscriptionManager.getDefaultSubscriptionId()
        }
        assinaturas.getPhoneNumber(id).takeIf { it.isNotBlank() }
          ?: assinaturas.getPhoneNumber(id, SubscriptionManager.PHONE_NUMBER_SOURCE_IMS).takeIf { it.isNotBlank() }
      }
    } else if (permitido(Manifest.permission.READ_PHONE_NUMBERS) || permitido(Manifest.permission.READ_PHONE_STATE)) {
      var telefonia = context.getSystemService(TelephonyManager::class.java)
      if (assinatura != SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
        telefonia = telefonia.createForSubscriptionId(assinatura)
      }
      @Suppress("DEPRECATION")
      telefonia.line1Number
    } else {
      null
    }
    paraE164(bruto)
  } catch (e: SecurityException) {
    null
  } catch (e: Exception) {
    Log.w(TAG, "Não foi possível ler o número do aparelho", e)
    null
  }

  private fun paraE164(bruto: String?): String? {
    if (bruto.isNullOrBlank()) return null
    Numero.normalizar(bruto)?.let { return it }
    val digitos = bruto.filter { it.isDigit() }
    return if (bruto.trimStart().startsWith("+") && digitos.length in 8..15) "+$digitos" else null
  }

  /** Abre uma tela do Android; se o aparelho não tiver essa tela, abre as Configurações. */
  private fun abrirTela(intent: Intent) {
    fun abrir(i: Intent) {
      val atividade = appContext.currentActivity
      if (atividade != null) atividade.startActivity(i) else context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    try {
      abrir(intent)
    } catch (e: android.content.ActivityNotFoundException) {
      Log.w(TAG, "Tela ${intent.action} não existe neste aparelho", e)
      abrir(Intent(Settings.ACTION_SETTINGS))
    }
  }

  private fun idLanterna(): String? = try {
    val camera = context.getSystemService(CameraManager::class.java)
    camera.cameraIdList.firstOrNull {
      camera.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
    }
  } catch (e: CameraAccessException) {
    null
  }

  companion object {
    private const val TAG = "ProtecaoAndroid"
    private const val PEDIDO_PAPEL_TRIAGEM = 7301
    private const val PEDIDO_PAPEL_TELEFONE = 7303
    private const val PEDIDO_SALVAR_REDE = 7302
    private const val PEDIDO_PAINEL_INTERNET = 7304
    private const val TECLAS = "0123456789*#"

    /** RESULT_OK com sucesso (ou rede que já existia) → 'salva'; RESULT_CANCELED → 'cancelada'; o resto → 'falhou'. */
    fun resultadoSalvarRede(codigo: Int, dados: Intent?): String {
      if (codigo == Activity.RESULT_CANCELED) return "cancelada"
      if (codigo != Activity.RESULT_OK) return "falhou"
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return "salva"
      val resultados = dados?.getIntegerArrayListExtra(Settings.EXTRA_WIFI_NETWORK_RESULT_LIST) ?: return "salva"
      val ok = resultados.all {
        it == Settings.ADD_WIFI_RESULT_SUCCESS || it == Settings.ADD_WIFI_RESULT_ALREADY_EXISTS
      }
      return if (ok) "salva" else "falhou"
    }
  }
}
