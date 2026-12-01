# Tela de bloqueio própria — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a tela travada da Samsung por uma tela nossa (`/bloqueio`) que mostra hora, bateria, internet,
lanterna, ligação perdida e "Há mensagens no WhatsApp", e abre com um toque.

**Architecture:** A trava do Android fica em "Nenhum". O `VigiaService` ouve `SCREEN_OFF` e abre
`saposidosos://bloqueio`, para a tela já estar lá ao acender. Um `NotificationListenerService` novo só responde se
há notificação ativa do WhatsApp. A primeira execução ganha dois passos antes de "Prender o celular".

**Tech Stack:** Kotlin (módulo Expo `protecao-android`, JUnit), Expo Router + React Native (Jest +
Testing Library), config plugin do Expo.

**Spec:** `docs/superpowers/specs/2026-11-30-tela-bloqueio-design.md`
**Mockup:** quadro 7a, https://claude.ai/artifact/BX6C9m4yFtcrqHQwjKAN7r#artboard-Bloqueio

## Global Constraints

- Visual do Launcher Sênior (`src/temaSenior.ts`): relógio `texto.clock` (72), data `texto.body` (24), nada abaixo
  de 18 px, alvos ≥ 72 px, "Abrir" com 112 px de altura, fundo `cor.surface`, cartão WhatsApp em `fn-mensagens`.
- Só toques simples: nada de arrastar, deslizar ou toque longo na tela de bloqueio.
- Textos exatos: "Abrir", "Há mensagens no WhatsApp", "Toque para abrir", "Nenhum aviso novo", "Ligar de volta".
- O ouvinte de notificações nunca lê título nem texto, e não guarda nada além de sim/não.
- APK de teste no aparelho: sempre `assembleRelease`.
- Testes JS: `pnpm --filter mobile test` (ou `cd apps/mobile && pnpm test -- <arquivo>`).
  Testes Kotlin: `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest --tests '*<Classe>Test'`.

## Review Focus

1. **Tela apaga pelo sensor de proximidade durante a ligação:** a tela de bloqueio não pode abrir (o teste de
   `deveMostrarTelaBloqueio` com `emLigacao = true` cobre; Task 1).
2. **Alarme tocando quando a tela apaga:** a tela de bloqueio não abre por cima do alarme (Task 1, `alarmeTocando`).
3. **Bloqueio de mensagens ativo (golpe pausou o WhatsApp):** o cartão "Há mensagens no WhatsApp" não aparece,
   como o bloco WhatsApp some da tela inicial (Task 6, teste `esconde o WhatsApp com mensagens bloqueadas`).
4. **Nativo falhando** (`temMensagemWhatsapp` ou `perdidaDeContato` lançam): a tela mostra "Nenhum aviso novo" e
   "Abrir" funciona (Task 6, teste `nativo falhando não prende`).
5. **Voltar do WhatsApp aberto pela tela de bloqueio:** cai em `/inicio`, não em `/bloqueio` (Task 6, teste
   `cartão do WhatsApp troca para o início antes de abrir`).

---

### Task 1: Decisões puras (quando abrir, o que conta como mensagem)

