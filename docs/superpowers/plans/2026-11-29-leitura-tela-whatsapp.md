# Leitura da tela do WhatsApp e bloqueio: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** o app lê as mensagens recebidas no WhatsApp aberto e analisa só as que passam pelo portão do dicionário. Golpe vira notificação. Golpe dado pelas regras também pausa o WhatsApp, o Facebook e o SMS até o responsável liberar com um código TOTP do Google Authenticator.

**Arquitetura:**
- Um `AccessibilityService` em Kotlin (`LeitorWhatsappService`) extrai as mensagens recebidas com uma função pura (`ExtratorWhatsapp`) e as entrega a uma tarefa em segundo plano do React Native (`AnalisarMensagens`).
- A tarefa roda `@sapos/regras` e o `verificador.ts`.
- Bloqueio, TOTP e notificação ficam no Kotlin, onde valem mesmo com o JavaScript parado.

**Stack:** Expo SDK 58, React Native 0.88, expo-router, módulo Expo em Kotlin (`apps/mobile/modules/protecao-android`), JUnit 4 na JVM, Jest + RNTL.

**Spec:** `docs/superpowers/specs/2026-11-29-leitura-tela-whatsapp-design.md`

## Restrições globais

- **Leitura:**
  - só o `com.whatsapp`, e só a conversa aberta;
  - fora do bloqueio, `packageNames` é só `com.whatsapp`;
  - durante o bloqueio, o serviço olha apenas o pacote dos eventos e nunca lê conteúdo.
- **Portão:** se `extrairSinais(mascarar(nova)).length === 0` para todas as mensagens novas, nada sai do aparelho e nada é mostrado.
- **Para a IA:** vão só as mensagens do contexto (as últimas 5 recebidas) que têm sinal, mascaradas e juntadas por `\n`.
- **O que bloqueia:** só `origem: 'regras'` com `veredito: 'golpe'`. Golpe da IA só notifica. "Sem certeza" e "parece seguro" não mostram nada.
- **Limites:**
  - 1 notificação por conversa a cada 10 min (pelo `sha256` do título da conversa);
  - 1 chamada à IA a cada 10 s;
  - 5 erros de código travam o campo por 5 min.
- **TOTP:**
  - RFC 6238, HMAC-SHA1, 6 dígitos, 30 s, aceita ±2 períodos;
  - chave de 20 bytes em base32, com 32 caracteres e sem padding, digitada no Google Authenticator, **sem QR code**;
  - um código já usado não vale de novo;
  - sem TOTP configurado, o app não bloqueia.
- **Pacotes bloqueados:**
  - `com.whatsapp`, `com.facebook.katana` e `com.facebook.orca`;
  - o SMS padrão (`Telephony.Sms.getDefaultSmsPackage`), `com.google.android.apps.messaging` e `com.samsung.android.messaging`.
- **Contatos da tela de bloqueio:** `CONTATO_AJUDA` (Pedro), Polícia `tel:190`, SAMU `tel:192` e Bombeiros `tel:193`.
- **Nada de texto de mensagem, nome ou número de contato em log, `SharedPreferences` ou link.** Os links levam só `{ veredito, tipo, frase, motivos, origem }`.
- **Textos para o usuário:** os da spec, palavra por palavra (frases dos passos, título "WhatsApp, Facebook e SMS estão pausados.", notificação "Pare. É golpe.").
- **Testes:** dados sintéticos (edital 6.9).
- **Comandos:**
  - JS: `pnpm --filter mobile test`;
  - Kotlin: `cd apps/mobile/android && JAVA_HOME=~/.local/opt/jdk-17 ANDROID_HOME=~/Android/Sdk ./gradlew :protecao-android:testDebugUnitTest`;
  - prebuild depois de mudar o plugin: `cd apps/mobile && npx expo prebuild -p android` (sem `--clean`).
- **Commits:** em português, `tipo(escopo): …`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Ordem de entrega:** as tarefas 1 a 4 entregam "ler e notificar" sozinhas, as 5 e 6 o bloqueio, e a 7 a configuração do responsável. Cada uma termina com tudo verde e commit.

## Pontos de atenção na revisão

Cada um destes pontos tem um teste na tarefa responsável.

