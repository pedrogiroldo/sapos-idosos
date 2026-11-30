# Wi-Fi no app, bloqueio de telas, alarmes próprios e bateria — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prender o idoso no launcher (vigia por acessibilidade, com saída "Voltar ao celular normal" no painel escondido). Antes disso, dar ao app o que a barra de cima dava: conectar no Wi-Fi e alarmes próprios. E mostrar a bateria enchendo conforme a porcentagem.

**Architecture:** Regras puras ficam em `src/` (TS) e em funções puras Kotlin, todas com teste. O módulo `protecao-android` ganha:
- armazenamento (SharedPreferences, como `ContatosLocais`) de alarmes e do estado do bloqueio;
- agendamento com `AlarmManager.setAlarmClock`, receptores e um serviço de som;
- funções de Wi-Fi (scan e `ACTION_WIFI_ADD_NETWORKS`);
- um `AccessibilityService` (`VigiaService`).

As telas novas são rotas do expo-router no tema Launcher Sênior. A ordem das tarefas segue o spec: o vigia é a última peça a ser ligada.

**Tech Stack:** Expo SDK 58, expo-router, expo-battery (já instalado: `getBatteryStateAsync` / `addBatteryStateListener`), @react-native-community/netinfo, react-native-svg 15.16 (já instalado), Expo Modules API (Kotlin), JUnit 4, jest-expo + @testing-library/react-native.

**Spec:** `docs/superpowers/specs/2026-11-29-wifi-bloqueio-alarmes-bateria-design.md`.

**Mockups:** https://claude.ai/artifact/SzoDFtroWuaC2CzzXg5yVQ. Os quadros 3a–6f são a referência visual; abrir com Play e Tweaks. As notas laranja descrevem os estados.

## Global Constraints

- Android mínimo API 29; sempre build de desenvolvimento (`expo prebuild`, `expo run:android`).
- Gradle com JDK 17: `export JAVA_HOME=~/.sdkman/candidates/java/17.0.13-tem`. Testes Kotlin: `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest`. Se o nome do projeto for outro, usar o que `./gradlew projects` listar.
- Testes JS: `cd apps/mobile && pnpm test`.
- Telas novas usam só `src/temaSenior.ts` (sempre claras, sem `useTema()`). O painel `/demo` continua no tema App família.
- Reaproveitar `src/componentes/Voltar.tsx` (botão "Voltar" preto, que chama `router.back()`) no lugar do "Voltar" com contorno dos mockups.
- Tamanhos:
  - texto ≥ 18px;
  - alvo ≥ 72px (`tamanho.alvoMin`);
  - ação principal 96px (`tamanho.alvoPrincipal`), exceto "Desligar" do alarme tocando, com 112px;
  - cantos `raio.lg` (22).
- Só toques simples: nenhum `onLongPress`, arrastar ou rolar novo. A hora do alarme não usa roda.
- Cores:
  - `fnAlarmes` passa a ser `#A34A00` (5,9:1 com o branco);
  - verde `fnLigar` só para ação positiva;
  - "Sim, apagar" é preto (`ink`);
  - `sos` não aparece nas telas novas.
- Copy: português simples, sem "app", "notificação", "configurações" ou "deslize" para o idoso. As frases exatas estão nas tarefas e vêm dos mockups.
- Hora sempre no formato de 12 horas com o período ("8:00 da noite"):
  - 0–4: da madrugada;
  - 5–11: da manhã;
  - 12–17: da tarde;
  - 18–23: da noite.
- Dados só inventados.
- Nada de `ORDEM` (`src/estadoPermissoes.ts`) muda. Os passos novos ficam fora dela e não mexem na faixa "Protegida".
- Antes de usar uma API (AccessibilityService, `ACTION_WIFI_ADD_NETWORKS`, `setAlarmClock`, expo-battery, PermissionsAndroid), consultar a documentação atual pelo Context7.

## Review Focus

1. **Ligação chegando com o bloqueio ativo:** a tela de chamada do fabricante aparece e atende, sem ser fechada pelo vigia. Testes: `DecisaoVigiaTest.discadorETelaDeChamadaSaoLiberados` e `telaBloqueadaLiberaTudo` (Task 8).
2. **O próprio app quebra ou some com o vigia ligado:** o vigia não pode ficar mandando para o início sem parar. Teste: `ProtecaoCicloTest.suspendeDepoisDeTresInicios` (Task 8).
3. **Alarme "Só uma vez" criado para uma hora que já passou hoje:** toca amanhã, nunca na hora. Teste: `alarmes.test.ts` "só uma vez já passada vai para amanhã" (Task 2), com o par Kotlin `ProximoDisparoTest.umaVezPassadaVaiParaAmanha` (Task 3).
4. **Rede salva mas o celular não troca para ela** (fica nos dados móveis): a 4d não pode dizer "Pronto" sem o Wi-Fi de fato ligado nela. Teste: `wifi-resultado.test.tsx` "salva mas sem trocar dá não deu certo" (Task 7).
5. **"Voltar ao celular normal" sem o vigia ligado** (por exemplo, nunca foi ativado): a escolha da tela inicial abre mesmo assim, sem erro. Teste: `RestaurarCelularTest.semVigiaAbreEscolhaMesmoAssim` (Task 8).

---

### Task 1: Ícone de bateria proporcional e "Carregando"

**Files:**
- Create: `apps/mobile/src/componentes/IconeBateria.tsx`
- Modify: `apps/mobile/src/estadoCelular.ts` (campo `carregando`)
- Modify: `apps/mobile/app/inicio.tsx` (parte da bateria na faixa)
- Modify: `apps/mobile/app/meu-celular.tsx` (cartão da bateria)
- Test: `apps/mobile/__tests__/IconeBateria.test.tsx`, `__tests__/estadoCelular.test.tsx`, `__tests__/inicio.test.tsx`, `__tests__/meu-celular.test.tsx`

**Interfaces:**
- Produces:
  - `IconeBateria({ porcentagem: number | null; carregando: boolean; cor: string; corRaio: string; largura?: number }): JSX.Element` (largura padrão 44);
  - `larguraMiolo(porcentagem: number | null): number`;
  - `EstadoCelular.carregando: boolean`.

- [ ] **Step 1: Write the failing tests**

`IconeBateria.test.tsx`:
- "miolo proporcional": `larguraMiolo(0) === 0`, `larguraMiolo(15) === 2.85`, `larguraMiolo(64) === 12.16`, `larguraMiolo(100) === 19`, `larguraMiolo(null) === 0`, `larguraMiolo(130) === 19`, `larguraMiolo(-5) === 0`.
- "raio só carregando": com `carregando: true` existe o elemento `testID="raio-bateria"`; com `false`, não.