**Files:**
- Create: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/DecisaoTelaBloqueio.kt`
- Test: `apps/mobile/modules/protecao-android/android/src/test/java/com/saposidosos/protecao/DecisaoTelaBloqueioTest.kt`

**Interfaces:**
- Produces:
  - `data class EntradaTelaBloqueio(val ativo: Boolean, val ehTelaInicial: Boolean, val emLigacao: Boolean, val alarmeTocando: Boolean, val comSenha: Boolean)`
  - `fun deveMostrarTelaBloqueio(e: EntradaTelaBloqueio): Boolean`: `true` só com `ativo && ehTelaInicial && !emLigacao && !alarmeTocando && !comSenha`.
  - `fun ehMensagemWhatsapp(pacote: String, resumoDeGrupo: Boolean, fixa: Boolean): Boolean`: `pacote == "com.whatsapp" && !resumoDeGrupo && !fixa`.

- [ ] **Step 1: Escrever os testes**
  - `mostraComTudoCerto`: todas as condições favoráveis → `true`.
  - `naoMostraInativo`, `naoMostraSemSerTelaInicial`, `naoMostraEmLigacao`, `naoMostraComAlarmeTocando`,
    `naoMostraComSenha`: cada uma com só aquela condição desfavorável → `false`.
  - `mensagemDoWhatsapp` → `true`; `outroApp` (`"com.android.chrome"`) → `false`; `resumoDeGrupoNaoConta` → `false`;
    `fixaNaoConta` → `false`.
- [ ] **Step 2: Rodar e ver falhar** — `./gradlew :protecao-android:testDebugUnitTest --tests '*DecisaoTelaBloqueioTest'` → erro de compilação (símbolos não existem).
- [ ] **Step 3: Implementar as duas funções** em `DecisaoTelaBloqueio.kt`.
- [ ] **Step 4: Rodar de novo** → PASS.
- [ ] **Step 5: Commit** — `feat(protecao): decide quando abrir a tela de bloqueio`

### Task 2: Lembrar se a trava do Android apareceu

**Files:**
- Modify: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/EstadoLauncher.kt`
- Test: `apps/mobile/modules/protecao-android/android/src/test/java/com/saposidosos/protecao/EstadoLauncherTest.kt`

**Interfaces:**
- Produces: `var EstadoLauncher.viuTravaDoAndroid: Boolean` (chave `viuTravaDoAndroid`, padrão `false`, grava com `apply()`).

- [ ] **Step 1: Teste** `viuTravaComecaFalsoEGuarda`: novo `EstadoLauncher(FakePrefs())` → `false`; após `= true` → `true`; após `= false` → `false`.
- [ ] **Step 2: Rodar e ver falhar** (`*EstadoLauncherTest`).
- [ ] **Step 3: Implementar a propriedade.**
- [ ] **Step 4: Rodar** → PASS.
- [ ] **Step 5: Commit** — `feat(protecao): lembra se a trava do Android apareceu`

### Task 3: Ouvinte de notificações e funções nativas novas

**Files:**
- Create: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/OuvinteNotificacoes.kt`
- Modify: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/ProtecaoAndroidModule.kt`
- Modify: `apps/mobile/modules/protecao-android/src/ProtecaoAndroid.types.ts`, `src/ProtecaoAndroidModule.ts`, `index.ts`
- Modify: `apps/mobile/modules/protecao-android/plugin/index.ts`
- Test: `apps/mobile/modules/protecao-android/plugin/__tests__/plugin.test.ts`

**Interfaces:**
- Consumes: `ehMensagemWhatsapp` (Task 1), `viuTravaDoAndroid` (Task 2).
- Produces (JS, exportados por `modules/protecao-android`):
  - `temMensagemWhatsapp(): boolean`: `OuvinteNotificacoes.instancia?.activeNotifications` filtradas por
    `ehMensagemWhatsapp(sbn.packageName, (n.flags and FLAG_GROUP_SUMMARY) != 0, sbn.isOngoing)`; sem instância ou
    com erro → `false`.
  - `acessoNotificacoesLigado(): boolean`: `NotificationManagerCompat.getEnabledListenerPackages(context).contains(packageName)`.
  - `abrirAcessoNotificacoes(): void`: `Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS` (via `abrirTela`).
  - `type EstadoTrava = { comSenha: boolean; viuTrava: boolean }` e `estadoTrava(): EstadoTrava`
    (`KeyguardManager.isDeviceSecure` e `EstadoLauncher.viuTravaDoAndroid`).
  - `abrirTravaDoAndroid(): void`: zera `viuTravaDoAndroid` e abre `Settings.ACTION_SECURITY_SETTINGS`.
- `OuvinteNotificacoes : NotificationListenerService` guarda `instancia` em `onListenerConnected` e zera em
  `onListenerDisconnected`. Não sobrescreve `onNotificationPosted` (não lê nada).