1. **O idoso rola a conversa para cima:** mensagens antigas aparecem como "novas" para o serviço. Cada uma é analisada uma vez, mas a notificação não se repete dentro de 10 min na mesma conversa (Tarefa 3, `AlertaMensagemTest`).
2. **A mesma mensagem fica visível depois de várias leituras:** é entregue ao JavaScript uma vez só (Tarefa 1, `RepetidasTest`).
3. **O idoso digita no campo de texto do WhatsApp:** o rascunho não é uma mensagem recebida e não pode ser lido (Tarefa 1, `ExtratorWhatsappTest`).
4. **O bloqueio liga com o app fechado e o celular é reiniciado:** o bloqueio continua (Tarefa 5, `BloqueioTest`).
5. **Código TOTP certo digitado duas vezes no mesmo período:** a segunda vez é recusada (Tarefa 5, `TotpTest`).

---

### Task 1: extrator da tela do WhatsApp e mensagens repetidas (Kotlin)

**Arquivos:**
- Criar: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/ExtratorWhatsapp.kt`
- Criar: `.../protecao/Repetidas.kt`
- Criar: `.../src/test/java/com/saposidosos/protecao/ExtratorWhatsappTest.kt`
- Criar: `.../src/test/java/com/saposidosos/protecao/RepetidasTest.kt`
- Criar: `.../src/test/resources/conversa-whatsapp.json` (árvore sintética montada a partir do dump)

**Interfaces:**
- **Entrega:**
  - `data class No(val id: String?, val texto: String?, val filhos: List<No>)`, a árvore simplificada (o adaptador de `AccessibilityNodeInfo` fica na Tarefa 3);
  - `data class Leitura(val conversa: String?, val recebidas: List<String>)`;
  - `object ExtratorWhatsapp { fun extrair(raiz: No): Leitura }`;
  - `class Repetidas(limite: Int = 200) { fun novas(textos: List<String>): List<String> }`, que guarda os `sha256` em ordem de inserção e descarta os mais antigos.

- [ ] **Passo 1: descobrir os IDs no aparelho.**
  - Com o Galaxy A57 ligado por `adb` e uma conversa de teste aberta (mensagens enviadas e recebidas), rodar `adb shell uiautomator dump /sdcard/w.xml && adb pull /sdcard/w.xml <scratchpad>/w.xml`.
  - Anotar no ledger os `resource-id`:
    - do título da conversa (o esperado é `com.whatsapp:id/conversation_contact_name`);
    - do texto da bolha (`com.whatsapp:id/message_text`);
    - do indicador de status, que só aparece nas enviadas (`com.whatsapp:id/status`);
    - do campo de digitação (`com.whatsapp:id/entry`);
    - do contêiner de cada linha.
  - Montar `conversa-whatsapp.json` com essa estrutura e **textos sintéticos**. Se o aparelho não estiver disponível, usar os IDs esperados e registrar `Ruling:` no ledger.
- [ ] **Passo 2: escrever os testes que falham.**
  - `ExtratorWhatsappTest`:
    - `separaRecebidasDeEnviadas`: na árvore do arquivo, `recebidas` é igual às bolhas sem `status`, em ordem;
    - `conversaVemDoTitulo`;
    - `foraDaConversaDevolveVazio`: sem `message_text` (como na lista de conversas), dá `Leitura(null, [])`;
    - `ignoraBolhaSemTexto`;
    - `ignoraCampoDeDigitacao`: o texto em `entry` não aparece.
  - `RepetidasTest`:
    - `mesmaMensagemSoUmaVez`: `novas(["a","b"])` e depois `novas(["b","c"])` devolve `["c"]`;
    - `respeitaLimite`: com `limite = 2`, depois de `a`, `b` e `c`, a mensagem `a` volta a ser nova.
- [ ] **Passo 3: rodar e ver falhar.** Comando: Kotlin (restrições globais). Esperado: FAIL de compilação, porque as classes não existem.
- [ ] **Passo 4: implementar `ExtratorWhatsapp` e `Repetidas`.**
  - O extrator percorre a árvore em profundidade. Uma linha é recebida se tem um descendente `message_text` e nenhum descendente `status`.
  - Os IDs ficam em constantes no topo do arquivo, com um comentário dizendo que mudam com o WhatsApp.
- [ ] **Passo 5: rodar e ver passar.** Mesmo comando. Esperado: `BUILD SUCCESSFUL`.
- [ ] **Passo 6: commit.** Mensagem: `feat(mobile): extrator das mensagens recebidas na tela do WhatsApp`.

### Task 2: análise das mensagens no JavaScript

**Arquivos:**
- Criar: `apps/mobile/src/analisarMensagens.ts`
- Criar: `apps/mobile/__tests__/analisarMensagens.test.ts`

**Interfaces:**
- **Usa:** `mascarar`, `extrairSinais`, `verificarDeterministico` e `comoResultado` de `@sapos/regras`, e `verificar(texto, { fetch })` de `src/verificador.ts` (sem mudança).
- **Entrega:**
  - `type Pedido = { novas: string[]; contexto: string[]; conversa: string }`, em que `conversa` é o hash vindo do Kotlin;
  - `type Acoes = { notificar(r: ResultadoVerificacao, conversa: string): void; bloquear(r: ResultadoVerificacao): void; agora(): number; fetch?: typeof fetch }`;
  - `async function analisarMensagens(p: Pedido, acoes: Acoes): Promise<void>`, que nunca rejeita;
  - `reiniciarLimiteIa(): void`, só para os testes.

- [ ] **Passo 1: escrever os testes que falham** (`acoes` com `jest.fn()` e `fetch` simulado):
  - `'sem sinal nas novas: não chama fetch nem notifica'` (por exemplo, "Bom dia, mãe!");
  - `'golpe das regras: bloqueia e notifica, sem fetch'`: o caso-base inteiro em `novas`;
  - `'golpe dividido em duas mensagens: bloqueia'`: `contexto = ['Oi mãe, troquei de número. Salva esse.', 'Consegue fazer um Pix de R$ 1.800 pra mim?']`, com a segunda em `novas`;
  - `'dúvida: o corpo do fetch só tem as mensagens com sinal, mascaradas'`: `contexto = ['Bom dia', 'Me liga no 11 98888-7777', 'É urgente']`. O `JSON.parse(body).texto` não contém "Bom dia" nem "98888";
  - `'golpe da IA: notifica e não bloqueia'`: o `fetch` devolve `{ veredito: 'golpe', origem: 'ia', … }`;
  - `'sem certeza da IA: não notifica'`;
  - `'segunda chamada à IA em menos de 10 s não sai'`: `agora()` avança 5 s entre duas análises em dúvida, e o `fetch` é chamado uma vez;
  - `'falha de rede: resolve sem lançar'`.
- [ ] **Passo 2: rodar e ver falhar.** Comando: `pnpm --filter mobile test -- analisarMensagens`. Esperado: FAIL (o módulo não existe).
- [ ] **Passo 3: implementar `analisarMensagens`.**
  - Para no portão.
  - Roda as regras sobre `contexto.map(mascarar).join('\n')`. Se der golpe, chama `bloquear` e depois `notificar`.
  - Senão, se `agora()` passou 10 s da última chamada, chama `verificar(soComSinal.join('\n'))` e notifica só golpe.
  - A última chamada fica numa variável do módulo.
  - Tudo dentro de `try/catch`.
- [ ] **Passo 4: rodar e ver passar.** Mesmo comando. Esperado: PASS. Depois, `pnpm --filter mobile test`, tudo verde.
- [ ] **Passo 5: commit.** Mensagem: `feat(mobile): análise das mensagens lidas com o dicionário como portão`.

### Task 3: serviço de acessibilidade, tarefa em segundo plano e notificação de golpe

**Arquivos:**
- Criar: `.../protecao/LeitorWhatsappService.kt`
- Criar: `.../protecao/AnaliseTaskService.kt`
- Criar: `.../protecao/AlertaMensagem.kt`
- Criar: `.../src/test/java/com/saposidosos/protecao/AlertaMensagemTest.kt`
- Criar: `apps/mobile/modules/protecao-android/android/src/main/res/xml/leitor_whatsapp.xml`
- Criar: `.../src/main/res/values/strings.xml` (a descrição do serviço)
- Modificar:
  - `ProtecaoAndroidModule.kt`
  - `modules/protecao-android/src/ProtecaoAndroidModule.ts`
  - `modules/protecao-android/index.ts`
  - `modules/protecao-android/plugin/index.ts`
  - `modules/protecao-android/plugin/__tests__/plugin.test.ts`
- Criar: `apps/mobile/index.js`, que registra a tarefa e importa `expo-router/entry`
- Modificar: `apps/mobile/package.json` (`"main": "index.js"`)

**Interfaces:**
- **Usa:** `ExtratorWhatsapp`, `Repetidas`, `No` e `Leitura` (Tarefa 1), e `analisarMensagens` e `Acoes` (Tarefa 2).
- **Entrega:**
  - Kotlin `class PodeNotificar(prefs: SharedPreferences, agora: () -> Long) { fun tentar(conversa: String): Boolean }`, com uma janela de 10 min por hash e só `hash → hora` gravados;
  - Kotlin `AlertaMensagem.mostrar(context, resultadoJson: String, conversa: String)`, com o canal `alerta_mensagem` ("Alerta de mensagem"), importância alta, sem tela cheia e `setAutoCancel(true)`, que abre `saposidosos://veredito?r=<url-encoded>`;
  - tarefa headless `AnalisarMensagens`, com os dados `{ novas: string[], contexto: string[], conversa: string }`;
  - no JS do módulo: `leitorAtivo(): boolean`, `abrirConfiguracaoAcessibilidade(): void` e `mostrarAlertaMensagem(resultado: ResultadoVerificacao, conversa: string): void`.

