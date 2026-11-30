package com.saposidosos.protecao

import java.io.File
import javax.xml.parsers.DocumentBuilderFactory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** A configuração do serviço de acessibilidade, lida direto do XML do módulo. */
class LeitorConfigTest {
  private fun atributo(nome: String): String {
    val xml = File("src/main/res/xml/leitor_whatsapp.xml")
    val raiz = DocumentBuilderFactory.newInstance().apply { isNamespaceAware = true }
      .newDocumentBuilder().parse(xml).documentElement
    return raiz.getAttributeNS("http://schemas.android.com/apk/res/android", nome)
  }

  // Sem flagReportViewIds o Android entrega os nós sem o resource-id, e o extrator não acha nada.
  @Test
  fun pedeOsIdsDosElementos() = assertTrue("flagReportViewIds" in atributo("accessibilityFlags").split('|'))

  @Test
  fun escutaSoOWhatsapp() = assertEquals("com.whatsapp", atributo("packageNames"))

  @Test
  fun podeLerAJanela() = assertEquals("true", atributo("canRetrieveWindowContent"))
}
