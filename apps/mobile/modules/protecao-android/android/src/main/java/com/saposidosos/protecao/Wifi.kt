package com.saposidosos.protecao

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.wifi.WifiManager
import android.net.wifi.WifiNetworkSuggestion
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat

/** Scan de redes e sugestão de rede para o fluxo "Escolha a internet". */
class Wifi(context: Context) {
  private val app = context.applicationContext
  private val wm: WifiManager = app.getSystemService(WifiManager::class.java)

  fun redeAtual(): String? {
    @Suppress("DEPRECATION")
    val ssid = wm.connectionInfo?.ssid?.removeSurrounding("\"") ?: return null
    return if (ssid.isBlank() || ssid == "<unknown ssid>") null else ssid
  }

  /**
   * Pede um scan e espera o resultado por até 10 s. Se o Android recusar o scan (limite de 4 a cada
   * 2 minutos), usa a última lista. Lança SecurityException sem permissão.
   */
  fun procurar(pronto: (Result<List<RedeWifiLocal>>) -> Unit) {
    val handler = Handler(Looper.getMainLooper())
    var terminou = false
    lateinit var receptor: BroadcastReceiver
    val entregar = {
      if (!terminou) {
        terminou = true
        try {
          app.unregisterReceiver(receptor)
        } catch (_: IllegalArgumentException) {
        }
        pronto(runCatching { lerResultados() })
      }
    }
    receptor = object : BroadcastReceiver() {
      override fun onReceive(c: Context, i: Intent) = entregar()
    }
    ContextCompat.registerReceiver(
      app,
      receptor,
      IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION),
      ContextCompat.RECEIVER_NOT_EXPORTED,
    )
    @Suppress("DEPRECATION")
    val pediu = try {
      wm.startScan()
    } catch (e: SecurityException) {
      false
    }
    if (pediu) handler.postDelayed({ entregar() }, 10_000) else handler.post { entregar() }
  }

  private fun lerResultados(): List<RedeWifiLocal> {
    val brutas = wm.scanResults.map {
      @Suppress("DEPRECATION")
      RedeBruta(it.SSID ?: "", it.level, it.capabilities ?: "")
    }
    return juntarRedes(brutas, redeAtual())
  }

  fun sugestao(nome: String, senha: String?): WifiNetworkSuggestion {
    val b = WifiNetworkSuggestion.Builder().setSsid(nome)
    if (senha != null) b.setWpa2Passphrase(senha)
    return b.build()
  }

  /** Android 10: não existe a janela "Salvar esta rede?"; o celular entra sozinho quando a rede estiver por perto. */
  fun sugerir(nome: String, senha: String?): Boolean =
    wm.addNetworkSuggestions(listOf(sugestao(nome, senha))) == WifiManager.STATUS_NETWORK_SUGGESTIONS_SUCCESS
}