- Plugin: serviço `com.saposidosos.protecao.OuvinteNotificacoes`, `android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"`,
  `android:exported="true"`, `android:label="@string/ouvinte_nome"` ("Sapos Idosos: avisar das mensagens", em `res/values/strings.xml` do módulo),
  intent-filter `android.service.notification.NotificationListenerService`.

- [ ] **Step 1: Teste do plugin** `registra o ouvinte de notificações`: acha o serviço pelo nome, confere permissão,
  `exported` e a action do intent-filter.
- [ ] **Step 2: Rodar e ver falhar** — `cd apps/mobile && pnpm test -- plugin`.
- [ ] **Step 3: Registrar o serviço no plugin** (com `registrar`, como o `VigiaService`).
- [ ] **Step 4: Rodar** → PASS.
- [ ] **Step 5: Criar `OuvinteNotificacoes.kt`, as funções no módulo e os tipos/exportações JS.**
- [ ] **Step 6: Compilar** — `cd apps/mobile/android && ./gradlew :protecao-android:compileDebugKotlin` → BUILD SUCCESSFUL;
  `cd apps/mobile && pnpm tsc --noEmit` → sem erros.
- [ ] **Step 7: Commit** — `feat(protecao): ouvinte de notificações do WhatsApp e estado da trava`

### Task 4: O vigia abre a tela de bloqueio

**Files:**
- Modify: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/VigiaService.kt`
- Modify: `apps/mobile/app/+native-intent.tsx`
- Test: `apps/mobile/__tests__/native-intent.test.ts`

**Interfaces:**
- Consumes: `deveMostrarTelaBloqueio` (Task 1), `viuTravaDoAndroid` (Task 2), `AlarmeSomService.idTocando()`.
- Produces: o link `saposidosos://bloqueio` abre a rota `/bloqueio` (criada na Task 6).

- [ ] **Step 1: Teste** em `native-intent.test.ts`: `redirectSystemPath({ path: 'saposidosos://bloqueio', initial: false })` → `'/bloqueio'`.
- [ ] **Step 2: Rodar e ver falhar** — `pnpm test -- native-intent`.
- [ ] **Step 3: Acrescentar `'bloqueio'` em `PERMITIDAS`.**
- [ ] **Step 4: Rodar** → PASS.
- [ ] **Step 5: Receptor no vigia.** Em `onServiceConnected`, `registerReceiver` de um `BroadcastReceiver` com
  `ACTION_SCREEN_OFF` e `ACTION_SCREEN_ON` (no Android 13+, `RECEIVER_NOT_EXPORTED`). Remover em `onUnbind` e
  `onDestroy` (protegido contra remover duas vezes).
  - `SCREEN_OFF`: se `deveMostrarTelaBloqueio(EntradaTelaBloqueio(estado.ativo, ehTelaInicialPadrao(), emLigacao(), AlarmeSomService.idTocando() != null, keyguard.isDeviceSecure))`,
    abre `saposidosos://bloqueio` como `mostrarAviso` faz (try/catch com `Log.w`).
  - `SCREEN_ON`: `EstadoLauncher.viuTravaDoAndroid = keyguard.isKeyguardLocked && !keyguard.isDeviceSecure`.
- [ ] **Step 6: Compilar** — `./gradlew :protecao-android:compileDebugKotlin` → BUILD SUCCESSFUL.
- [ ] **Step 7: Commit** — `feat(protecao): vigia abre a tela de bloqueio quando a tela apaga`

### Task 5: Separar relógio, faixa e perdida da tela inicial

Só mover código: `inicio.tsx` continua igual por fora.

**Files:**
- Create: `apps/mobile/src/componentes/FaixaCelular.tsx`, `apps/mobile/src/componentes/CartaoPerdida.tsx`, `apps/mobile/src/agora.ts`
- Modify: `apps/mobile/app/inicio.tsx`
- Test: `apps/mobile/__tests__/inicio.test.tsx` (já existe; só precisa continuar passando)