`estadoCelular.test.tsx`:
- "lê carregando": o mock de `getBatteryStateAsync` resolve `BatteryState.CHARGING` (2) → `carregando === true`; `FULL` (3) → `true`; `UNPLUGGED` (1) → `false`.
- o ouvinte `addBatteryStateListener` atualiza o valor.

`inicio.test.tsx`:
- "carregando com 10% não pede carregar": bateria 10 e carregando → aparece "Carregando", e não "Carregar".
- "bateria fraca sem cabo": bateria 10, sem cabo → "Carregar", com a faixa invertida, como hoje.

`meu-celular.test.tsx`:
- carregando → frase "Está carregando".

- [ ] **Step 2: Run them to verify they fail**

Run: `cd apps/mobile && pnpm test -- IconeBateria estadoCelular inicio meu-celular`
Expected: FAIL (módulo `IconeBateria` não existe; `carregando` indefinido).

- [ ] **Step 3: Implement**

`IconeBateria`: SVG com `viewBox="0 0 30 16"`, desenhado como no mockup 5a:
- contorno `<Rect x=1 y=1 w=24 h=14 rx=3.5 strokeWidth=2>`;
- ponta `<Rect x=26 y=5 w=3 h=6 rx=1>`;
- miolo `<Rect x=3.5 y=3.5 h=9 rx=1.5 width={larguraMiolo(p)}>`;
- raio `<Path d="M15 2.5 10 8.6h4.2L11.6 13.5" testID="raio-bateria">`, na cor `corRaio`.

`larguraMiolo`: `19 × clamp(p, 0, 100) / 100`, arredondado em 2 casas.

`estadoCelular`: lê o estado inicial e assina o estado da bateria, com o mesmo padrão try/catch do nível.

`inicio.tsx`, parte da bateria:
- rótulo: `carregando ? 'Carregando' : fraca ? 'Carregar' : null ? 'Bateria' : '64%'`;
- `alerta` (faixa invertida) só quando está fraca e não está carregando;
- o ícone é o `IconeBateria`, com `cor = corTexto` e `corRaio` = o fundo da parte.

`meu-celular.tsx`, frase da bateria:
- carregando: "Está carregando";
- fraca: "Coloque o celular para carregar";
- senão: "Não precisa carregar agora".

Remover os imports `Battery` e `BatteryLow`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/mobile && pnpm test`
Expected: PASS (todos os projetos).

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/src/componentes/IconeBateria.tsx apps/mobile/src/estadoCelular.ts apps/mobile/app/inicio.tsx apps/mobile/app/meu-celular.tsx apps/mobile/__tests__
git commit -m "feat(mobile): bateria enche conforme a porcentagem e mostra Carregando"
```

---

### Task 2: Regras dos alarmes (TS)

**Files:**
- Create: `apps/mobile/src/alarmes.ts`
- Modify: `apps/mobile/modules/protecao-android/src/ProtecaoAndroid.types.ts` (tipos `Alarme`, `Repeticao`)
- Test: `apps/mobile/__tests__/alarmes.test.ts`

**Interfaces:**
- Produces, em `ProtecaoAndroid.types.ts`:
  ```ts
  type Repeticao = 'todoDia' | 'semana' | 'umaVez' | 'dias';
  type Alarme = { id: string; hora: number; minuto: number; repetir: Repeticao; dias: number[]; ligado: boolean };
  ```
- Produces, em `src/alarmes.ts`:
  - `MAX_ALARMES = 4`;
  - `periodo(hora: number): 'da madrugada' | 'da manhã' | 'da tarde' | 'da noite'`;
  - `horaTexto(hora: number, minuto: number): string` ("7:00", "12:30", "8:05");
  - `textoRepeticao(a: Alarme): string`;
  - `proximoDisparo(a: Alarme, agora: Date): Date | null`;
  - `textoProximo(lista: Alarme[], agora: Date): string | null`;
  - `novoId(lista: Alarme[]): string`.

- [ ] **Step 1: Write the failing tests**

Todas as datas são locais. 29/11/2026 é **domingo**; `agora = new Date(2026, 10, 29, 8, 0)`.

- "período por hora": 0 e 4 → "da madrugada"; 5 e 11 → "da manhã"; 12 e 17 → "da tarde"; 18 e 23 → "da noite".
- "hora em 12 h": `horaTexto(0, 0) === '12:00'`, `horaTexto(12, 30) === '12:30'`, `horaTexto(20, 5) === '8:05'`, `horaTexto(7, 0) === '7:00'`.
- "texto da repetição":
  - todoDia → "Todo dia"; semana → "Segunda a sexta"; umaVez → "Só uma vez";
  - dias `[1, 3, 5]` → "Segunda, quarta e sexta";
  - dias `[0]` → "Domingo".
- "todo dia já passado vai para amanhã": 7:00 → `2026-11-30 07:00`.
- "todo dia ainda hoje": 9:00 → `2026-11-29 09:00`.
- "mesma hora e minuto de agora conta como passado": 8:00 → amanhã 8:00.
- "segunda a sexta pula o fim de semana": numa sexta 23:00 (`2026-11-27 23:00`), alarme 7:00 → segunda `2026-11-30 07:00`.
- "só uma vez já passada vai para amanhã": 7:00 → `2026-11-30 07:00`.
- "dias escolhidos": dias `[3]` (quarta), 7:00 → `2026-12-02 07:00`.
- "desligado não tem próximo": `ligado: false` → `null`.
- "texto do próximo":
  - lista com 7:00 todoDia → "Amanhã às 7:00 da manhã";
  - 9:00 → "Hoje às 9:00 da manhã";
  - dias `[3]` 7:00 → "Quarta às 7:00 da manhã";
  - lista vazia ou só desligados → `null`.
- "novoId não repete": `novoId([{ id: 'a1' }, { id: 'a3' }])` não é `'a1'` nem `'a3'`.

- [ ] **Step 2: Run it to verify it fails**

Run: `cd apps/mobile && pnpm test -- alarmes.test`
Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implement `src/alarmes.ts`**

`proximoDisparo`: percorre de hoje até hoje + 7. Para cada dia, monta a data na hora do alarme e aceita o primeiro dia que seja **depois** de `agora` e cujo dia da semana o alarme aceita:
- todoDia e umaVez: qualquer dia;
- semana: 1–5;
- dias: `dias.includes(d)`.

Nomes dos dias: `['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']`.

Na lista, o último item entra com " e " e os outros com ", ". Do segundo dia em diante, o nome fica em minúscula ("Segunda, quarta e sexta").

`textoProximo`: o menor `proximoDisparo` da lista. O prefixo é "Hoje", "Amanhã" ou o nome do dia, seguido de ` às ${horaTexto} ${periodo}`.