- [ ] **Passo 1: escrever os testes que falham.**
  - `AlertaMensagemTest` (com `FakePrefs`):
    - `primeiraVezPode`;
    - `mesmaConversaAntesDe10MinNaoPode`;
    - `depoisDe10MinPode`;
    - `outraConversaPode`;
    - `naoGuardaNadaAlemDoHash`: as chaves de `FakePrefs.dados` não contêm o texto passado como conversa original.
  - `plugin.test.ts`:
    - o manifesto tem `com.saposidosos.protecao.LeitorWhatsappService`, com `android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"`, `android:exported="false"` e o `intent-filter` `android.accessibilityservice.AccessibilityService`;
    - o `meta-data` `android.accessibilityservice` aponta para `@xml/leitor_whatsapp`;
    - o manifesto tem o serviço `com.saposidosos.protecao.AnaliseTaskService`;
    - os pacotes da lista de bloqueio estão em `<queries>`.
- [ ] **Passo 2: rodar e ver falhar.** Comandos: Kotlin e `pnpm --filter mobile test -- plugin`. Esperado: FAIL nos dois.
- [ ] **Passo 3: implementar.**
  - **`leitor_whatsapp.xml`:** os valores da spec, seção 1.
  - **`LeitorWhatsappService`:**
    - recusa evento de outro pacote;
    - respeita um intervalo de 700 ms;
    - converte `rootInActiveWindow` em `No` (com profundidade máxima de 30);
    - chama o `ExtratorWhatsapp` e depois `Repetidas.novas`;
    - se houver novas, inicia o `AnaliseTaskService` com `novas`, `contexto` (as últimas 5 recebidas) e `conversa` (o `sha256` do título).
  - **`AnaliseTaskService`:** estende `HeadlessJsTaskService`, com `getTaskConfig` usando `"AnalisarMensagens"`, um timeout de 30 s e permissão para rodar em primeiro plano.
  - **`mostrarAlertaMensagem`:** chama `PodeNotificar.tentar` antes de mostrar.
  - **`leitorAtivo`:** lê `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES`.
  - **`index.js`:** `AppRegistry.registerHeadlessTask('AnalisarMensagens', () => (dados) => analisarMensagens(dados, acoesNativas))`, em que `acoesNativas` usa o módulo. `bloquear` não faz nada até a Tarefa 6.
