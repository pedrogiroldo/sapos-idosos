package com.saposidosos.protecao

/**
 * Lado do círculo (avatar ou alerta) na tela fixa: ele absorve a falta de espaço.
 * `alturaUtil` é a altura disponível; `alturaTextos`, tudo o que não é o círculo (textos, botões, margens).
 * Devolve `maximo` quando sobra, o que couber entre `minimo` e `maximo`, ou null (esconder o círculo)
 * quando nem o mínimo cabe — os textos nunca encolhem por causa dele.
 */
fun ladoDoCirculo(alturaUtil: Int, alturaTextos: Int, maximo: Int, minimo: Int): Int? {
  val livre = alturaUtil - alturaTextos
  return when {
    livre >= maximo -> maximo
    livre >= minimo -> livre
    else -> null
  }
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
