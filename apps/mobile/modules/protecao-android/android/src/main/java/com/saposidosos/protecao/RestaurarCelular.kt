package com.saposidosos.protecao

/**
 * "Voltar ao celular normal": desliga o bloqueio, tira o vigia da acessibilidade (se estiver ligado)
 * e abre a escolha da tela inicial do Android. É o que o código do responsável vai fazer quando existir.
 */
fun restaurar(estado: EstadoLauncher, desligarVigia: (() -> Unit)?, abrirEscolha: () -> Unit) {
  estado.ativo = false
  desligarVigia?.invoke()
  abrirEscolha()
}