- [ ] **Passo 4: rodar e ver passar.** Comandos:
  - Kotlin;
  - `pnpm --filter mobile test`;
  - `cd apps/mobile && npx expo prebuild -p android && grep -c LeitorWhatsappService android/app/src/main/AndroidManifest.xml`.

  Esperado: verde, e `grep` ≥ 1.
- [ ] **Passo 5: commit.** Mensagem: `feat(mobile): serviço que lê o WhatsApp aberto e notifica golpe`.

### Task 4: o toque na notificação abre o veredito; sai a tela de colar

**Arquivos:**
- Modificar: `apps/mobile/app/veredito.tsx` e `apps/mobile/__tests__/veredito.test.tsx`
- Modificar: `apps/mobile/app/inicio.tsx` e `apps/mobile/__tests__/inicio.test.tsx` (sai o botão "Isso é golpe?")
- Apagar: `apps/mobile/app/golpe.tsx`, `apps/mobile/__tests__/golpe.test.tsx` e `apps/mobile/src/ultimoResultado.ts`

**Interfaces:**
- **Usa:** o link `saposidosos://veredito?r=<JSON>` (Tarefa 3) e `resultadoVerificacaoSchema` de `@sapos/regras`.

- [ ] **Passo 1: ajustar os testes, que devem falhar.**
  - `veredito.test.tsx`: troca o mock de `lerResultado` por um de `useLocalSearchParams`, que devolve `{ r: JSON.stringify(GOLPE) }`. Os casos atuais continuam.
  - Acrescentar `'parâmetro inválido volta para /inicio'` (`r: '{x'`) e `'sem parâmetro volta para /inicio'`.
  - `inicio.test.tsx`: `'não tem o botão Isso é golpe?'`.
