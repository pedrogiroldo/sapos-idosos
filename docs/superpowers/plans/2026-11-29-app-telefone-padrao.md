# App como telefone padrão Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer o app virar o Telefone padrão do Android, com telas de ligação nativas (tocando, golpe, chamando, em ligação), aviso de ligação perdida próprio e ligação direta para emergência, sem nenhuma tela do Samsung.

**Architecture:** Um `InCallService` em Kotlin (`SaposInCallService`) mantém um estado único das ligações (`EstadoLigacao`) e abre uma `ChamadaActivity` nativa, que desenha os quatro estados a partir de uma função pura. O JS só pede o papel, liga (via `TelecomManager.placeCall` quando é Telefone padrão) e abre o teclado vindo de `DIAL`. A lógica sem Android (estado da tela, textos, tempo, segunda ligação) fica em arquivos Kotlin puros, testados na JVM.

**Tech Stack:** Expo SDK 58, Expo Modules API (Kotlin), Android Telecom (`InCallService`, `Call`, `CallAudioState`, `RoleManager.ROLE_DIALER`, `TelecomManager.placeCall`), JUnit 4, jest-expo.

**Spec:** `docs/superpowers/specs/2026-11-29-app-telefone-padrao-design.md`. Mockups: https://claude.ai/artifact/BX6C9m4yFtcrqHQwjKAN7r (quadros `1d`, `3a`, `3b` e a nota "Telas de ligação").

## Global Constraints

- Branch `feat/telefone-padrao`; nunca commitar na `main`; não fazer push.
- Gradle: `export JAVA_HOME=/home/ingridy/.jdks/jdk-17.0.20.1+1` e `export ANDROID_HOME=/home/ingridy/Android/Sdk`. A pasta `apps/mobile/android` é gerada por `npx expo prebuild -p android` e nunca é commitada. Testes Kotlin: `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest`. Build: `./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a`. Gradle demora: rodar em primeiro plano com timeout longo.
- Testes JS: `cd apps/mobile && pnpm test` e `npx tsc --noEmit`.
- Código Kotlin novo fica em `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/`. Recursos Android em `apps/mobile/modules/protecao-android/android/src/main/res/`. O manifesto é alterado **só pelo config plugin** (`modules/protecao-android/plugin/index.ts`), com teste em `plugin/__tests__/plugin.test.ts`.
- Nenhuma exceção pode escapar de callbacks do `InCallService` ou da `ChamadaActivity`: `try/catch` com `Log.w("SaposLigacao", …)`.
- **Toque e vibração são do Android:** não declarar `IN_CALL_SERVICE_RINGING`.
- Visual das telas nativas = mockups 1d/3a/3b, com estes valores (tokens do Launcher Sênior):
  - **cores:** `surface #F7F4EE`, `ink #1A1A1A`, `inkMuted #4A463F`, `inkInverse #FFFFFF`, `fnLigar #1E7A46`, `sos #C1121F`, `sosSurface #FBEAEA`, `sosInk #8E0D17`, `surfaceMuted #E3DED3`;
  - **texto:** status 24, nome 44, relação 24, tempo 44, título "Cuidado!" 44, descrição 26, botões 34/30, dica 18;
  - **botões:** principal com 112 de altura, secundário com 88, viva-voz com 96;
  - **outros:** raio 22, avatar 180;
  - **fonte:** Atkinson Hyperlegible Bold/Regular, em `res/font/` a partir de `apps/mobile/assets/fonts/`.
  Sempre clara, sem rolagem, só toques simples.
- Copy exata (pt-BR):
  - **status:** "Estão ligando para você", "Chamando…", "Em ligação com";
  - **avisos:** "Não está nos seus contatos", "Toque uma vez. Não precisa arrastar.", "Cuidado!";
  - **botões:** "Atender", "Recusar", "Não atender", "Atender mesmo assim", "Viva-voz", "Viva-voz ligado", "Desligar";
  - **espera:** "{nome} está esperando";
  - **ligação perdida:** "Você perdeu uma ligação de {nome ou número}" e "Você perdeu {n} ligações".
- Dados de exemplo só inventados (edital).

## Review Focus

