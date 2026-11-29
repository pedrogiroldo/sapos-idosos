package com.saposidosos.protecao

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.CallLog
import android.telecom.TelecomManager
import android.telephony.PhoneNumberUtils
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.net.URLEncoder

/** Uma linha do histórico de ligações (`CallLog.Calls`): número, data, tipo e apresentação do número. */
data class LinhaPerdida(
  val numero: String?,
  val data: Long,
  val tipo: Int,
  val apresentacao: Int = CallLog.Calls.PRESENTATION_ALLOWED,
)

/** O que o aviso mostra: título, linha de baixo (só com várias) e o número para ligar de volta. */
data class AvisoPerdidas(val titulo: String, val texto: String?, val numero: String?)

/** Número que dá para mostrar e ligar de volta; null se o histórico ou a rede o esconderam. */
private fun numeroVisivel(linha: LinhaPerdida): String? =
  linha.numero?.takeIf { it.isNotBlank() && linha.apresentacao == CallLog.Calls.PRESENTATION_ALLOWED }

/** Golpe = número que, normalizado, está na base local (sem depender da regra nem do `podeAvisar`). */
fun golpeNaBase(base: Set<String>): (String) -> Boolean = { bruto ->
  Numero.normalizar(bruto)?.let { it in base } ?: false
}

/**
 * Aviso a partir das linhas do histórico (puro, testável na JVM). Só conta `MISSED_TYPE`: recusada
 * pela pessoa (`REJECTED_TYPE`) e bloqueada como golpe (`BLOCKED_TYPE`) não entram. Perdida de
 * número de golpe (`ehGolpe`) também fica de fora: nunca conta nem vira "ligar de volta".
 * `null` sem perdidas.
 */
fun avisoPerdidas(
  linhas: List<LinhaPerdida>,
  nomeDe: (String) -> String?,
  formatar: (String) -> String,
  ehGolpe: (String) -> Boolean,
): AvisoPerdidas? {
  val perdidas = linhas.filter { l ->
    l.tipo == CallLog.Calls.MISSED_TYPE && numeroVisivel(l)?.let(ehGolpe) != true
  }
  val ultima = perdidas.maxByOrNull { it.data } ?: return null
  val numero = numeroVisivel(ultima)
  val quantidade = perdidas.size
  val quem = numero?.let { nomeDe(it) ?: formatar(it) }
  return AvisoPerdidas(
    titulo = textoPerdidas(quem ?: ESCONDIDO_NA_FRASE, quantidade),
    texto = if (quantidade > 1) quem ?: ESCONDIDO_SOZINHO else null,
    numero = numero,
  )
}

/** A perdida de contato que a tela inicial mostra: quem ligou por último e quantas foram. */
data class PerdidaDeContato(val nome: String, val numero: String, val quantidade: Int)

/**
 * Perdidas (`MISSED_TYPE`, número visível) de números da lista de contatos e que não são golpe
 * (puro, testável na JVM). Nome e número são do contato da mais recente; `null` sem nenhuma.
 */
fun perdidaDeContato(
  linhas: List<LinhaPerdida>,
  acharContato: (String) -> Contato?,
  ehGolpe: (String) -> Boolean,
): PerdidaDeContato? {
  val deContatos = linhas.mapNotNull { l ->
    if (l.tipo != CallLog.Calls.MISSED_TYPE) return@mapNotNull null
    val numero = numeroVisivel(l)?.takeUnless(ehGolpe) ?: return@mapNotNull null
    acharContato(numero)?.let { l.data to it }
  }
  val (_, recente) = deContatos.maxByOrNull { it.first } ?: return null
  return PerdidaDeContato(recente.nome, recente.numero, deContatos.size)
}

/** Toque no aviso: a confirmação React para ligar de volta; sem número, só abre o app. */
fun linkPerdidas(numero: String?): String =
  if (numero == null) "saposidosos://"
  else "saposidosos://ligar?numero=" + URLEncoder.encode(numero, "UTF-8").replace("+", "%20")

/**
 * Nosso aviso de ligação perdida (canal `perdidas`). O conteúdo vem sempre do histórico de
 * ligações, nunca dos extras do broadcast: o receiver é exportado e qualquer app pode enviá-lo.
 */
object NotificacaoPerdidas {
  const val CANAL = "perdidas"
  const val ID = 4201
  private const val TAG = "SaposLigacao"

