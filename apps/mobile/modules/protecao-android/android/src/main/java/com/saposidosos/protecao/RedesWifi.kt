package com.saposidosos.protecao

/** Uma rede vista no scan, como o Android entrega. */
data class RedeBruta(val ssid: String, val rssi: Int, val capacidades: String)

/** Uma rede como a tela mostra: nome, força em 3 níveis, se pede senha e se é a atual. */
data class RedeWifiLocal(val nome: String, val nivel: Int, val comSenha: Boolean, val atual: Boolean)

const val MAXIMO_REDES = 5
private const val SEM_NOME = "<unknown ssid>"

/** 3 = forte (≥ −60 dBm), 2 = médio (≥ −75), 1 = fraco. */
fun nivel(rssi: Int): Int = when {
  rssi >= -60 -> 3
  rssi >= -75 -> 2
  else -> 1
}

fun comSenha(capacidades: String): Boolean =
  listOf("WPA", "WEP", "SAE").any { capacidades.contains(it) }

/** Junta as redes de mesmo nome (fica o melhor sinal), esconde as sem nome, põe a atual primeiro e mostra no máximo 5. */
fun juntarRedes(brutas: List<RedeBruta>, atual: String?): List<RedeWifiLocal> {
  val melhores = brutas
    .filter { it.ssid.isNotBlank() && it.ssid != SEM_NOME }
    .groupBy { it.ssid }
    .map { (_, mesmas) -> mesmas.maxBy { it.rssi } }
    .sortedWith(compareByDescending<RedeBruta> { it.ssid == atual }.thenByDescending { it.rssi })
  return melhores.take(MAXIMO_REDES).map {
    RedeWifiLocal(it.ssid, nivel(it.rssi), comSenha(it.capacidades), it.ssid == atual)
  }
}