`novoId`: `'a' + (maior número dos ids da lista + 1)`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/mobile && pnpm test -- alarmes.test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/src/alarmes.ts apps/mobile/modules/protecao-android/src/ProtecaoAndroid.types.ts apps/mobile/__tests__/alarmes.test.ts
git commit -m "feat(mobile): regras dos alarmes (próximo disparo, período, textos)"
```

---

### Task 3: Alarmes no Kotlin: armazenamento e próximo disparo

**Files:**
- Create: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/AlarmesLocais.kt`
- Create: `.../protecao/ProximoDisparo.kt`
- Test: `.../src/test/java/com/saposidosos/protecao/AlarmesLocaisTest.kt`, `ProximoDisparoTest.kt`

**Interfaces:**
- Produces:
  - `data class AlarmeLocal(val id: String, val hora: Int, val minuto: Int, val repetir: String, val dias: List<Int>, val ligado: Boolean)`;
  - `class AlarmesLocais(prefs: SharedPreferences)` com:
    - `lista(): List<AlarmeLocal>`;
    - `gravar(lista: List<AlarmeLocal>): Boolean`;
    - `acharPorId(id: String): AlarmeLocal?`;
    - `desligarSeUmaVez(id: String)`;
  - `companion { ARQUIVO = "launcher_alarmes"; MAXIMO = 4; fun abrir(context) }`;
  - `fun proximoDisparo(a: AlarmeLocal, agora: java.time.LocalDateTime): java.time.LocalDateTime?` em `ProximoDisparo.kt`.
- JSON gravado: `{"versao":1,"alarmes":[{"id","hora","minuto","repetir","dias":[...],"ligado"}]}`.

- [ ] **Step 1: Write the failing tests**

`AlarmesLocaisTest` (usa `FakePrefs`):
- `gravaELeDeVolta`;
- `recusaMaisDeQuatro`: 5 itens → `false`, e a lista continua como estava;
- `recusaHoraInvalida`: hora 24, minuto 60 ou `repetir` desconhecido → `false`;
- `recusaDiasVaziosComRepetirDias`: `repetir = "dias"` com `dias` vazio → `false`;
- `jsonInvalidoDevolveVazio`;
- `desligarSeUmaVezSoMexeNoUmaVez`: um `umaVez` fica `ligado=false`; um `todoDia` continua ligado.

`ProximoDisparoTest`: os mesmos casos e datas do Step 1 da Task 2, com `LocalDateTime.of(2026, 11, 29, 8, 0)`:
- `todoDiaPassadoVaiParaAmanha`;
- `todoDiaAindaHoje`;
- `mesmoMinutoContaComoPassado`;
- `semanaPulaFimDeSemana`;
- `umaVezPassadaVaiParaAmanha`;
- `diasEscolhidos`;
- `desligadoDevolveNull`.

- [ ] **Step 2: Run them to verify they fail**

Run: `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest`
Expected: FAIL (classes não existem).

- [ ] **Step 3: Implement**

`AlarmesLocais` segue o padrão de `ContatosLocais` (JSON numa chave, `commit()`). `proximoDisparo` usa a mesma regra da Task 2. Atenção ao domingo: em `java.time.DayOfWeek`, domingo é `7`; nos dados, é `0`. Converter com `dayOfWeek.value % 7`.

- [ ] **Step 4: Run them to verify they pass**

Run: `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest`
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/modules/protecao-android/android/src
git commit -m "feat(protecao-android): alarmes guardados e cálculo do próximo disparo"
```

---

### Task 4: Alarmes no Kotlin: agendar, tocar, adiar e reagendar

**Files:**
- Create em `.../protecao/`:
  - `AgendadorAlarmes.kt`;
  - `AlarmeReceiver.kt` (disparo);
  - `ReagendarReceiver.kt` (`BOOT_COMPLETED`, `TIME_SET`, `TIMEZONE_CHANGED`);
  - `AlarmeSomService.kt` (som, notificação de tela cheia, tempo máximo);
  - `DecisaoAlarme.kt` (funções puras).
- Modify: `ProtecaoAndroidModule.kt`, `modules/protecao-android/src/ProtecaoAndroidModule.ts`, `modules/protecao-android/index.ts`
- Modify: `modules/protecao-android/plugin/index.ts`
- Test: `.../src/test/.../DecisaoAlarmeTest.kt`, `plugin/__tests__/plugin.test.ts`

**Interfaces:**
- Consumes: `AlarmesLocais`, `proximoDisparo` (Task 3); tipos `Alarme` (Task 2).
- Produces, em JS (`modules/protecao-android/index.ts`):
  - `alarmes(): Alarme[]`;
  - `gravarAlarmes(lista: Alarme[]): boolean`. Grava e reagenda todos; devolve `false` se a gravação recusar ou se `podeAgendarAlarmes()` for falso;
  - `podeAgendarAlarmes(): boolean`;
  - `pararAlarme(): void`;
  - `adiarAlarme(): void`.
- Produces, em Kotlin:
  - `AgendadorAlarmes.reagendarTodos(context)`;
  - `DecisaoAlarme.podeTocarAgora(modoAudio: Int): Boolean`. Falso em `MODE_IN_CALL` e `MODE_IN_COMMUNICATION`;
  - `DecisaoAlarme.ADIAR_MINUTOS = 10`;
  - `DecisaoAlarme.TOCAR_NO_MAXIMO_MINUTOS = 10`.
- Deep link da tela tocando: `saposidosos://alarme-tocando?id=<id>`.

- [ ] **Step 1: Write the failing tests**

`DecisaoAlarmeTest`:
- `naoTocaDuranteLigacao`: `podeTocarAgora(AudioManager.MODE_IN_CALL)` e `MODE_IN_COMMUNICATION` → `false`; `MODE_NORMAL` → `true`. Usar os valores inteiros 2, 3 e 0 se a classe Android não estiver na JVM.

`plugin.test.ts`:
- "registra alarmes no manifesto":
  - permissões `USE_EXACT_ALARM`, `SCHEDULE_EXACT_ALARM` (com `android:maxSdkVersion="32"`), `RECEIVE_BOOT_COMPLETED`, `FOREGROUND_SERVICE` e `FOREGROUND_SERVICE_MEDIA_PLAYBACK`;
  - receiver `com.saposidosos.protecao.AlarmeReceiver` (`exported=false`);
  - receiver `com.saposidosos.protecao.ReagendarReceiver` (`exported=true`) com as ações `android.intent.action.BOOT_COMPLETED`, `android.intent.action.TIME_SET` e `android.intent.action.TIMEZONE_CHANGED`;
  - service `com.saposidosos.protecao.AlarmeSomService` com `android:foregroundServiceType="mediaPlayback"`.