1. **A `ChamadaActivity` não abre** (exceção, aparelho barra) → a ligação continua atendível pela notificação de chamada, que tem as ações "Atender" e "Recusar". Teste: `NotificacaoLigacaoTest.notificacaoDeTocandoTemAtenderERecusar` (Task 4).
2. **Quem liga desiste com a tela aberta** → a tela fecha sozinha e nada fica preso. Teste: `TelaLigacaoTest.desconectadaFecha` (Task 1) + roteiro (Task 7).
3. **Emergência com o app como Telefone** → `ligar('190')` usa `ligarComoTelefone`, nunca `Linking.openURL` (que abriria o nosso próprio teclado). Teste: `ligar.test.ts` "telefone padrão liga emergência direto" (Task 3).
4. **Viva-voz mostra o estado real, não o que o botão "acha"** (a rota mudou por Bluetooth ou pelo sistema) → o rótulo segue `CallAudioState`. Teste: `TelaLigacaoTest.vivaVozSegueRotaReal` (Task 1).
5. **Segunda ligação acaba** → a primeira sai da espera sozinha. Teste: `SegundaLigacaoTest.fimDaSegundaTiraPrimeiraDaEspera` (Task 1).

---

### Task 1: Lógica pura das ligações (JVM)

**Files:**
- Create: `.../protecao/TelaLigacao.kt`, `.../protecao/SegundaLigacao.kt`, `.../protecao/TextosLigacao.kt`
- Test: `.../src/test/java/com/saposidosos/protecao/TelaLigacaoTest.kt`, `SegundaLigacaoTest.kt`, `TextosLigacaoTest.kt`

**Interfaces:**
- Produces:
  - `enum class EstadoCall { TOCANDO, DISCANDO, ATIVA, ESPERA, DESCONECTADA }`, mapeado pelo serviço a partir de `Call.STATE_*`.
  - `sealed interface Tela`, com:
    - `Tocando(nome: String?, relacao: String?, numero: String?)`;
    - `Golpe(numero: String?, tipo: String)`;
    - `Chamando(nome: String?, relacao: String?, numero: String?)`;
    - `EmLigacao(nome: String?, relacao: String?, numero: String?, inicioMs: Long, esperando: String?)`;
    - `object Fechar`.
  - `fun telaPara(estado: EstadoCall, decisao: Decisao?, contato: Contato?, numero: String?, inicioMs: Long?, esperando: String?): Tela`. `decisao` só vale para `TOCANDO`:
    - `Decisao.Avisar` → `Golpe` (com o tipo da decisão);
    - `Decisao.Bloquear` → `Fechar`;
    - `DESCONECTADA` → `Fechar`;
    - `DISCANDO` → `Chamando`;
    - `ATIVA` → `EmLigacao`.
  - `fun rotuloVivaVoz(rotaAtual: Int): String`: `"Viva-voz ligado"` se `rotaAtual == CallAudioState.ROUTE_SPEAKER` (valor `8`), senão `"Viva-voz"`. Recebe o `Int` para ficar testável sem Android.
  - `fun formatarTempo(segundos: Long): String`: `mm:ss`; a partir de 1 hora, `h:mm:ss`.
  - `fun textoGolpe(tipo: String): String`: "Esse número " + a descrição de `src/textos.ts` (`DESCRICOES`) em minúscula na primeira letra. Exemplo: `falso_banco` → "Esse número finge ser do banco". Tipo desconhecido usa `outro` ("Esse número já foi denunciado").
  - `fun textoPerdidas(nomeOuNumero: String, quantidade: Int): String`: 1 → "Você perdeu uma ligação de {x}"; n → "Você perdeu {n} ligações".
  - `fun textoEsperando(nome: String): String` → "{nome} está esperando".
  - `SegundaLigacao`:
    - `fun aoAtender(primeiraEstado: EstadoCall): AcaoPrimeira`, onde `enum AcaoPrimeira { ESPERA, ENCERRA }`: `DISCANDO` → `ENCERRA`, `ATIVA` → `ESPERA`;
    - `fun aoTerminarSegunda(primeiraEstado: EstadoCall): Boolean` (tirar da espera?): `ESPERA` → `true`.