- [ ] **Passo 2: rodar e ver falhar.** Comando: `pnpm --filter mobile test -- veredito inicio`. Esperado: FAIL.
- [ ] **Passo 3: implementar.** `veredito.tsx` lê `useLocalSearchParams<{ r?: string }>()`, faz `try { safeParse(JSON.parse(r)) }` e, em caso de falha, faz `router.replace('/inicio')`. Tirar o botão do launcher e apagar os arquivos.
- [ ] **Passo 4: rodar e ver passar.** Comandos: `pnpm --filter mobile test` e `grep -rn "ultimoResultado\|/golpe'" apps/mobile/app apps/mobile/src`. Esperado: verde, e o `grep` não acha nada.
- [ ] **Passo 5: commit.** Mensagem: `feat(mobile): notificação abre o veredito; sai a tela de colar mensagem`.

### Task 5: TOTP e estado do bloqueio (Kotlin puro)

**Arquivos:**
- Criar: `.../protecao/Totp.kt`, `.../protecao/Bloqueio.kt` e `.../protecao/Base32.kt`
- Criar: `.../src/test/java/com/saposidosos/protecao/TotpTest.kt` e `.../src/test/java/com/saposidosos/protecao/BloqueioTest.kt`

**Interfaces:**
- **Entrega:**
  - `object Totp`, com:
    - `fun codigo(segredo: ByteArray, periodo: Long): String`;
    - `fun periodoValido(segredo: ByteArray, codigo: String, agoraSeg: Long, ultimoUsado: Long): Long?`, que devolve o período que bateu (com ±2 de tolerância e maior que `ultimoUsado`) ou `null`.
  - `object Base32 { fun codificar(b: ByteArray): String }` (RFC 4648, sem padding).
  - `class Bloqueio(prefs: SharedPreferences, agora: () -> Long, segredo: () -> ByteArray?)`, com:
    - `bloqueado(): Boolean`, `motivo(): String?` e `frase(): String?`;
    - `bloquear(motivo: String, frase: String): Boolean`, que devolve `false` sem segredo;
    - `liberar(codigo: String): Resultado`, em que `enum class Resultado { LIBERADO, CODIGO_ERRADO, TRAVADO }`.
  - Constantes: `TENTATIVAS = 5`, `TRAVA_MS = 5 * 60_000`.

- [ ] **Passo 1: escrever os testes que falham.**
  - `TotpTest`:
    - `vetoresRfc6238`: segredo ASCII `12345678901234567890`, em T = 59, 1111111109, 1111111111, 1234567890, 2000000000 e 20000000000. Os últimos 6 dígitos dos valores de 8 da RFC são `287082`, `081804`, `050471`, `005924`, `279037` e `353130`;
    - `aceitaDoisPeriodosDeDiferenca` e `recusaTres`;
    - `codigoJaUsadoNaoValeDeNovo`;
    - `base32DoVetor`: `Base32.codificar("12345678901234567890".toByteArray()) == "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"`.
  - `BloqueioTest` (com `FakePrefs` e um relógio falso):
    - `semSegredoNaoBloqueia`;
    - `bloqueiaEContinuaDepoisDeRecriar`: um `Bloqueio` novo sobre as mesmas prefs continua `bloqueado()`;
    - `codigoCertoLibera`;
    - `cincoErrosTravam`: o 6º, mesmo certo, dá `TRAVADO`;
    - `travaAcabaDepoisDe5Min`;
    - `codigoUsadoNaoLiberaDuasVezes`: liberar, bloquear de novo e tentar o mesmo código no mesmo período dá `CODIGO_ERRADO`;
    - `naoGravaTextoDeMensagem`: os valores gravados são só o estado, a hora, o motivo e a frase recebidos.
