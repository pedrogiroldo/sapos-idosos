package com.saposidosos.protecao

/** Extra das Configurações que rola a tela até uma opção e a destaca. */
const val EXTRA_DESTAQUE = ":settings:fragment_args_key"

/**
 * O app não pode abrir direto a chave do vigia (exige OPEN_ACCESSIBILITY_DETAILS_SETTINGS, só do
 * sistema). O mais perto: abrir a Acessibilidade destacando onde ele fica. No Samsung, o vigia fica
 * dentro de "Aplicativos instalados"; no Android puro, a própria linha do serviço tem o nome do componente.
 */
fun chaveDestaqueAcessibilidade(fabricante: String, componenteVigia: String): String =
  if (fabricante.equals("samsung", ignoreCase = true)) "accessibility_installed_services" else componenteVigia