**Interfaces:**
- Produces:
  - `useAgora(): Date` e `formatarRelogio(d: Date): { hora: string; data: string }` em `src/agora.ts` (a mesma
    formatação `pt-BR` de hoje, com a data começando em maiúscula).
  - `FaixaCelular({ abrirInternet?: () => void })`: bateria, internet e lanterna. Sem `abrirInternet`, a internet só
    mostra (não é botão). Usa `useEstadoCelular` e `useLanterna` por dentro.
  - `type Perdida = { nome: string; numero: string; quantidade: number }`, `usePerdida(): Perdida | null` e
    `CartaoPerdida({ perdida, aoLigar }: { perdida: Perdida; aoLigar: () => void })` em `CartaoPerdida.tsx`.
  - `inicio.tsx` usa `<FaixaCelular abrirInternet={() => router.push('/internet')} />` e
    `<CartaoPerdida perdida={perdida} aoLigar={() => router.push({ pathname: '/ligar', params: { numero } })} />`.

- [ ] **Step 1: Rodar `pnpm test -- inicio` antes** → PASS (base).
- [ ] **Step 2: Mover o código** para os três arquivos e importar em `inicio.tsx`.
- [ ] **Step 3: Rodar `pnpm test -- inicio` e `pnpm tsc --noEmit`** → PASS, sem erros.
- [ ] **Step 4: Commit** — `refactor(mobile): faixa do celular e cartão da perdida reaproveitáveis`

### Task 6: A tela `/bloqueio`

**Files:**
- Create: `apps/mobile/app/bloqueio.tsx`, `apps/mobile/src/mensagensWhatsapp.ts`
- Test: `apps/mobile/__tests__/bloqueio.test.tsx`

**Interfaces:**
- Consumes: Tasks 3 e 5; `estadoBloqueio()` (mensagens pausadas); `atalhos` (abrir o WhatsApp) de `src/atalhos.ts`.
- Produces: `useMensagemWhatsapp(): boolean` em `src/mensagensWhatsapp.ts`: `temMensagemWhatsapp()` relido ao
  ganhar foco e quando o app volta a `active`; erro → `false`.

Layout do quadro 7a, de cima para baixo: hora e data centralizadas; `<FaixaCelular />` sem `abrirInternet`; os
avisos; "Abrir". `BackHandler` devolve `true` com a tela em foco.

- [ ] **Step 1: Testes** (mocks de `expo-router` e `../modules/protecao-android` como em `inicio.test.tsx`):
  - `mostra hora, data e Abrir`: textos da hora e da data presentes; `Abrir` presente.
  - `Abrir vai para o início`: tocar em "Abrir" → `router.replace('/inicio')`.
  - `mostra a perdida e liga de volta`: `perdidaDeContato` devolve Ana → "Ana ligou" presente; tocar em
    "Ligar de volta" → `router.replace('/inicio')` e depois `router.push({ pathname: '/ligar', params: { numero } })`.
  - `mostra Há mensagens no WhatsApp`: `temMensagemWhatsapp` → `true` → "Há mensagens no WhatsApp" e
    "Toque para abrir" presentes.
  - `cartão do WhatsApp troca para o início antes de abrir`: tocar no cartão → `router.replace('/inicio')` chamado
    antes de abrir o WhatsApp (`abrirApp('com.whatsapp')`).
  - `esconde o WhatsApp com mensagens bloqueadas`: `temMensagemWhatsapp` → `true` e `estadoBloqueio` →
    `{ bloqueado: true, ... }` → sem o cartão.
  - `sem avisos mostra Nenhum aviso novo`.
  - `nativo falhando não prende`: `temMensagemWhatsapp` e `perdidaDeContato` lançam → "Nenhum aviso novo" e
    "Abrir" funciona.
  - `a lanterna alterna`: tocar em "Lanterna" chama `definirLanterna(true)`.
  - `internet não abre nada`: a parte "Internet" não tem papel de botão.