  /** Lê o histórico e mostra, atualiza ou tira o aviso. */
  @SuppressLint("MissingPermission") // checkSelfPermission(READ_CALL_LOG) logo abaixo; sem POST_NOTIFICATIONS o Android só não mostra
  fun atualizar(context: Context) {
    try {
      if (!ehTelefonePadrao(context)) {
        Log.w(TAG, "Aviso de perdidas ignorado: o app não é o Telefone padrão")
        return
      }
      if (context.checkSelfPermission(Manifest.permission.READ_CALL_LOG) != PackageManager.PERMISSION_GRANTED) {
        Log.w(TAG, "Aviso de perdidas ignorado: sem permissão de ler o histórico de ligações")
        return
      }
      val contatos = ContatosLocais.abrir(context)
      val golpes = TriagemService.base(context).numeros().keys
      val aviso = avisoPerdidas(
        lerPerdidasNovas(context),
        nomeDe = { contatos.acharPorNumero(it)?.nome },
        formatar = { formatar(it) },
        ehGolpe = golpeNaBase(golpes),
      )
      val gerenciador = NotificationManagerCompat.from(context)
      if (aviso == null) {
        gerenciador.cancel(ID)
        return
      }
      criarCanal(context)
      val abrir = PendingIntent.getActivity(
        context,
        0,
        Intent(Intent.ACTION_VIEW, Uri.parse(linkPerdidas(aviso.numero)))
          .setPackage(context.packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val builder = NotificationCompat.Builder(context, CANAL)
        .setSmallIcon(android.R.drawable.stat_notify_missed_call)
        .setContentTitle(aviso.titulo)
        .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setContentIntent(abrir)
        .setAutoCancel(true)
        .setOnlyAlertOnce(true)
      aviso.texto?.let { builder.setContentText(it) }
      gerenciador.notify(ID, builder.build())
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível atualizar o aviso de ligação perdida", e)
    }
  }

  /** Perdida de contato para a tela inicial; `null` sem papel, sem permissão, sem perdidas ou em erro. */
  fun perdidaDeContato(context: Context): PerdidaDeContato? =
    try {
      if (!ehTelefonePadrao(context) ||
        context.checkSelfPermission(Manifest.permission.READ_CALL_LOG) != PackageManager.PERMISSION_GRANTED
      ) {
        null
      } else {
        val contatos = ContatosLocais.abrir(context)
        perdidaDeContato(
          lerPerdidasNovas(context),
          acharContato = { contatos.acharPorNumero(it) },
          ehGolpe = golpeNaBase(TriagemService.base(context).numeros().keys),
        )
      }
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível ler a perdida de contato", e)
      null
    }

  /**
   * Tira o nosso aviso e, sendo o Telefone padrão, pede ao Android para marcar as perdidas
   * como vistas (`cancelMissedCallsNotification`, permitido ao Telefone padrão).
   */
  @SuppressLint("MissingPermission")
  fun cancelar(context: Context) {
    cancelarSoONosso(context)
    try {
      if (ehTelefonePadrao(context)) {
        context.getSystemService(TelecomManager::class.java)?.cancelMissedCallsNotification()
      }
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível marcar as perdidas como vistas", e)
    }
  }

  /** Tira só a nossa notificação, sem mexer no histórico. */
  fun cancelarSoONosso(context: Context) {
    try {
      NotificationManagerCompat.from(context).cancel(ID)
    } catch (e: Exception) {
      Log.w(TAG, "Não foi possível tirar o aviso de ligação perdida", e)
    }
  }

  // Perdidas ainda não vistas (NEW = 1), da mais nova para a mais antiga.
  private fun lerPerdidasNovas(context: Context): List<LinhaPerdida> {
    val linhas = mutableListOf<LinhaPerdida>()
    context.contentResolver.query(
      CallLog.Calls.CONTENT_URI,
      arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.DATE, CallLog.Calls.TYPE, CallLog.Calls.NUMBER_PRESENTATION),
      "${CallLog.Calls.TYPE} = ? AND ${CallLog.Calls.NEW} = 1",
      arrayOf(CallLog.Calls.MISSED_TYPE.toString()),
      "${CallLog.Calls.DATE} DESC",
    )?.use { c ->
      val iNumero = c.getColumnIndexOrThrow(CallLog.Calls.NUMBER)
      val iData = c.getColumnIndexOrThrow(CallLog.Calls.DATE)
      val iTipo = c.getColumnIndexOrThrow(CallLog.Calls.TYPE)
      val iApresentacao = c.getColumnIndex(CallLog.Calls.NUMBER_PRESENTATION)
      while (c.moveToNext()) {
        val apresentacao =
          if (iApresentacao >= 0 && !c.isNull(iApresentacao)) c.getInt(iApresentacao) else CallLog.Calls.PRESENTATION_ALLOWED
        linhas += LinhaPerdida(c.getString(iNumero), c.getLong(iData), c.getInt(iTipo), apresentacao)
      }
    }
    return linhas
  }

  private fun ehTelefonePadrao(context: Context): Boolean =
    context.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_DIALER) == true

  private fun formatar(numero: String): String =
    try {
      PhoneNumberUtils.formatNumber(numero, "BR") ?: numero
    } catch (e: Exception) {
      numero
    }

  private fun criarCanal(context: Context) {
    val canal = NotificationChannel(CANAL, "Ligações perdidas", NotificationManager.IMPORTANCE_DEFAULT)
    canal.description = "Avisa quando você perde uma ligação."
    context.getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
  }
}
