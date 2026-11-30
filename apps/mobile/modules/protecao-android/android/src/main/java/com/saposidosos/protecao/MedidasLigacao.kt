package com.saposidosos.protecao

/**
 * Lado do círculo (avatar ou alerta) na tela fixa: ele absorve a falta de espaço.
 * `alturaUtil` é a altura disponível; `alturaTextos`, tudo o que não é o círculo (textos, botões, margens).
 * Devolve `maximo` quando sobra, o que couber entre `minimo` e `maximo`, ou null (esconder o círculo)
 * quando nem o mínimo cabe — os textos nunca encolhem por causa dele. Também null quando o máximo
 * (limitado pela largura) já é menor que o mínimo.
 */
fun ladoDoCirculo(alturaUtil: Int, alturaTextos: Int, maximo: Int, minimo: Int): Int? {
  if (maximo < minimo) return null
  val livre = alturaUtil - alturaTextos
  return when {
    livre >= maximo -> maximo
    livre >= minimo -> livre
    else -> null
  }
}

/** Texto secundário (relação, número, quem espera, descrição do golpe): altura medida e tamanho normal. */
data class Secundario(val altura: Int, val tamanho: Float)

/**
 * Decisões da tela fixa. `alturaBotoes` é sempre a medida inteira dos botões; `alturaTopo` é o que
 * sobra para os textos. `tetoSecundarios`: maior tamanho dos textos secundários (null = normal).
 */
data class Orcamento(
  val alturaTopo: Int,
  val alturaBotoes: Int,
  val ladoCirculo: Int?,
  val nomeEmUmaLinha: Boolean,
  val tetoSecundarios: Float?,
)

/**
 * Orçamento da tela: os botões são medidos primeiro e ficam sempre com a altura inteira; os textos
 * ficam com o resto (`alturaUtil - alturaBotoes`). Quando falta espaço, cede nesta ordem:
 * 1. o círculo encolhe e depois some (`ladoDoCirculo`);
 * 2. o nome vai para uma linha, com reticências;
 * 3. os secundários encolhem juntos (um teto de tamanho) até `tamanhoMinimo`.
 * Se nem assim couber, os textos é que são cortados, nunca os botões.
 *
 * `alturaTextos` e `alturaTextosNomeUmaLinha` são o topo sem o círculo. A redução dos secundários é
 * estimada como proporcional ao tamanho (conservadora: com letra menor, a linha pode até sobrar).
 */
fun orcamento(
  alturaUtil: Int,
  alturaBotoes: Int,
  alturaTextos: Int,
  alturaTextosNomeUmaLinha: Int,
  secundarios: List<Secundario>,
  tamanhoMinimo: Float,
  circuloMaximo: Int,
  circuloMinimo: Int,
  margemCirculo: Int,
  passo: Float = 1f,
): Orcamento {
  val topo = (alturaUtil - alturaBotoes).coerceAtLeast(0)
  fun decisao(lado: Int? = null, nomeUmaLinha: Boolean = false, teto: Float? = null) =
    Orcamento(topo, alturaBotoes, lado, nomeUmaLinha, teto)

  ladoDoCirculo(topo, alturaTextos + margemCirculo, circuloMaximo, circuloMinimo)?.let { return decisao(lado = it) }
  if (alturaTextos <= topo) return decisao()
  if (alturaTextosNomeUmaLinha <= topo) return decisao(nomeUmaLinha = true)

  val acima = secundarios.filter { it.tamanho > tamanhoMinimo }
  if (acima.isEmpty() || passo <= 0f) return decisao(nomeUmaLinha = true)
  val falta = alturaTextosNomeUmaLinha - topo
  fun reducao(teto: Float) = acima.sumOf { s ->
    if (s.tamanho > teto) s.altura * (s.tamanho - teto).toDouble() / s.tamanho else 0.0
  }
  var teto = acima.maxOf { it.tamanho } - passo
  while (teto > tamanhoMinimo) {
    if (reducao(teto) >= falta) return decisao(nomeUmaLinha = true, teto = teto)
    teto -= passo
  }
  return decisao(nomeUmaLinha = true, teto = tamanhoMinimo)
}

/**
 * Maior tamanho de texto, de `maximo` até `minimo` em passos de `passo`, cuja largura
 * (`larguraDoTexto(tamanho)`) cabe em `largura`. Sem largura conhecida, fica no máximo.
 */
fun tamanhoQueCabe(
  maximo: Float,
  minimo: Float,
  passo: Float,
  largura: Float,
  larguraDoTexto: (Float) -> Float,
): Float {
  if (largura <= 0f || passo <= 0f) return maximo
  var tamanho = maximo
  while (tamanho > minimo) {
    if (larguraDoTexto(tamanho) <= largura) return tamanho
    tamanho -= passo
  }
  return minimo
}