- [ ] **Step 2: Rodar e ver falhar** — `pnpm test -- bloqueio.test` → módulo `app/bloqueio` não existe.
- [ ] **Step 3: Implementar `useMensagemWhatsapp` e `app/bloqueio.tsx`.**
- [ ] **Step 4: Rodar** → PASS; `pnpm tsc --noEmit` sem erros.
- [ ] **Step 5: Commit** — `feat(mobile): tela de bloqueio do launcher`

### Task 7: Dois passos novos no preparo

**Files:**
- Modify: `apps/mobile/app/primeira-execucao.tsx`
- Test: `apps/mobile/__tests__/primeira-execucao.test.tsx`

**Interfaces:**
- Consumes: `estadoTrava`, `abrirTravaDoAndroid`, `acessoNotificacoesLigado`, `abrirAcessoNotificacoes` (Task 3).

Ordem depois das proteções: assistente → **senha** → **mensagens** → "Prender o celular". Os dois passos só
aparecem com o bloqueio desligado (`!(vigia.ativo && vigia.vigiaLigado)`): com o celular preso, o app não abre
configurações. Os dois relêem o estado ao voltar ao app (`AppState` `active`), como o passo do vigia.

- **Senha** (pendente quando `comSenha || viuTrava`; sem "Fazer isso depois"):
  título "Tirar a senha da tela"; frase "Assim o celular abre com um toque. Na próxima tela, escolha Nenhum.";
  botão "Abrir a tela de bloqueio" → `abrirTravaDoAndroid()`.
- **Mensagens** (pendente quando `!acessoNotificacoesLigado()` e não pulado nesta execução; `pulouMensagens`
  zerado em `reiniciarPassoBloqueio`): título "Avisar das mensagens"; frase "Para a tela de bloqueio dizer quando
  chegar mensagem no WhatsApp. Ligue o Sapos Idosos na próxima tela."; botões "Ligar o aviso" →
  `abrirAcessoNotificacoes()` e "Fazer isso depois". Depois do primeiro toque, mostra `AJUDA_RESTRITA` e
  "Abrir informações", como "Prender o celular".

- [ ] **Step 1: Testes:**
  - `pede para tirar a senha antes de prender`: proteções e assistente feitas, `estadoTrava` → `{ comSenha: true, viuTrava: false }` → "Tirar a senha da tela"; tocar no botão chama `abrirTravaDoAndroid`.
  - `senha não tem Fazer isso depois`.
  - `viu a trava conta como pendente`: `{ comSenha: false, viuTrava: true }` → "Tirar a senha da tela".
  - `pede o aviso das mensagens depois da senha`: trava ok, `acessoNotificacoesLigado` → `false` → "Avisar das mensagens".
  - `pular mensagens leva a Prender o celular`: tocar em "Fazer isso depois" → "Prender o celular no app".
  - `com o celular preso não mostra os passos novos`: `estadoVigia` → `{ vigiaLigado: true, ativo: true }` → vai para `/inicio`.
- [ ] **Step 2: Rodar e ver falhar** — `pnpm test -- primeira-execucao`.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** → PASS, e a suíte inteira `pnpm test` → PASS.
- [ ] **Step 5: Commit** — `feat(mobile): passos da senha da tela e do aviso de mensagens`

### Task 8: Roteiro no aparelho

**Files:**
- Modify: `docs/roteiro-teste-aparelho.md`

- [ ] **Step 1: Acrescentar a seção "Tela de bloqueio"** com os casos do spec (Testes › No aparelho): apagar e
  acender sem piscar; barra de cima fecha; ligação com a tela apagada; sensor de proximidade durante a ligação;
  alarme com a tela apagada; mensagem do WhatsApp aparece e some depois de lida; trava em "Deslizar" faz o passo
  voltar a ficar pendente.
- [ ] **Step 2: Rodar tudo** — `cd apps/mobile && pnpm test` → PASS; `cd android && ./gradlew :protecao-android:testDebugUnitTest` → BUILD SUCCESSFUL; `./gradlew assembleRelease` → BUILD SUCCESSFUL.
- [ ] **Step 3: Commit** — `docs: roteiro da tela de bloqueio no aparelho`