- "não duplica ao aplicar duas vezes": aplicar `aplicarManifesto` duas vezes deixa um item de cada.

- [ ] **Step 2: Run them to verify they fail**

Run: `cd apps/mobile && pnpm test -- plugin` and `cd android && ./gradlew :protecao-android:testDebugUnitTest`
Expected: FAIL.

- [ ] **Step 3: Implement**

Agendamento:
- Cada alarme ligado: `AlarmManager.setAlarmClock(AlarmClockInfo(ms, pendingAbrirApp), pendingDisparo)`.
- O `requestCode` é o hash do id, e o extra é `id`.
- `reagendarTodos` cancela tudo o que está agendado antes de agendar.

`AlarmeReceiver`: inicia o `AlarmeSomService` como serviço em primeiro plano (`startForegroundService`), com o `id`.

`AlarmeSomService`:
- **Durante uma ligação:** se `podeTocarAgora` for falso, verifica de novo a cada 5 s, sem tocar, até a ligação acabar.
- **Ao tocar:**
  - toque `RingtoneManager.TYPE_ALARM` em loop, com `AudioAttributes.USAGE_ALARM`;
  - vibração em loop;
  - notificação do canal `alarme` (importância alta, `CATEGORY_ALARM`) com `setFullScreenIntent` para o deep link, e `startForeground` com ela.
- **Fim do toque:** para sozinho em `TOCAR_NO_MAXIMO_MINUTOS`.
- **Em qualquer fim** (parar, adiar ou tempo máximo):
  1. `desligarSeUmaVez(id)`;
  2. `reagendarTodos`;
  3. cancela a notificação.

Funções do módulo:
- `pararAlarme`: para o serviço;
- `adiarAlarme`: para o serviço e agenda um disparo único com `setAlarmClock` em +10 min, com o mesmo `id` e `requestCode` próprio;
- `podeAgendarAlarmes`: `AlarmManager.canScheduleExactAlarms()` no API 31+; `true` abaixo disso.

Plugin: as permissões e os componentes do Step 1, sem duplicar, seguindo o padrão do `TriagemService`. Remover `SHOW_ALARMS` dos `<queries>`, porque o bloco não usa mais esse intent.

- [ ] **Step 4: Run the tests to verify they pass, then build**

Run:
- `cd apps/mobile && pnpm test`
- `npx expo prebuild -p android --clean && cd android && ./gradlew assembleDebug :protecao-android:testDebugUnitTest`

Expected: PASS e `BUILD SUCCESSFUL`.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/modules/protecao-android
git commit -m "feat(protecao-android): agenda, toca, adia e reagenda alarmes"
```

---

### Task 5: Telas dos alarmes (6a–6f) e bloco Alarmes

**Files:**
- Create em `apps/mobile/app/`:
  - `alarmes.tsx` (6a);
  - `alarme-hora.tsx` (6b);
  - `alarme-quando.tsx` (6c);
  - `alarme.tsx` (6d);
  - `alarme-apagar.tsx` (6e);
  - `alarme-tocando.tsx` (6f).
- Create: `apps/mobile/src/rascunhoAlarme.ts` (estado do alarme sendo criado/editado entre 6b e 6c)
- Modify: `apps/mobile/src/atalhos.ts` (alarmes → `router.push('/alarmes')`), `apps/mobile/src/temaSenior.ts` (`fnAlarmes: '#A34A00'`)
- Test: `apps/mobile/__tests__/alarmes-telas.test.tsx`, `__tests__/atalhos.test.ts`, `__tests__/temaSenior.test.ts`

**Interfaces:**
- Consumes:
  - `alarmes`, `gravarAlarmes`, `podeAgendarAlarmes`, `pararAlarme`, `adiarAlarme` (Task 4);
  - `periodo`, `horaTexto`, `textoRepeticao`, `textoProximo`, `MAX_ALARMES`, `novoId` (Task 2).
- Produces:
  - `rascunhoAlarme`: `comecar(alarme?: Alarme)`, `atual(): Alarme`, `mudar(parcial: Partial<Alarme>)`.
  - Valores de partida:
    - alarme novo: 7:00, `todoDia`, ligado;
    - edição: os valores do alarme.
  - Rotas e parâmetros:
    - `/alarme?id=<id>`;
    - `/alarme-apagar?id=<id>`;
    - `/alarmes?salvo=<id>`;
    - `/alarme-tocando?id=<id>`.

- [ ] **Step 1: Write the failing tests**

Em `alarmes-telas.test.tsx`, com o módulo nativo simulado e "agora" fixo em domingo, 29/11/2026, 8:00:

- **6a:**
  - mostra "O próximo alarme toca" e "Amanhã às 7:00 da manhã";
  - um cartão por alarme, com "Vai tocar" ou "Desligado";
  - lista vazia → "Nenhum alarme ainda";
  - com 4 alarmes, "Novo alarme" fica desabilitado e aparece "Já tem 4 alarmes. Apague um para criar outro.";
  - com `salvo=a1` → "Pronto! O alarme das 7:00 vai tocar amanhã.".
- **6b:**
  - começa em "7:00" e "da manhã";
  - "Mais tarde" 11× → "6:00" "da tarde";
  - "Mais cedo" a partir de 0:00 → "11:00" "da noite";
  - "+ 5 min" a partir de 7:55 → "8:00";
  - "Continuar" leva a `/alarme-quando`.
- **6c:**
  - "Escolher os dias" mostra 7 botões (`accessibilityLabel` "Domingo" … "Sábado");
  - sem nenhum dia marcado, "Salvar alarme" fica desabilitado;
  - "Salvar alarme" chama `gravarAlarmes` com o alarme novo e faz `router.replace('/alarmes?salvo=<id>')`;
  - `gravarAlarmes` devolve `false` → mostra "Este celular não deixou criar o alarme" e fica na tela.
- **6d:**
  - ligado → "Desligar este alarme" grava `ligado: false`; desligado → mostra "Ligar este alarme" (verde);
  - "Mudar a hora ou os dias" leva a `/alarme-hora` com o rascunho do alarme;
  - "Apagar este alarme" leva a `/alarme-apagar?id=`.
- **6e:**
  - "Apagar o alarme das 7:00?";
  - "Sim, apagar" grava a lista sem o alarme e faz `router.replace('/alarmes')`;
  - "Não, voltar" chama `router.back()`.
- **6f:**
  - mostra "Hora do alarme", "7:00", "da manhã" e "Domingo, 29 de novembro";
  - "Desligar" chama `pararAlarme` e `router.replace('/inicio')`;
  - "Tocar de novo em 10 minutos" chama `adiarAlarme` e `router.replace('/inicio')`.

Em `atalhos.test.ts`, "alarmes abre a tela do app": `router.push` com `/alarmes`, sem `startActivityAsync`.

Em `temaSenior.test.ts`, `fnAlarmes === '#A34A00'`.

- [ ] **Step 2: Run them to verify they fail**

Run: `cd apps/mobile && pnpm test -- alarmes-telas atalhos temaSenior`
Expected: FAIL.

- [ ] **Step 3: Implement as telas pelo mockup**

Detalhes visuais nos quadros 6a–6f, sempre claros:
- **Cabeçalho:** ícone de alarme num quadrado `fnAlarmes` de 56px, com o título "Alarmes".
- **Cartão:** a hora fica em `texto.display`. O período fica ao lado, em `texto.label`.
- **Selo "Vai tocar":** fundo `fnAlarmes`. "Desligado" tem contorno `inkMuted` e o cartão fica em `surfaceMuted`.
- **6b:** botões de 96px em duas colunas.
- **6c:** opções de 76px com uma bolinha; a marcada tem contorno de 4px `fnAlarmes`. Os dias ficam numa grade de 4 colunas, com 72px.
- **6f:** "Desligar" verde de 112px e "Tocar de novo em 10 minutos" com contorno `ink`. Embaixo, "Toque uma vez. Não precisa arrastar.".

`atalhos.ts`: o alarme passa a ser `seguro(() => router.push('/alarmes'))`, com `nomeNoAviso: 'os alarmes'`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/mobile && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app apps/mobile/src apps/mobile/__tests__
git commit -m "feat(mobile): telas de alarme próprias e bloco Alarmes abre elas"
```