- [ ] **Step 1: Testes que falham.**
  - **`TelaLigacaoTest`:**
    - `tocandoContato`;
    - `tocandoDesconhecidoSemNumero` (numero `null` não quebra);
    - `avisarViraGolpe`;
    - `bloquearFecha`;
    - `discandoViraChamando`;
    - `ativaViraEmLigacaoComInicio`;
    - `desconectadaFecha`;
    - `vivaVozSegueRotaReal`: 8 → "Viva-voz ligado"; 1 (earpiece), 2 (bluetooth), 4 (fone) → "Viva-voz".
  - **`TextosLigacaoTest`:**
    - `formatarTempo`: 59 → "00:59", 60 → "01:00", 3600 → "1:00:00";
    - `textoGolpe` para os 7 tipos e para um tipo desconhecido;
    - `textoPerdidas` com 1 e com 3;
    - `textoEsperando`.
  - **`SegundaLigacaoTest`:**
    - `atenderComPrimeiraChamandoEncerra`;
    - `atenderComPrimeiraAtivaPoeEmEspera`;
    - `fimDaSegundaTiraPrimeiraDaEspera`;
    - `fimDaSegundaSemEsperaNaoFazNada`.
- [ ] **Step 2:** `./gradlew :protecao-android:testDebugUnitTest` → FAIL (classes não existem). Se `apps/mobile/android` não existir, rodar antes `npx expo prebuild -p android`.
- [ ] **Step 3:** Implementar os três arquivos, sem import de `android.*`. As constantes de rota ficam como `Int` locais com comentário.
- [ ] **Step 4:** Rodar de novo → PASS.
- [ ] **Step 5:** Commit `feat(protecao-android): lógica pura das telas de ligação`.

---

### Task 2: Papel de Telefone, manifesto e funções nativas

**Files:**
- Modify: `apps/mobile/modules/protecao-android/plugin/index.ts`, `.../plugin/__tests__/plugin.test.ts`
- Modify: `.../protecao/ProtecaoAndroidModule.kt`, `.../src/ProtecaoAndroidModule.ts`, `apps/mobile/modules/protecao-android/index.ts`
- Create (vazios, só para o manifesto compilar; preenchidos nas Tasks 4–6): `.../protecao/SaposInCallService.kt`, `.../protecao/ChamadaActivity.kt`, `.../protecao/PerdidasReceiver.kt`

**Interfaces:**
- **Manifesto (plugin):**
  - **serviço:** `com.saposidosos.protecao.SaposInCallService`, exported, permission `android.permission.BIND_INCALL_SERVICE`, intent-filter `android.telecom.InCallService`, meta-data `android.telecom.IN_CALL_SERVICE_UI` = `true` (e **nenhum** `IN_CALL_SERVICE_RINGING`);
  - **activity:** `com.saposidosos.protecao.ChamadaActivity`, exported `false`, `showWhenLocked`/`turnScreenOn` `true`, `launchMode` `singleInstance`, `excludeFromRecents` `true`, `taskAffinity` `com.saposidosos.app.chamada`, `screenOrientation` `portrait`;
  - **receiver:** `com.saposidosos.protecao.PerdidasReceiver` para `android.telecom.action.SHOW_MISSED_CALLS_NOTIFICATION`. O implementador confere na documentação atual se o receiver precisa ser exported e qual permissão o protege; anote no relatório;
  - **intent-filters de `DIAL` na `MainActivity`** (categoria `DEFAULT`): um só com a ação `android.intent.action.DIAL`, e outro com `DIAL` mais `<data android:scheme="tel"/>`;
  - **permissão:** `android.permission.WAKE_LOCK`;
  - tudo idempotente (rodar o plugin duas vezes não duplica).
- **JS (`modules/protecao-android/index.ts`):**
  - `ehTelefonePadrao(): boolean`;
  - `pedirPapelTelefone(): Promise<boolean>`, no mesmo molde de `pedirPapelTriagem`, com outro request code;
  - `ligarComoTelefone(numero: string): boolean`: `TelecomManager.placeCall(Uri.fromParts("tel", numero, null), Bundle())`. Devolve `false` sem o papel ou em `SecurityException`/erro, e nunca lança.

