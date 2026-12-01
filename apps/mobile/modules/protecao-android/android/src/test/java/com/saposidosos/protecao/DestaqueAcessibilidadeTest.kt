package com.saposidosos.protecao

import org.junit.Assert.assertEquals
import org.junit.Test

class DestaqueAcessibilidadeTest {
  @Test fun samsungDestacaAplicativosInstalados() {
    assertEquals("accessibility_installed_services", chaveDestaqueAcessibilidade("samsung", "com.x/.Vigia"))
    assertEquals("accessibility_installed_services", chaveDestaqueAcessibilidade("SAMSUNG", "com.x/.Vigia"))
  }

  @Test fun outrasMarcasDestacamOProprioServico() {
    assertEquals("com.x/.Vigia", chaveDestaqueAcessibilidade("Google", "com.x/.Vigia"))
  }
}