---

### Task 6: Wi-Fi no Kotlin: procurar redes e salvar rede

**Files:**
- Create: `.../protecao/Wifi.kt`, `.../protecao/RedesWifi.kt` (funções puras)
- Create: `.../protecao/EstadoLauncher.kt` (SharedPreferences `launcher_estado`: `explicouSalvarRede`, `janelaWifiLiberada`, e o bloqueio da Task 8)
- Modify: `ProtecaoAndroidModule.kt`, `src/ProtecaoAndroidModule.ts`, `src/ProtecaoAndroid.types.ts`, `index.ts`, `plugin/index.ts`
- Test: `.../src/test/.../RedesWifiTest.kt`, `plugin/__tests__/plugin.test.ts`

**Interfaces:**
- Produces, em JS:
  - `type RedeWifi = { nome: string; nivel: 1 | 2 | 3; comSenha: boolean; atual: boolean }`;
  - `procurarRedes(): Promise<RedeWifi[]>`;
  - `type ResultadoSalvar = 'salva' | 'cancelada' | 'falhou'`;
  - `salvarRede(nome: string, senha: string | null): Promise<ResultadoSalvar>`;
  - `redeAtual(): string | null`;
  - `explicouSalvarRede(): boolean`;
  - `marcarExplicouSalvarRede(): void`.
- Produces, em Kotlin:
  - `fun juntarRedes(brutas: List<RedeBruta>, atual: String?): List<RedeWifiLocal>`, com `RedeBruta(ssid: String, rssi: Int, capacidades: String)`;
  - `fun nivel(rssi: Int): Int`: ≥ −60 → 3; ≥ −75 → 2; senão 1;
  - `fun comSenha(capacidades: String): Boolean`: contém "WPA", "WEP" ou "SAE";
  - `EstadoLauncher.janelaWifiLiberada: Boolean`, que o vigia lê na Task 8.

- [ ] **Step 1: Write the failing tests**

`RedesWifiTest`:
- `juntaMesmoNomeFicandoComMelhorSinal`;
- `escondeSemNome`: ssid vazio ou `"<unknown ssid>"` não aparece;
- `ordenaPorSinalComAtualPrimeiro`;
- `limitaACinco`: 8 redes → 5, mas a atual entra sempre;
- `nivelPorRssi`: −50 → 3, −70 → 2, −85 → 1;
- `semSenhaQuandoAberta`: `"[ESS]"` → sem senha; `"[WPA2-PSK-CCMP][ESS]"` → com senha.

`plugin.test.ts`, "permissões de Wi-Fi":
- `ACCESS_WIFI_STATE`, `CHANGE_WIFI_STATE` e `ACCESS_FINE_LOCATION`;
- `NEARBY_WIFI_DEVICES` com `android:usesPermissionFlags="neverForLocation"`.

- [ ] **Step 2: Run them to verify they fail**

Run: `cd apps/mobile && pnpm test -- plugin` and `cd android && ./gradlew :protecao-android:testDebugUnitTest`
Expected: FAIL.

- [ ] **Step 3: Implement**

`procurarRedes`:
- `WifiManager.startScan()` e espera `SCAN_RESULTS_AVAILABLE_ACTION`, no máximo 10 s;
- depois, `getScanResults()` → `juntarRedes`;
- `startScan` recusado (limite do Android) → usa os resultados atuais, sem erro;
- sem permissão → `SecurityException`, que o JS trata como "sem permissão".

`salvarRede`:
- **API 30+:**
  1. monta uma `WifiNetworkSuggestion` (WPA2 com a senha, ou aberta quando `senha == null`);
  2. abre `Settings.ACTION_WIFI_ADD_NETWORKS` com `EXTRA_WIFI_NETWORK_LIST` por `startActivityForResult`, no padrão de `pedirPapelTriagem` (`OnActivityResult`, código próprio);
  3. marca `janelaWifiLiberada = true` antes de abrir e `false` no resultado.
- **Resultado:**
  - `RESULT_OK` com `ADD_WIFI_RESULT_SUCCESS` ou `ALREADY_EXISTS` → `'salva'`;
  - `RESULT_CANCELED` → `'cancelada'`;
  - qualquer outro caso → `'falhou'`.
- **API 29:** `addNetworkSuggestions(listOf(sugestao))`. `STATUS_NETWORK_SUGGESTIONS_SUCCESS` → `'salva'`; senão `'falhou'`.

`redeAtual`: `WifiManager.connectionInfo.ssid` sem aspas, ou `null` se for `<unknown ssid>`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/mobile && pnpm test` and `cd android && ./gradlew :protecao-android:testDebugUnitTest`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/modules/protecao-android
git commit -m "feat(protecao-android): procurar redes Wi-Fi e salvar rede"
```

---

### Task 7: Telas do Wi-Fi (4a–4d) e entradas

**Files:**
- Create em `apps/mobile/app/`:
  - `wifi.tsx` (4a);
  - `wifi-senha.tsx` (4b);
  - `wifi-confirmar.tsx` (4c);
  - `wifi-resultado.tsx` (4d).
- Create: `apps/mobile/src/permissaoWifi.ts`
- Modify:
  - `app/inicio.tsx`: "Sem internet" → `router.push('/wifi')`;
  - `app/meu-celular.tsx`: o cartão de internet vira um botão que abre `/wifi`.