- [ ] **Step 1: Testes do plugin que falham.** Cada item acima aparece no manifesto gerado, `IN_CALL_SERVICE_RINGING` não aparece, rodar duas vezes não duplica, e os filtros `HOME` e `MAIN`/`LAUNCHER` existentes continuam.
- [ ] **Step 2:** `cd apps/mobile && pnpm test -- plugin` → FAIL.
- [ ] **Step 3:** Implementar o plugin, as três funções Kotlin no módulo (`RoleManager.ROLE_DIALER`, `TelecomManager.placeCall`) e as declarações/exports JS. As três classes novas ficam como esqueletos que compilam (`class SaposInCallService : InCallService()` vazio etc.).
- [ ] **Step 4:** `pnpm test` → PASS; `npx tsc --noEmit` limpo; `npx expo prebuild -p android && cd android && ./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a` → `BUILD SUCCESSFUL`.
- [ ] **Step 5:** Commit `feat(protecao-android): papel de Telefone padrão e manifesto do discador`.

---

### Task 3: Primeira execução, ligar e teclado vindo de DIAL (JS)

**Files:**
- Modify: `apps/mobile/src/estadoPermissoes.ts`, `apps/mobile/app/primeira-execucao.tsx`, `apps/mobile/src/ligar.ts`, `apps/mobile/app/ligar.tsx`, `apps/mobile/app/discar.tsx`
- Test: `apps/mobile/__tests__/primeira-execucao.test.tsx`, `__tests__/inicio.test.tsx` (se precisar ajustar mocks), `__tests__/ligar.test.ts`, `__tests__/ligar-tela.test.tsx`, `__tests__/discar.test.tsx`

**Interfaces:**
- Consumes: `ehTelefonePadrao`, `pedirPapelTelefone`, `ligarComoTelefone` (Task 2).
- **`estadoPermissoes.ts`:**
  - `Passo` ganha `'telefone'`, e `ORDEM = ['telaInicial', 'telefone', 'triagem', 'avisar', 'encerrar']`;
  - `estadoPermissoes()` lê `telefone: ehTelefonePadrao()` e `triagem: temPapelTriagem() || ehTelefonePadrao()`;
  - `executarPasso('telefone')`: até 2 pedidos com `pedirPapelTelefone()`, como a triagem; depois disso, `abrirConfiguracao('android.settings.MANAGE_DEFAULT_APPS_SETTINGS')`.
- **`primeira-execucao.tsx`:** `PASSOS.telefone = { frase: 'Usar este app para as ligações', botao: 'Ativar' }`.
- **`ligar.ts`:** se `ehTelefonePadrao()`, para **qualquer** número (inclusive emergência): pede `CALL_PHONE` se faltar, chama `ligarComoTelefone(limpo)` e, se devolver `false`, lança `Error('nao-ligou')`. Não usa `Linking` nem `IntentLauncher` nesse caminho, porque `ACTION_DIAL` cairia no nosso teclado. Sem o papel, o comportamento atual não muda.
- **`app/ligar.tsx`:** quando `ehTelefonePadrao()`, depois de `ligar` resolver, chama `router.dismissTo('/contatos')` em vez de mostrar "Chamando…", porque a tela nativa 3a assume. A falha continua mostrando "Não deu para ligar. Tente de novo.".
- **`app/discar.tsx`:** aceita `?numero=` (vindo de `DIAL` com `tel:`). Os caracteres válidos entram como já digitados, limitados a 15.
- **`DIAL`:** a rota React que abre com `DIAL` é `/discar`. Com o link `saposidosos://discar?numero=…`, o expo-router resolve sozinho. Se o `DIAL` chegar à `MainActivity` sem virar rota, o implementador traduz em `app/+native-intent.tsx` (API do expo-router para reescrever intents nativos): `tel:X` → `/discar?numero=X`. Confira na doc do expo-router SDK 58.