- [ ] **Passo 2: rodar e ver falhar.** Comando: Kotlin. Esperado: FAIL de compilação.
- [ ] **Passo 3: implementar.**
  - `Totp`: `javax.crypto.Mac.getInstance("HmacSHA1")` com truncamento dinâmico, conforme a RFC 4226.
  - `Bloqueio`: guarda `bloqueado`, `desde`, `motivo`, `frase`, `tentativas`, `travadoAte` e `ultimoPeriodo`.
- [ ] **Passo 4: rodar e ver passar.** Mesmo comando. Esperado: `BUILD SUCCESSFUL`.
- [ ] **Passo 5: commit.** Mensagem: `feat(mobile): código TOTP e estado do bloqueio`.

### Task 6: bloqueio ligado ao serviço, tela de bloqueio e launcher

**Arquivos:**
- Criar: `.../protecao/Segredo.kt`, um armazém da chave cifrada com AES/GCM, usando uma chave do Android Keystore (`KeyGenParameterSpec`, alias `sapos_totp`)
- Modificar:
  - `LeitorWhatsappService.kt`: lista dinâmica de pacotes e envio para a tela de bloqueio;
  - `ProtecaoAndroidModule.kt`, `ProtecaoAndroidModule.ts` e `index.ts`;
  - `apps/mobile/index.js`: `bloquear` passa a chamar o módulo;
  - `apps/mobile/app/inicio.tsx`, `apps/mobile/src/atalhos.ts` e `apps/mobile/__tests__/inicio.test.tsx`.
- Criar: `apps/mobile/app/bloqueio.tsx` e `apps/mobile/__tests__/bloqueio.test.tsx`

**Interfaces:**
- **Usa:** `Bloqueio`, `Totp` e `Resultado` (Tarefa 5).
- **Entrega, no JS do módulo:**
  - `bloquear(resultado: ResultadoVerificacao): void`;
  - `estadoBloqueio(): { bloqueado: boolean; motivo: string | null; frase: string | null }`;
  - `liberar(codigo: string): 'liberado' | 'codigo_errado' | 'travado'`;
  - `temTotp(): boolean`.

- [ ] **Passo 1: escrever os testes que falham.**
  - `bloqueio.test.tsx`, com o módulo simulado:
    - `'mostra o título e os 4 contatos'`: os botões "Ligar para o Pedro", "Polícia · 190", "SAMU · 192" e "Bombeiros · 193" chamam `Linking.openURL` com `tel:+5511999990001`, `tel:190`, `tel:192` e `tel:193`;
    - `'código certo volta para /inicio'`: `liberar` devolve `'liberado'`;
    - `'código errado avisa e continua'`;
    - `'travado mostra a espera'`: aparece um texto com "5 minutos";
    - `'voltar não sai da tela'`.
  - `inicio.test.tsx`:
    - `'bloqueado: sem atalho do WhatsApp e com o selo que leva ao bloqueio'`;
    - `'livre: com o WhatsApp'`.
- [ ] **Passo 2: rodar e ver falhar.** Comando: `pnpm --filter mobile test -- bloqueio inicio`. Esperado: FAIL.
- [ ] **Passo 3: implementar.**
  - **`bloquear` no módulo:**
    - chama `Bloqueio.bloquear`;
    - se gravou, faz o serviço trocar `serviceInfo.packageNames` para a lista bloqueada;
    - chama `performGlobalAction(GLOBAL_ACTION_HOME)`;
    - abre `saposidosos://bloqueio`.
    - O serviço guarda uma instância estática para receber esse pedido. Se não estiver ligado, só grava o estado e abre a tela.
  - **No `LeitorWhatsappService`:** com o bloqueio ativo, todo `typeWindowStateChanged` de pacote bloqueado manda para o início e abre a tela de bloqueio, sem ler a árvore.
  - **`liberar`:** com `LIBERADO`, devolve `packageNames` para `com.whatsapp`.
  - **Tela de bloqueio:** os textos da spec, seção 3c.
  - **Launcher:** lê `estadoBloqueio()` no foco.