- Test: `__tests__/wifi.test.tsx`, `__tests__/wifi-resultado.test.tsx`, `__tests__/inicio.test.tsx`, `__tests__/meu-celular.test.tsx`

**Interfaces:**
- Consumes: `procurarRedes`, `salvarRede`, `redeAtual`, `explicouSalvarRede`, `marcarExplicouSalvarRede` (Task 6); `@react-native-community/netinfo` (`fetch`, `addEventListener`).
- Produces:
  - `pedirPermissaoWifi(): Promise<boolean>`: `NEARBY_WIFI_DEVICES` no API 33+; `ACCESS_FINE_LOCATION` abaixo disso;
  - rotas `/wifi-senha?nome=`, `/wifi-confirmar?nome=&senha=`, `/wifi-resultado?nome=&senha=`.
  - A senha vai por parâmetro da rota, só em memória: nunca é gravada nem registrada em log.

- [ ] **Step 1: Write the failing tests**

`wifi.test.tsx`:
- **4a:**
  - "Procurando internet por perto…" enquanto `procurarRedes` não resolve;
  - redes → cartões com o nome, "Sinal forte · Com senha" etc.;
  - a atual vem primeiro, com "Ligado nesta";
  - nenhuma rede → "Não achamos nenhuma internet";
  - `procurarRedes` rejeita, ou a permissão foi negada → "Peça para alguém da família ligar a localização deste celular";
  - "Procurar de novo" chama `procurarRedes` de novo;
  - rede sem senha pula a 4b e vai para `/wifi-confirmar`.
- **4b:**
  - título "Senha da internet" e o nome da rede;
  - "Conectar" desabilitado com menos de 8 caracteres;
  - "Mostrar a senha" vira "Esconder a senha" e troca `secureTextEntry`.
- **4c:**
  - aparece quando `explicouSalvarRede()` é falso;
  - "Entendi" chama `marcarExplicouSalvarRede` e vai para `/wifi-resultado`;
  - já explicado → a 4b vai direto para `/wifi-resultado`.

`wifi-resultado.test.tsx`:
- "Conectando…" enquanto espera;
- `salvarRede` → `'salva'` e o netinfo informa `type: 'wifi'` com `redeAtual() === nome` → "Pronto!" e "Voltar para o início" (`router.replace('/inicio')`);
- "salva mas sem trocar dá não deu certo": `'salva'`, mas 20 s sem Wi-Fi nessa rede (`jest.advanceTimersByTime(20000)`) → "Não deu certo";
- `'falhou'` → "Não deu certo", com "Digitar a senha de novo" e "Escolher outra internet";
- `'cancelada'` → `router.back()`, sem mensagem.

`inicio.test.tsx`:
- "sem internet abre o Wi-Fi";
- "com internet abre Meu celular".

`meu-celular.test.tsx`:
- "cartão de internet abre o Wi-Fi".

- [ ] **Step 2: Run them to verify they fail**

Run: `cd apps/mobile && pnpm test -- wifi inicio meu-celular`
Expected: FAIL.

- [ ] **Step 3: Implement as telas pelo mockup 4a–4d**

- **4a:** o ícone do Wi-Fi tem 3 arcos. Os níveis apagados ficam em `border`. O cadeado aparece quando a rede tem senha.
- **4b:** `TextInput` grande (80px, `texto.action`), com o teclado do sistema.
- **4c:** desenho de exemplo com "Salvar esta rede?", o nome da rede, "Cancelar" e "Salvar" destacado. A seta fica embaixo do "Salvar", com "Toque aqui".
- **Copy fixa:**
  - "Escolha a internet" / "Toque no nome da internet da sua casa.";
  - "A senha costuma estar numa etiqueta no aparelho da internet.";
  - "Falta só um toque" / "O celular vai perguntar se pode guardar a internet {nome}. Toque em Salvar.";
  - "Pronto!" / "O celular está na internet {nome}. Da próxima vez ele entra sozinho.";
  - "Não deu certo" / "A senha pode estar errada. Confira letra por letra, inclusive as maiúsculas.".

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/mobile && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app apps/mobile/src apps/mobile/__tests__
git commit -m "feat(mobile): conectar no Wi-Fi dentro do app"
```

---

### Task 8: Vigia (acessibilidade), estado do bloqueio e restaurar o celular

**Files:**
- Create em `.../protecao/`:
  - `VigiaService.kt`;
  - `DecisaoVigia.kt` (puro);
  - `ProtecaoCiclo.kt` (puro);
  - `RestaurarCelular.kt`.
- Create: `apps/mobile/modules/protecao-android/android/src/main/res/xml/vigia.xml`, `.../res/values/strings.xml` (`vigia_descricao`)
- Modify: `EstadoLauncher.kt` (Task 6), `ProtecaoAndroidModule.kt`, `src/ProtecaoAndroidModule.ts`, `index.ts`, `plugin/index.ts`
- Test: `.../src/test/.../DecisaoVigiaTest.kt`, `ProtecaoCicloTest.kt`, `RestaurarCelularTest.kt`, `plugin/__tests__/plugin.test.ts`

**Interfaces:**
- Consumes: `EstadoLauncher.janelaWifiLiberada` (Task 6); `abrirEscolhaTelaInicial` (já existe).
- Produces, em JS:
  - `type EstadoBloqueio = { vigiaLigado: boolean; ativo: boolean }`;
  - `estadoBloqueio(): EstadoBloqueio`;
  - `definirBloqueio(ativo: boolean): void`;
  - `abrirAcessibilidade(): void`: `Settings.ACTION_ACCESSIBILITY_SETTINGS`;
  - `abrirInfoDoApp(): void`: `ACTION_APPLICATION_DETAILS_SETTINGS` do pacote;
  - `restaurarCelular(): void`.
- Produces, em Kotlin:
  - `enum class AcaoVigia { LIBERAR, FECHAR_BARRA, INICIO_SEM_AVISO, INICIO_COM_AVISO }`;
  - `fun decidir(e: EntradaVigia): AcaoVigia`, com `data class EntradaVigia(pacote: String, ativo: Boolean, ehTelaInicial: Boolean, telaBloqueada: Boolean, liberados: Set<String>, sistemaUi: String, outrasTelasIniciais: Set<String>, pacoteConfiguracoes: String, janelaWifiLiberada: Boolean)`;
  - `class ProtecaoCiclo(agoraMs: () -> Long)` com `registrarInicio(): Boolean` (devolve `false` quando deve suspender) e `viuOApp()`;
  - `fun restaurar(estado: EstadoLauncher, desligarVigia: (() -> Unit)?, abrirEscolha: () -> Unit)`;
  - `fun podeMostrarAviso(ultimoAvisoMs: Long?, agoraMs: Long): Boolean` (intervalo de 10 s).
- Deep link do aviso 3a: `saposidosos://parte-fechada`.