- [ ] **Step 1: Testes que falham.**
  - **`primeira-execucao`:** o passo "Usar este app para as ligações" aparece depois do da tela inicial; "Ativar" chama `pedirPapelTelefone`; na terceira vez abre `MANAGE_DEFAULT_APPS_SETTINGS`.
  - **Estado:** com `ehTelefonePadrao` → `true` e `temPapelTriagem` → `false`, o passo triagem conta como feito.
  - **`ligar.test.ts`:**
    - "telefone padrão liga direto": `ligar('11987654321')` → `ligarComoTelefone('11987654321')`, sem `startActivityAsync` e sem `openURL`;
    - "telefone padrão liga emergência direto": `ligar('(190)')` → `ligarComoTelefone('190')`;
    - "telefone padrão que não liga rejeita": `ligarComoTelefone` → `false`, então a promessa rejeita;
    - os testes antigos, sem o papel, continuam passando.
  - **`ligar-tela`:** com o papel, "Sim, ligar" → `dismissTo('/contatos')` e não mostra "Chamando".
  - **`discar`:** com `numero: '11987654321'` na rota, mostra "(11) 98765-4321".
- [ ] **Step 2:** `pnpm test` → FAIL nos novos.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `pnpm test` → PASS; `npx tsc --noEmit` limpo.
- [ ] **Step 5:** Commit `feat(mobile): passo do Telefone padrão, ligar como Telefone e teclado vindo de DIAL`.

---

### Task 4: Serviço de ligação e notificações

**Files:**
- Modify: `.../protecao/SaposInCallService.kt`, `.../protecao/TriagemService.kt`, `.../protecao/AlertaNotificacao.kt` (só `podeAvisar`, se o canal novo entrar na conferência)
- Create: `.../protecao/EstadoLigacao.kt`, `.../protecao/NotificacaoLigacao.kt`, `.../protecao/AcoesLigacaoReceiver.kt`
- Test: `.../src/test/java/com/saposidosos/protecao/NotificacaoLigacaoTest.kt`

**Interfaces:**
- Consumes: Task 1 (`telaPara`, `SegundaLigacao`, `EstadoCall`, `Tela`); `ContatosLocais.acharPorNumero`, `TriagemService.base`, `decidir` (já existem).
- Produces:
  - **`object EstadoLigacao`**, a fonte única do que a tela mostra:
    - `var tela: Tela` (começa `Tela.Fechar`) e `var rotaAudio: Int`;
    - `fun observar(ouvinte: () -> Unit): () -> Unit`, que devolve a função de cancelar a observação;
    - `fun atender()`, `fun recusar()`, `fun desligar()`, `fun alternarVivaVoz()`, que agem na `Call` em foco pelo serviço, nunca lançam e ignoram uma segunda chamada no mesmo estado.
  - **Notificações (`NotificacaoLigacao`):**
    - canal `ligacao` de importância alta;
    - "tocando" e "golpe": tela cheia apontando para a `ChamadaActivity`, categoria `CALL`, com ações **Atender** e **Recusar** que chamam o `AcoesLigacaoReceiver` (no golpe, os rótulos são "Atender mesmo assim" e "Não atender");
    - "chamando" e "em ligação": notificação contínua (ongoing) que abre a `ChamadaActivity`;
    - tudo cancelado em `Fechar`;
    - os builders são funções puras de dados, testáveis na JVM: `fun acoesPara(tela: Tela): List<String>`, que devolve os rótulos.
  - **`SaposInCallService`:**
    - **`onCallAdded`:** em ligação recebida, calcula o contato e a decisão de golpe (`decidir` com a regra e a base atuais). Com `Bloquear`, faz `call.reject(false, null)` e mais nada. Com `Avisar`, faz `TelecomManager.silenceRinger()`.
    - **Tela:** atualiza `EstadoLigacao.tela` via `telaPara`. Abre a `ChamadaActivity` direto (`startActivity` com `FLAG_ACTIVITY_NEW_TASK`) **sempre** que a tela não for `Fechar`, e posta a notificação certa.
    - **Durante a ligação:** acompanha `Call.Callback.onStateChanged` e `onCallAudioStateChanged`.
    - **Segunda ligação:** usa `SegundaLigacao`, com `hold`, `unhold` e `disconnect`.
    - **`onCallRemoved`:** recalcula a tela e, se não sobrar ligação, faz `Fechar` e cancela tudo.
    - **Erros:** todos os callbacks ficam em `try/catch`, com log `SaposLigacao`.
  - **`TriagemService`:** quando o app é o Telefone padrão (`RoleManager.isRoleHeld(ROLE_DIALER)`), em `Decisao.Avisar` **não** chama `AlertaNotificacao.mostrar` nem abre o alerta React. Continua respondendo `setSilenceCall(true)`. `Bloquear` não muda.

