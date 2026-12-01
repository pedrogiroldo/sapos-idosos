package com.saposidosos.protecao

import android.content.Context
import android.telephony.TelephonyManager

/**
 * Estado da internet do chip para a tela "Internet": 'ligada', 'desligada', 'semChip', ou null
 * quando não dá para ler. O app só lê: ligar e desligar fica com a janelinha do Android.
 */
fun estadoDadosMoveis(chipPronto: Boolean, dadosLigados: () -> Boolean): String? {
  if (!chipPronto) return "semChip"
  return try {
    if (dadosLigados()) "ligada" else "desligada"
  } catch (e: Exception) {
    null
  }
}

fun lerDadosMoveis(context: Context): String? = try {
  val tm = context.getSystemService(TelephonyManager::class.java)
  estadoDadosMoveis(tm.simState == TelephonyManager.SIM_STATE_READY) { tm.isDataEnabled }
} catch (e: Exception) {
  null
}