- [ ] **Step 1: Write the failing tests**

`DecisaoVigiaTest`:
- `inativoLiberaTudo`: `ativo=false`, ou `ehTelaInicial=false` → `LIBERAR`;
- `telaBloqueadaLiberaTudo`: `telaBloqueada=true` → `LIBERAR` (a tela de bloqueio fica fora do escopo e precisa deixar atender e desbloquear);
- `discadorETelaDeChamadaSaoLiberados`: `com.samsung.android.incallui` e o discador padrão, dentro de `liberados`, → `LIBERAR`;
- `appsLiberados`: o nosso pacote, `com.whatsapp`, o teclado e o `permissioncontroller` → `LIBERAR`;
- `barraDeCima`: `pacote == sistemaUi` → `FECHAR_BARRA`;
- `recentesDeOutraTelaInicial`: `com.sec.android.app.launcher` em `outrasTelasIniciais` → `INICIO_SEM_AVISO`;
- `configuracoesBloqueadas`: `com.android.settings` → `INICIO_COM_AVISO`;
- `janelaDoWifiLiberadaSoDuranteOPedido`: `com.android.settings` com `janelaWifiLiberada=true` → `LIBERAR`; com `false` → `INICIO_COM_AVISO`;
- `outroApp`: `com.android.chrome` → `INICIO_COM_AVISO`;
- `avisoNoMaximoACada10s`: `podeMostrarAviso(null, 0) == true`, `podeMostrarAviso(0, 9_999) == false`, `podeMostrarAviso(0, 10_000) == true`.

`ProtecaoCicloTest`, com relógio falso:
- `suspendeDepoisDeTresInicios`: 3 `registrarInicio()` em 15 s sem `viuOApp()` → o terceiro devolve `false`;
- `voltaAoNormalQuandoOAppAparece`: depois de `viuOApp()`, `registrarInicio()` devolve `true` de novo;
- `iniciosEspacadosNaoSuspendem`: 3 inícios com 20 s entre eles → todos `true`.

`RestaurarCelularTest`:
- `desligaBloqueioVigiaEAbreEscolha`: `restaurar` deixa `estado.ativo == false`, chama `desligarVigia` uma vez e chama `abrirEscolha` uma vez, nessa ordem;
- `semVigiaAbreEscolhaMesmoAssim`: com `desligarVigia = null`, ainda chama `abrirEscolha`.

`plugin.test.ts`:
- "registra o vigia": service `com.saposidosos.protecao.VigiaService` com `android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"`, `exported=true`, intent-filter `android.accessibilityservice.AccessibilityService` e `meta-data` `android.accessibilityservice` → `@xml/vigia`;
- "consultas do vigia": `<queries>` com as ações `android.media.action.STILL_IMAGE_CAMERA`, `android.settings.SETTINGS`, `android.intent.action.MAIN` com a categoria `android.intent.category.APP_GALLERY` e `android.intent.action.MAIN` com `android.intent.category.HOME`. Sem elas, `resolveActivity` e `queryIntentActivities` voltam vazios no Android 11+;
- "não duplica".

- [ ] **Step 2: Run them to verify they fail**

Run: `cd apps/mobile && pnpm test -- plugin` and `cd android && ./gradlew :protecao-android:testDebugUnitTest`
Expected: FAIL.

- [ ] **Step 3: Implement**

`vigia.xml`:
- `accessibilityEventTypes="typeWindowStateChanged"`, `accessibilityFeedbackType="feedbackGeneric"`;
- `notificationTimeout="100"`, `canRetrieveWindowContent="false"`;
- `description="@string/vigia_descricao"`, com o texto "Mantém o celular nas telas do Sapo Idosos.".

`VigiaService`:
- **`onServiceConnected`:** guarda `instancia` (companion), faz `estado.ativo = true` e monta o conjunto `liberados`:
  - o nosso pacote, `com.whatsapp` e `android`;
  - os pacotes que respondem a `STILL_IMAGE_CAMERA`, `VIDEO_CAPTURE` e `MAIN`+`APP_GALLERY`;
  - `TelecomManager.defaultDialerPackage` e `com.samsung.android.incallui`;
  - `com.google.android.permissioncontroller` e `com.android.permissioncontroller`;
  - o pacote do teclado (`Settings.Secure.DEFAULT_INPUT_METHOD`, antes do `/`).
- **Outros conjuntos:**
  - `outrasTelasIniciais`: o `queryIntentActivities(CATEGORY_HOME)` sem o nosso pacote;
  - `sistemaUi`: `"com.android.systemui"`;
  - `pacoteConfiguracoes`: o pacote que responde a `Settings.ACTION_SETTINGS`.
  - Recalcular `liberados` e `outrasTelasIniciais` a cada 60 s, no máximo.
- **`onAccessibilityEvent`:** chama `decidir(...)`, com `telaBloqueada = KeyguardManager.isKeyguardLocked`.
- **Por ação:**
  - `FECHAR_BARRA`: `GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE` (API 31+) ou `GLOBAL_ACTION_BACK`;
  - `INICIO_*`: só se `ProtecaoCiclo.registrarInicio()` devolver `true`. Então `GLOBAL_ACTION_HOME` e, no `COM_AVISO` permitido por `podeMostrarAviso`, abre o deep link `saposidosos://parte-fechada` com `FLAG_ACTIVITY_NEW_TASK`;
  - nosso pacote na frente: `viuOApp()`.
- **`onUnbind` / `onDestroy`:** zera `instancia`.

`estadoBloqueio().vigiaLigado`: o nosso serviço aparece em `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES`.

`restaurarCelular`: `restaurar(estado, VigiaService.instancia?.let { { it.disableSelf() } }, { abrirEscolhaTelaInicial })`.

- [ ] **Step 4: Run them to verify they pass, then build**

Run:
- `cd apps/mobile && pnpm test`
- `npx expo prebuild -p android --clean && cd android && ./gradlew assembleDebug :protecao-android:testDebugUnitTest`