- [ ] **Step 1: Teste que falha** `NotificacaoLigacaoTest`:
  - `notificacaoDeTocandoTemAtenderERecusar` (`acoesPara(Tela.Tocando(...))` == `["Atender", "Recusar"]`);
  - `golpeTemNaoAtenderEAtenderMesmoAssim`;
  - `emLigacaoNaoTemAcoesDeAtender`.
- [ ] **Step 2:** `./gradlew :protecao-android:testDebugUnitTest` → FAIL.
- [ ] **Step 3:** Implementar `EstadoLigacao`, `NotificacaoLigacao`, `AcoesLigacaoReceiver` (registrado pelo plugin: acrescente-o ao manifesto e ao teste do plugin, não exported), o serviço e a mudança na triagem.
- [ ] **Step 4:** Testes Kotlin → PASS; `pnpm test` (plugin) → PASS; build release → `BUILD SUCCESSFUL`.
- [ ] **Step 5:** Commit `feat(protecao-android): serviço de ligação com golpe, segunda ligação e notificações`.

---

### Task 5: Tela de ligação nativa

**Files:**
- Modify: `.../protecao/ChamadaActivity.kt`
- Create: `apps/mobile/modules/protecao-android/android/src/main/res/values/cores_ligacao.xml`, `res/values/dimens_ligacao.xml`, `res/font/atkinson_hyperlegible_regular.ttf`, `res/font/atkinson_hyperlegible_bold.ttf` (copiados de `apps/mobile/assets/fonts/`), e o layout (XML em `res/layout/` ou views em código, à escolha)

**Interfaces:**
- Consumes: `EstadoLigacao` (Task 4); `rotuloVivaVoz`, `formatarTempo`, `textoGolpe`, `textoEsperando` (Task 1).

- [ ] **Step 1:** Implementar a `ChamadaActivity` seguindo os mockups e os valores das Global Constraints:
  - **atualização:** observa `EstadoLigacao` em `onStart` e para em `onStop`;
  - **`Tocando` (1d):** inicial num círculo de 180 (`fnMensagens #1F4FB8`, ou ícone de pessoa com contorno quando não é contato), nome, relação, ou o número e "Não está nos seus contatos". Botões "Atender" (`fnLigar`, 112) e "Recusar" (contorno 3 `sos`, 88). Dica embaixo;
  - **`Golpe` (3b):** fundo `sosSurface`, círculo `sos` com ícone de alerta, "Cuidado!" em `sosInk`, `textoGolpe`, número. Botões "Não atender" (`sos`, 112) e "Atender mesmo assim" (contorno `ink`, 88);
  - **`Chamando` e `EmLigacao` (3a):** status, contato e, em `EmLigacao`, o tempo atualizado a cada segundo e a linha `textoEsperando` quando houver alguém esperando. "Viva-voz" (96, contorno 3 `ink`; com o viva-voz ligado, fundo `ink` e texto `inkInverse`, rótulo de `rotuloVivaVoz`) e "Desligar" (`sos`, 112);
  - **`Fechar`:** `finish()`;
  - **proximidade:** `PROXIMITY_SCREEN_OFF_WAKE_LOCK` adquirido em `Chamando`/`EmLigacao` com a rota diferente de `ROUTE_SPEAKER`, e liberado nos outros casos e em `onStop`;
  - **voltar:** ignorado em `Tocando`/`Golpe`; em `Chamando`/`EmLigacao`, `moveTaskToBack(true)`;
  - **botões:** desabilitados depois do primeiro toque até a tela mudar de estado;
  - **ícones:** desenhados em vector drawables simples (telefone, X, alto-falante, alerta, pessoa), sempre com texto ao lado.
- [ ] **Step 2:** Build release → `BUILD SUCCESSFUL`; `./gradlew :protecao-android:testDebugUnitTest` → PASS.
- [ ] **Step 3:** Instalar no Samsung (`adb -s RQCX907G5ET install -r …/app-release.apk`) e conferir só que o app abre. As ligações ficam para a Task 7.
- [ ] **Step 4:** Commit `feat(protecao-android): tela de ligação nativa (tocando, golpe, chamando, em ligação)`.

