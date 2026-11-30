package com.saposidosos.protecao

import android.Manifest
import android.app.role.RoleManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import android.telecom.TelecomManager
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

class ProtecaoAndroidModule : Module() {
  private var pedidoPapel: Promise? = null
  private var segredoPendente: ByteArray? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val roleManager: RoleManager
    get() = context.getSystemService(RoleManager::class.java)

  private fun base() = TriagemService.base(context)

  private fun temPapel() = roleManager.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)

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

    OnActivityResult { _, payload ->
      if (payload.requestCode != PEDIDO_PAPEL_TRIAGEM) return@OnActivityResult
      pedidoPapel?.resolve(temPapel())
      pedidoPapel = null
    }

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

  companion object {
    private const val TAG = "ProtecaoAndroid"
    private const val PEDIDO_PAPEL_TRIAGEM = 7301
  }
}