- [ ] **Passo 4: rodar e ver passar.** Comandos: `pnpm --filter mobile test` e Kotlin. Esperado: verde.
- [ ] **Passo 5: commit.** Mensagem: `feat(mobile): golpe das regras pausa WhatsApp, Facebook e SMS até o responsável liberar`.

### Task 7: primeira execução com a acessibilidade e o responsável

**Arquivos:**
- Modificar: `apps/mobile/src/estadoPermissoes.ts`, `apps/mobile/app/primeira-execucao.tsx` e `apps/mobile/__tests__/primeira-execucao.test.tsx`
- Modificar: `ProtecaoAndroidModule.kt`, `.ts` e `index.ts` (`gerarSegredoTotp(): string` e `confirmarTotp(codigo: string): boolean`)

**Interfaces:**
- **Usa:** `leitorAtivo` e `abrirConfiguracaoAcessibilidade` (Tarefa 3), e `temTotp` (Tarefa 6).
- **Entrega:**
  - `Passo` ganha `'leitorWhatsapp' | 'responsavel'`;
  - `ORDEM = ['telaInicial','triagem','avisar','leitorWhatsapp','responsavel','encerrar']`.

- [ ] **Passo 1: escrever os testes que falham** (`primeira-execucao.test.tsx`):
  - `'acessibilidade desligada: mostra a frase e o botão Ativar proteção do WhatsApp'`, com as frases da spec (seção 5, mais a frase do bloqueio da seção 3e). O toque chama `abrirConfiguracaoAcessibilidade`;
  - `'sem TOTP: mostra a chave em grupos de 4 e o campo do primeiro código'`: `gerarSegredoTotp` devolve `'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'`, e o texto `'GEZD GNBV GY3T QOJQ GEZD GNBV GY3T QOJQ'` aparece;
  - `'primeiro código certo conclui o passo'` (`confirmarTotp` dá `true`);
  - `'código errado avisa e mantém a chave na tela'`;
  - `'Fazer isso depois continua indo para /inicio'`.
- [ ] **Passo 2: rodar e ver falhar.** Comando: `pnpm --filter mobile test -- primeira-execucao`. Esperado: FAIL.
- [ ] **Passo 3: implementar.**
  - `gerarSegredoTotp`: gera 20 bytes com `SecureRandom`, guarda como "pendente" só na memória do módulo e devolve `Base32.codificar`.
  - `confirmarTotp`: confere com `Totp`. Se bater, grava pelo `Segredo` e descarta o pendente.
  - O passo `responsavel` mostra a frase da spec (seção 3e), a chave, "Conta: App família" e "Tipo: baseada em tempo".
- [ ] **Passo 4: rodar e ver passar.** Comandos: `pnpm --filter mobile test` e Kotlin. Esperado: verde.
- [ ] **Passo 5: commit.** Mensagem: `feat(mobile): primeira execução liga a leitura do WhatsApp e cadastra o responsável`.

### Task 8: teste no aparelho e documentação

- [ ] **Passo 1: gerar o build e instalar** (`memoria.md`, seção 10). Comandos: `cd apps/mobile && ./android/gradlew -p android app:assembleDebug` e `adb install -r …`.
- [ ] **Passo 2: configurar.** Ligar a acessibilidade e cadastrar a chave no Google Authenticator de outro celular.
- [ ] **Passo 3: testar a partir de outro número.**
  - **Mensagens e alertas:**
    - "Bom dia" não gera nada;
    - "Me liga, é urgente" pode notificar se a IA disser golpe;
    - o caso-base em duas mensagens com a conversa aberta fecha o WhatsApp e abre o bloqueio;
    - rolar a conversa não gera uma segunda notificação.
  - **Bloqueio:**
    - abrir o WhatsApp ou o SMS volta para o bloqueio;
    - "Ligar para o Pedro" disca;
    - o código do autenticador libera;
    - depois de liberar, o WhatsApp abre normalmente.
- [ ] **Passo 4: README.**
  - Seção "Proteção do WhatsApp", com:
    - como ligar a acessibilidade;
    - o cadastro no Google Authenticator;
    - a liberação.
  - Limitações:
    - desligar a acessibilidade contorna o bloqueio;
    - a One UI pode desligar o serviço para economizar bateria;
    - a tela do WhatsApp muda entre versões.
  - Commit: `docs: proteção do WhatsApp no README`.
- [ ] **Passo 5:** atualizar o `memoria.md`, que fica fora do git.