Expected: PASS e `BUILD SUCCESSFUL`.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/modules/protecao-android
git commit -m "feat(protecao-android): vigia que prende o celular no app e restaurar o celular"
```

---

### Task 9: Telas do bloqueio, painel escondido e passo da primeira execução

**Files:**
- Create em `apps/mobile/app/`:
  - `parte-fechada.tsx` (3a);
  - `codigo-responsavel.tsx` (3b);
  - `celular-liberado.tsx` (3c).
- Create: `apps/mobile/src/bloqueio.ts`
- Modify:
  - `app/demo.tsx`: botões "Voltar ao celular normal" e "Digitar o código do responsável", e a linha de estado "Bloqueio: sim/não";
  - `app/primeira-execucao.tsx`: passo "Prender o celular no app";
  - `app/inicio.tsx`: com o bloqueio ativo, nada abre configurações; e a 3c ao voltar sem trocar a tela inicial.
- Test: `__tests__/bloqueio-telas.test.tsx`, `__tests__/demo.test.tsx`, `__tests__/primeira-execucao.test.tsx`, `__tests__/inicio.test.tsx`

**Interfaces:**
- Consumes: `estadoBloqueio`, `definirBloqueio`, `abrirAcessibilidade`, `abrirInfoDoApp`, `restaurarCelular`, `abrirEscolhaTelaInicial` (Task 8 e já existentes).
- Produces, em `src/bloqueio.ts`:
  - `type ResultadoCodigo = 'indisponivel' | 'certo' | 'errado'`;
  - `conferirCodigo(codigo: string): ResultadoCodigo`, que hoje sempre devolve `'indisponivel'`;
  - `useBloqueio(): { estado: EstadoBloqueio | null; reler(): void }`, relendo ao voltar ao primeiro plano, como `usePermissoes`;
  - `marcarRestaurado()` / `foiRestaurado(): boolean`: memória da execução, para mostrar a 3c ao voltar.

- [ ] **Step 1: Write the failing tests**

`bloqueio-telas.test.tsx`:
- **3a:**
  - "Essa parte do celular está fechada" e "Voltamos para a tela inicial. Está tudo certo.";
  - "Ir para o início" faz `router.replace('/inicio')`;
  - depois de 10 s (`jest.advanceTimersByTime(10000)`), faz a mesma coisa sozinha.
- **3b:**
  - o teclado preenche as 4 caixas e "Apagar" tira o último dígito;
  - "Liberar o celular" com 4 dígitos → "Ainda não dá para conferir o código neste celular.", sem chamar `restaurarCelular`;
  - "conferirCodigo sempre indisponível por enquanto": `conferirCodigo('1234') === 'indisponivel'`.
- **3c:**
  - "Celular liberado";
  - "Escolher a tela inicial" chama `abrirEscolhaTelaInicial`;
  - "Bloquear de novo" chama `abrirAcessibilidade`.

`demo.test.tsx`:
- "Voltar ao celular normal" chama `restaurarCelular` e `marcarRestaurado`;
- "Digitar o código do responsável" faz `router.push('/codigo-responsavel')`.

`primeira-execucao.test.tsx`:
- com o `ORDEM` completo e `vigiaLigado: false` → mostra "Prender o celular no app" e o botão "Prender o celular", que chama `abrirAcessibilidade`;
- ao voltar (`AppState` `active`) com o vigia ainda desligado → mostra a ajuda "Se o celular não deixou: toque em Abrir informações, depois nos três pontinhos e em Permitir configurações restritas.", com o botão "Abrir informações" (`abrirInfoDoApp`);
- "Fazer isso depois" → `router.replace('/inicio')`;
- com o vigia ligado → `Redirect` para `/inicio`.

`inicio.test.tsx`:
- "bloqueio ativo não leva às configurações": `estadoBloqueio` `{ vigiaLigado: true, ativo: true }` e um passo pendente → não redireciona para `/primeira-execucao`; mostra a faixa "Peça para a família terminar a proteção" sem ser botão (sem `accessibilityRole="button"`).
- "volta depois de restaurar mostra liberado": `foiRestaurado()` verdadeiro, ainda tela inicial padrão e bloqueio inativo → `Redirect` para `/celular-liberado`.

- [ ] **Step 2: Run them to verify they fail**

Run: `cd apps/mobile && pnpm test -- bloqueio-telas demo primeira-execucao inicio`
Expected: FAIL.

- [ ] **Step 3: Implement**

Telas 3a–3c pelos mockups:
- **Ícones:** círculo de 148px. Na 3a, casa em `surfaceMuted`; na 3c, cadeado aberto em `fnLigar`.
- **3b:** teclado 3×4, teclas de 72px e "Apagar" com contorno.

`primeira-execucao.tsx`: o passo do bloqueio entra depois que `proximaPendente(estado)` for `null` e antes do `Redirect`. A frase é "Assim o celular fica só nas telas do Sapo e ninguém se perde.".

`demo.tsx`: botões no mesmo estilo dos existentes e a linha `Bloqueio: ${simNao(ativo)}`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/mobile && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app apps/mobile/src apps/mobile/__tests__
git commit -m "feat(mobile): telas do bloqueio, voltar ao celular normal e passo de prender o celular"
```

---

### Task 10: Roteiro de teste no aparelho e verificação final

**Files:**
- Modify: `docs/roteiro-teste-aparelho.md`

- [ ] **Step 1: Escrever os passos novos no roteiro**

Os passos novos, seguindo o formato das seções (a)–(h):
- **Preparo:**
  - "Permitir configurações restritas" (⋮ em Informações do app, Android 13+);
  - ligar o vigia pela primeira execução.
- **(i) Saídas fechadas:**
  - puxar a barra de cima;
  - botão de recentes;
  - link aberto no WhatsApp;
  - Configurações por qualquer caminho.

  Resultado esperado: volta ao início com a 3a, que aparece no máximo a cada 10 s, e a barra fecha sem aviso.
- **(j) Apps liberados:** WhatsApp, câmera de foto e de vídeo, galeria.
- **(k) Ligação com o bloqueio ativo:** chega, a tela do fabricante aparece e atende.
- **(l) Voltar ao celular normal:** o vigia sai da lista de acessibilidade e a escolha da tela inicial abre. Escolher a do fabricante e conferir que a barra de cima volta a funcionar.
- **(m) Wi-Fi:**
  - senha certa e senha errada;
  - rede aberta;
  - "Cancelar" na janela do Android;
  - localização desligada.
- **(n) Alarme:**
  - com o app aberto;
  - fechado há horas;
  - tela desligada;
  - depois de reiniciar;
  - "Tocar de novo";
  - durante uma ligação;
  - parar sozinho em 10 min.
- **(o) Bateria:** porcentagem, menos de 15% e cabo ligado.

Na tabela de resultados, anotar a linha "Android 10: não testado" (sem aparelho).

- [ ] **Step 2: Verificação completa**

Run:
- `cd apps/mobile && pnpm test`
- `npx expo prebuild -p android --clean && cd android && ./gradlew assembleDebug :protecao-android:testDebugUnitTest`

Expected: todos PASS e `BUILD SUCCESSFUL`.

- [ ] **Step 3: Commit**

```bash
git add docs/roteiro-teste-aparelho.md
git commit -m "docs: roteiro de teste do bloqueio, Wi-Fi, alarmes e bateria"
```
