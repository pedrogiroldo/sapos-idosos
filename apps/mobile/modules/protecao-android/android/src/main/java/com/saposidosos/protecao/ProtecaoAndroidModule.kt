package com.saposidosos.protecao

import android.Manifest
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.telecom.TelecomManager
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import android.util.Log
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class NumeroGolpe : Record {
  @Field val numero: String = ""
  @Field val tipo: String = ""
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
  private var pedidoDiscador: Promise? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val roleManager: RoleManager
    get() = context.getSystemService(RoleManager::class.java)

  private fun base() = TriagemService.base(context)

  private fun temPapel() = roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)

  private fun temDiscador() = roleManager.isRoleHeld(RoleManager.ROLE_DIALER)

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
      pedidoPapel?.resolve(false)
      pedidoPapel = promise
      atividade.startActivityForResult(
        roleManager.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING),
        PEDIDO_PAPEL_TRIAGEM,
      )
    }.runOnQueue(Queues.MAIN) // pedidoPapel só é tocado na main thread (como OnActivityResult)

    AsyncFunction("pedirPapelDiscador") { promise: Promise ->
      if (temDiscador()) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val atividade = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      pedidoDiscador?.resolve(false)
      pedidoDiscador = promise
      atividade.startActivityForResult(
        roleManager.createRequestRoleIntent(RoleManager.ROLE_DIALER),
        PEDIDO_PAPEL_DISCADOR,
      )
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, payload ->
      when (payload.requestCode) {
        PEDIDO_PAPEL_TRIAGEM -> {
          pedidoPapel?.resolve(temPapel())
          pedidoPapel = null
        }
        PEDIDO_PAPEL_DISCADOR -> {
          pedidoDiscador?.resolve(temDiscador())
          pedidoDiscador = null
        }
      }
    }

    Events("aoMudarChamada")

    OnCreate {
      ServicoChamadas.ouvinte = { estado -> sendEvent("aoMudarChamada", mapa(estado)) }
    }

    OnDestroy { ServicoChamadas.ouvinte = null }

    Function("temPapelDiscador") { temDiscador() }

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
      val intent = Intent(Settings.ACTION_HOME_SETTINGS)
      val atividade = appContext.currentActivity
      if (atividade != null) {
        atividade.startActivity(intent)
      } else {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    // O serviço de triagem consulta isto para abrir o alerta direto quando o app está na frente.
    OnActivityEntersForeground { AppVisivel.visivel = true }
    OnActivityEntersBackground { AppVisivel.visivel = false }
    OnActivityDestroys { AppVisivel.visivel = false }

    Function("podeAvisar") { AlertaNotificacao.podeAvisar(context) }

    Function("podeUsarTelaCheia") { AlertaNotificacao.podeUsarTelaCheia(context) }

    Function("cancelarAlerta") { AlertaNotificacao.cancelar(context) }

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

  companion object {
    private const val TAG = "ProtecaoAndroid"
    private const val PEDIDO_PAPEL_TRIAGEM = 7301
    private const val PEDIDO_PAPEL_DISCADOR = 7302
    private const val TECLAS = "0123456789*#"
  }
}