---

### Task 6: Aviso de ligação perdida

**Files:**
- Modify: `.../protecao/PerdidasReceiver.kt`, `.../protecao/ProtecaoAndroidModule.kt`, `.../src/ProtecaoAndroidModule.ts`, `apps/mobile/modules/protecao-android/index.ts`, `apps/mobile/app/ligar.tsx`, `apps/mobile/__tests__/ligar-tela.test.tsx`
- Create: `.../protecao/NotificacaoPerdidas.kt`
- Test: `.../src/test/java/com/saposidosos/protecao/TextosLigacaoTest.kt` (já cobre o texto)

**Interfaces:**
- Consumes: `textoPerdidas` (Task 1), `ContatosLocais.acharPorNumero`.
- O receiver recebe o broadcast do Android com a contagem (`TelecomManager.EXTRA_NOTIFICATION_COUNT`) e o número (`EXTRA_NOTIFICATION_PHONE_NUMBER`). Ele posta uma notificação no canal `perdidas`:
  - **texto:** `textoPerdidas`, com nome do contato ou número formatado;
  - **ao tocar:** abre `saposidosos://ligar?numero=<número>` (rota React `/ligar`) e cancela o aviso;
  - **contagem 0:** cancela o aviso.

  O app também cancela o aviso ao abrir a tela de confirmação: o módulo ganha `cancelarAvisoPerdidas(): void` (JS em `modules/protecao-android/index.ts`), chamado no início de `app/ligar.tsx`, com um teste a mais em `__tests__/ligar-tela.test.tsx`.
- Recusadas pelo idoso e bloqueadas como golpe não contam. O Android já não as conta como perdidas; confirmar no aparelho.

- [ ] **Step 1: Teste que falha** em `ligar-tela.test.tsx`: abrir a tela chama `cancelarAvisoPerdidas` uma vez; se ela lançar, a tela abre normalmente.
- [ ] **Step 2:** `pnpm test -- ligar-tela` → FAIL.
- [ ] **Step 3:** Implementar o receiver, a notificação e a função. `pnpm test` → PASS; build release → `BUILD SUCCESSFUL`.
- [ ] **Step 4:** Commit `feat(protecao-android): aviso próprio de ligação perdida`.

---

### Task 7: Roteiro no Samsung

Precisa da Ingridy com o Samsung e outro celular.

**Files:**
- Modify: `docs/roteiro-teste-aparelho.md`

- [ ] **Step 1:** Instalar o build release, abrir o app e passar pela primeira execução até "Usar este app para as ligações". Aceitar e conferir em `adb shell cmd role get-role-holders android.app.role.DIALER` → `com.saposidosos.app`.
- [ ] **Step 2:** Rodar com a Ingridy, acompanhando o log `SaposLigacao`, e anotar sim/não. Em **todos** os casos o critério extra é: **nenhuma tela ou pop-up do Samsung**.
  1. recebida com tela ligada, desligada, bloqueada e com outro app na frente;
  2. contato da lista (nome) e desconhecido;
  3. número de golpe (do painel de demo) → 3b, sem toque;
  4. regra "bloquear" → não toca nada;
  5. atender, recusar, não atender e atender mesmo assim;
  6. ligação feita para contato e pelo teclado → 3a "Chamando…" → "Em ligação com";
  7. viva-voz liga e desliga; proximidade apaga e acende;
  8. Bluetooth, se houver fone;
  9. segunda ligação: atender põe a primeira em espera e, quando a segunda acaba, a primeira volta;
  10. quem liga desiste → tela fecha;
  11. ligação perdida → aviso nosso → tocar abre "Ligar para…?";
  12. emergência: **não ligar para 190/192/193 no aparelho** (seria uma chamada real para a central). O caminho fica coberto pelos testes JS da Task 3; no aparelho, só conferir que "Ligar para 190?" aparece e tocar em "Não, voltar";
  13. forçar parada do app no meio de uma ligação → a ligação continua e a tela volta;
  14. reiniciar o aparelho e receber.
- [ ] **Step 3:** Escrever os resultados numa seção nova do roteiro, com modelo e versão do Android.
- [ ] **Step 4:** Commit `docs: roteiro do app como telefone padrão`.
