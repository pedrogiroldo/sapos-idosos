package com.saposidosos.protecao

import android.Manifest
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraAccessException
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.telecom.TelecomManager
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

class ContatoRecord : Record {
  @Field var id: String = ""
  @Field var nome: String = ""
  @Field var numero: String = ""
  @Field var relacao: String? = null
}

class PerdidaDeContatoRecord : Record {
  @Field var nome: String = ""
  @Field var numero: String = ""
  @Field var quantidade: Int = 0
}

class ProtecaoAndroidModule : Module() {
  private var pedidoPapel: Promise? = null
  private var pedidoTelefone: Promise? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val roleManager: RoleManager
    get() = context.getSystemService(RoleManager::class.java)

  private fun temPapelTelefone() = roleManager.isRoleHeld(RoleManager.ROLE_DIALER)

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
        PEDIDO_PAPEL_TELEFONE -> {
          pedidoTelefone?.resolve(temPapelTelefone())
          pedidoTelefone = null
        }
      }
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

    // 0 a 4; -1 quando não dá para ler.
    Function("nivelSinal") {
      try {
        context.getSystemService(TelephonyManager::class.java).signalStrength?.level ?: -1
      } catch (e: Exception) {
        -1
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
    private const val PEDIDO_PAPEL_TELEFONE = 7302
  }
}
