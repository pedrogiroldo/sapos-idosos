# Launcher seguro (issue #3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a tela inicial do idoso pela versão do Launcher Sênior (seis blocos, faixa do celular, proteção), acrescentar "Meu celular", contatos com confirmação antes de ligar, teclado de discar e, se o spike passar no Samsung, a tela de chamada recebida por cima da do fabricante.

**Architecture:** As telas novas são rotas do expo-router em `apps/mobile/app/` que usam um tema próprio (`src/temaSenior.ts`), sempre claro, com a fonte Atkinson Hyperlegible embutida. O módulo Kotlin `protecao-android` ganha os contatos (SharedPreferences, como a `BaseLocal`), a lanterna e o nível de sinal. A lógica que não depende de tela (atalhos, números, ligar, contatos) fica em `src/` e é testada isolada. A chamada recebida só é construída depois de um spike descartável.

**Tech Stack:** Expo SDK 58, expo-router, expo-font, expo-intent-launcher, expo-battery e @react-native-community/netinfo (novas), Expo Modules API (Kotlin), JUnit 4, jest-expo + @testing-library/react-native.

**Spec:** `docs/superpowers/specs/2026-11-29-launcher-tela-inicial-contatos-design.md`. Mockups: https://claude.ai/artifact/BX6C9m4yFtcrqHQwjKAN7r (abrir cada quadro com Play e Tweaks; as notas azuis descrevem os estados).

## Global Constraints

- Android mínimo API 29; sempre build de desenvolvimento (`expo prebuild`, `expo run:android`), nunca Expo Go.
- Gradle com JDK 17: `export JAVA_HOME=~/.sdkman/candidates/java/17.0.13-tem`. Testes Kotlin: `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest`.
- Testes JS: `cd apps/mobile && pnpm test` (projetos `app` e `plugin`).
- Telas do launcher (inicio, meu-celular, contatos, ligar, discar, nao-abriu, chamada) usam só `src/temaSenior.ts` e ficam claras mesmo com o celular no escuro: nada de `useTema()` nelas. As outras telas não mudam de tema.
- Fonte: `AtkinsonHyperlegible-Regular` (400) e `AtkinsonHyperlegible-Bold` (700), arquivos em `apps/mobile/assets/fonts/`. Nada de fonte baixada em tempo de execução.
- Texto nunca abaixo de 18px; alvo de toque mínimo 72px; ação principal 96px; blocos com no mínimo 124px de altura; ícone sempre com texto (exceção: ícone de "Apagar" tem texto também).
- Só toques simples. Nenhum `onLongPress` novo; o único que existe (relógio → `/demo`, 1000 ms) continua.
- `sos` (`#C1121F`) só para "Recusar" na chamada recebida. Nenhuma outra tela usa vermelho.
- Copy: português simples, verbos no imperativo, sem "app", "notificação", "configurações", "deslize". As frases exatas estão nas tarefas.
- Dados só inventados (edital). Números de exemplo da faixa `+55119000000xx` ou os do mockup (`(11) 98765-4321`).
- Ícones: `lucide-react-native` (já instalado), `strokeWidth` 2–2.5.
- Antes de usar uma API de biblioteca (expo-battery, netinfo, expo-font, IntentLauncher, TelephonyCallback), consultar a documentação atual pelo Context7.

## Review Focus

1. **Número de emergência (190, 192, 193) no teclado** → leva à confirmação e abre o discador do fabricante com o número (`ACTION_DIAL`), nunca `ACTION_CALL`. Teste: `ligar.test.ts` "emergência usa o discador" (Task 7).
2. **`CALL_PHONE` negada** → "Sim, ligar" abre o discador com o número preenchido, não fica parado. Teste: `ligar.test.ts` "sem permissão cai no discador" (Task 7).
3. **App de destino ausente (sem relógio, sem câmera de vídeo, intent recusada)** → tela "Não deu para abrir…" com "Voltar", nunca um toque sem resposta. Teste: `inicio.test.tsx` "atalho que não abre mostra aviso" (Task 4).
4. **Módulo nativo falhando** (contatos com JSON quebrado, aparelho sem flash, sinal indisponível) → a tela abre mesmo assim: lista vazia, lanterna escondida, sinal "não deu para ver". Testes: `ContatosLocaisTest.jsonInvalidoDevolveVazio` (Task 2), `meu-celular.test.tsx` "sem flash esconde a lanterna" (Task 5).
5. **Contato gravado num formato e discado em outro** (`+5511987654321` × `11987654321` × `011987654321`) → o teclado reconhece "É a Ana". Teste: `contatos.test.ts` "acha contato em qualquer formato" (Task 6).

---

### Task 1: Tema do Launcher Sênior e fonte

**Files:**
- Create: `apps/mobile/src/temaSenior.ts`
- Create: `apps/mobile/assets/fonts/AtkinsonHyperlegible-Regular.ttf`, `apps/mobile/assets/fonts/AtkinsonHyperlegible-Bold.ttf`
- Modify: `apps/mobile/app/_layout.tsx`
- Test: `apps/mobile/__tests__/temaSenior.test.ts`, `apps/mobile/__tests__/smoke.test.tsx`

**Interfaces:**
- Produces:
  - `senior.cor`: `surface '#F7F4EE'`, `surfaceRaised '#FFFFFF'`, `surfaceMuted '#E3DED3'`, `border '#D9D3C7'`, `ink '#1A1A1A'`, `inkMuted '#4A463F'`, `inkInverse '#FFFFFF'`, `fnLigar '#1E7A46'`, `fnMensagens '#1F4FB8'`, `fnVideo '#0F6E74'`, `fnFotos '#6B3FA0'`, `fnCamera '#2B2B2B'`, `fnAlarmes '#6B5300'`, `lanternaAcesa '#FFD84D'`, `sos '#C1121F'`, `desabilitado '#8A857C'`.
  - `senior.texto`: estilos `clock` (72/72, 700), `display` (44, lh 1.1, 700), `title` (34, lh 1.15, 700), `action` (30, lh 1.15, 700), `label` (26, lh 1.2, 700), `body` (24, lh 1.3, 400), `caption` (18, lh 1.4, 400). Cada um já traz `fontFamily` (Regular para 400, Bold para 700) e `lineHeight` em px.
  - `senior.espaco = { 2: 8, 3: 14, 4: 20, 5: 24 }`, `senior.raio = { md: 16, lg: 22, full: 999 }`, `senior.tamanho = { alvoMin: 72, alvoPrincipal: 96, bloco: 124, avatar: 76 }`.
  - `FONTES: Record<string, number>` (mapa nome → `require` dos dois .ttf) para o `useFonts`.

- [ ] **Step 1:** Baixar as fontes (licença OFL) para `assets/fonts/`:
  `curl -fsSL -o apps/mobile/assets/fonts/AtkinsonHyperlegible-Regular.ttf https://github.com/google/fonts/raw/main/ofl/atkinsonhyperlegible/AtkinsonHyperlegible-Regular.ttf` e o mesmo para `-Bold.ttf`. Conferir com `file` que são TrueType. Copiar `OFL.txt` da mesma pasta para `assets/fonts/OFL.txt`.
- [ ] **Step 2: Teste que falha** em `temaSenior.test.ts`:

```ts
import { senior, FONTES } from '../src/temaSenior';

it('nenhum texto abaixo de 18px', () => {
  for (const estilo of Object.values(senior.texto)) expect(estilo.fontSize).toBeGreaterThanOrEqual(18);
});
it('negrito usa a fonte Bold e regular usa a Regular', () => {
  expect(senior.texto.label.fontFamily).toBe('AtkinsonHyperlegible-Bold');
  expect(senior.texto.body.fontFamily).toBe('AtkinsonHyperlegible-Regular');
});
it('alvos mínimos do design system', () => {
  expect(senior.tamanho).toEqual({ alvoMin: 72, alvoPrincipal: 96, bloco: 124, avatar: 76 });
});
it('registra as duas fontes', () => {
  expect(Object.keys(FONTES).sort()).toEqual(['AtkinsonHyperlegible-Bold', 'AtkinsonHyperlegible-Regular']);
});
```

- [ ] **Step 3:** `cd apps/mobile && pnpm test -- temaSenior` → FAIL (módulo não existe).
- [ ] **Step 4:** Criar `src/temaSenior.ts` com os valores acima. Comentário no topo: gerado à mão do `tokens.json` do Launcher Sênior; `fnAlarmes`, `lanternaAcesa` e `desabilitado` ainda não são tokens do design system.
- [ ] **Step 5:** Em `_layout.tsx`, carregar `FONTES` com `useFonts` de `expo-font` e segurar a splash (`expo-splash-screen`, `preventAutoHideAsync` / `hideAsync`) até carregar ou dar erro. Com erro, segue com a fonte do sistema (o app nunca fica preso na splash). Em `smoke.test.tsx`, mockar `expo-font` (`useFonts: () => [true, null]`) e manter o teste existente passando.
- [ ] **Step 6:** `pnpm test` → PASS em tudo.
- [ ] **Step 7:** Commit `feat(mobile): tema do Launcher Sênior e fonte Atkinson Hyperlegible`.

---

### Task 2: Contatos, lanterna e sinal no módulo Kotlin

**Files:**
- Create: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/ContatosLocais.kt`
- Create: `apps/mobile/modules/protecao-android/android/src/test/java/com/saposidosos/protecao/ContatosLocaisTest.kt`
- Modify: `.../protecao/ProtecaoAndroidModule.kt`, `apps/mobile/modules/protecao-android/src/ProtecaoAndroidModule.ts`, `.../src/ProtecaoAndroid.types.ts`, `apps/mobile/modules/protecao-android/index.ts`

**Interfaces:**
- Produces (Kotlin):
  - `data class Contato(val id: String, val nome: String, val numero: String, val relacao: String?)`
  - `class ContatosLocais(prefs: SharedPreferences)` com `fun lista(): List<Contato>`, `fun gravar(lista: List<Contato>): Boolean`, `fun acharPorNumero(bruto: String?): Contato?`; `companion object { const val ARQUIVO = "launcher_contatos"; const val MAXIMO = 5; fun abrir(context: Context) }`. JSON guardado na chave `"contatos"` no formato `{"versao":1,"contatos":[{"id","nome","numero","relacao"}]}`.
- Produces (JS, `modules/protecao-android/index.ts`):
  - `type Contato = { id: string; nome: string; numero: string; relacao?: string }`
  - `contatos(): Contato[]`, `gravarContatos(lista: Contato[]): boolean`
  - `lanternaDisponivel(): boolean`, `definirLanterna(acesa: boolean): boolean` (devolve se ficou no estado pedido)
  - `nivelSinal(): number` (0 a 4; `-1` quando não dá para ler)

- [ ] **Step 1: Testes que falham** em `ContatosLocaisTest.kt` (usar o `FakePrefs` que já existe):
  - `vazioSemNadaGravado`: `lista()` → `emptyList()`.
  - `gravaENormaliza`: gravar `Contato("c1","Ana","11987654321","Filha")` → `lista()[0].numero == "+5511987654321"`, devolve `true`.
  - `recusaMaisDeCinco`: 6 contatos → `false` e a lista anterior fica igual.
  - `recusaNumeroInvalido`: número `"123"` → `false`, nada gravado.
  - `relacaoOpcional`: `relacao = null` grava e volta `null`.
  - `jsonInvalidoDevolveVazio`: chave `"contatos"` com `"{quebrado"` → `lista()` vazia, sem exceção.
  - `achaPorNumeroEmQualquerFormato`: gravado `+5511987654321`; `acharPorNumero("011987654321")` e `acharPorNumero("(11) 98765-4321")` → Ana; `acharPorNumero(null)` → `null`.
- [ ] **Step 2:** `./gradlew :protecao-android:testDebugUnitTest` → FAIL (classe não existe).
- [ ] **Step 3:** Implementar `ContatosLocais` usando `Numero.normalizar` para gravar e para achar; `commit()` como na `BaseLocal`.
- [ ] **Step 4:** Rodar de novo → PASS.
- [ ] **Step 5:** No módulo Expo:
  - `Function("contatos")` devolve lista de `Record` com `id`, `nome`, `numero`, `relacao`;
  - `Function("gravarContatos")` recebe a lista e devolve o `Boolean` de `gravar`;
  - `lanternaDisponivel` usa `CameraManager` e procura uma câmera com `FLASH_INFO_AVAILABLE`;
  - `definirLanterna` chama `setTorchMode`, captura `CameraAccessException`/`IllegalArgumentException` e devolve `false`;
  - `nivelSinal` usa `TelephonyManager.signalStrength?.level`, com `-1` em `null` ou exceção.

  Declarar as funções em `ProtecaoAndroidModule.ts` e exportar em `index.ts` no mesmo estilo das que já existem. O tipo `Contato` vai em `ProtecaoAndroid.types.ts`.
- [ ] **Step 6:** Build: `cd apps/mobile && npx expo prebuild -p android && cd android && ./gradlew assembleDebug :protecao-android:testDebugUnitTest` → `BUILD SUCCESSFUL`.
- [ ] **Step 7:** Commit `feat(protecao-android): contatos do launcher, lanterna e nível de sinal`.

---

### Task 3: Números, ligar e permissões no manifesto

**Files:**
- Modify: `apps/mobile/src/textos.ts`, `apps/mobile/__tests__/textos.test.ts`
- Create: `apps/mobile/src/ligar.ts`, `apps/mobile/__tests__/ligar.test.ts`
- Modify: `apps/mobile/modules/protecao-android/plugin/index.ts`, `.../plugin/__tests__/plugin.test.ts`

**Interfaces:**
- Produces (`src/textos.ts`):
  - `normalizarNumero(bruto: string): string | null`, com a mesma regra de `Numero.kt` (0 + operadora, 10/11 dígitos, 55 na frente);
  - `ehEmergencia(digitos: string): boolean`, verdadeiro para `100`, `180`, `188`, `190`–`199`;
  - `formatarDigitando(digitos: string): string`: `''` → `''`; menos de 10 dígitos ou com `*`/`#` → como veio; 10 → `(11) 9876-5432`; 11 → `(11) 98765-4321`;
  - `podeLigar(digitos: string): boolean`: 3 ou mais caracteres.
- Produces (`src/ligar.ts`): `ligar(numero: string): Promise<void>`.
  - Número de emergência: `ACTION_DIAL`.
  - Outros números: se `CALL_PHONE` não está concedida, pede; concedida → `IntentLauncher.startActivityAsync('android.intent.action.CALL', { data: 'tel:' + numero })`; negada ou erro → `Linking.openURL('tel:' + numero)`.
- Manifesto: `android.permission.CALL_PHONE` em `PERMISSOES`; em `<queries>`, um `<intent>` para cada ação `android.media.action.VIDEO_CAMERA` e `android.intent.action.SHOW_ALARMS`.

- [ ] **Step 1: Testes que falham.**
  - **`textos.test.ts`:**
    - `normalizarNumero` com `'11987654321'`, `'+5511987654321'`, `'011987654321'` e `'01511987654321'` → `'+5511987654321'`;
    - `normalizarNumero('190')` → `null`;
    - `ehEmergencia('190')` e `ehEmergencia('192')` → `true`; `ehEmergencia('19')` → `false`;
    - `formatarDigitando('11987654321')` → `'(11) 98765-4321'`; `formatarDigitando('190')` → `'190'`; `formatarDigitando('*144#')` → `'*144#'`;
    - `podeLigar('19')` → `false`, `podeLigar('190')` → `true`.
  - **`ligar.test.ts`** (mockar `expo-intent-launcher`, `PermissionsAndroid`, `Linking`):
    - "emergência usa o discador": `ligar('190')` chama `Linking.openURL('tel:190')` e nunca `startActivityAsync`;
    - "com permissão liga direto": `check` → `true`, então `startActivityAsync('android.intent.action.CALL', { data: 'tel:11987654321' })`;
    - "pede a permissão na primeira vez": `check` → `false`, `request` → `'granted'`, então liga direto;
    - "sem permissão cai no discador": `request` → `'denied'`, então `Linking.openURL('tel:11987654321')`;
    - "erro ao ligar cai no discador": `startActivityAsync` rejeita, então `openURL` é chamado.
  - **`plugin.test.ts`:** `CALL_PHONE` presente; `<queries>` contém as duas ações e continua com `com.whatsapp`.
- [ ] **Step 2:** `pnpm test -- textos ligar plugin` → FAIL.
- [ ] **Step 3:** Implementar as funções e o plugin.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5:** Commit `feat(mobile): normalização de números, ligar com fallback e CALL_PHONE`.

---

### Task 4: Atalhos e tela inicial (1b)

**Files:**
- Modify: `apps/mobile/src/atalhos.ts`, `apps/mobile/app/inicio.tsx`, `apps/mobile/__tests__/inicio.test.tsx`
- Create: `apps/mobile/src/lanterna.ts`, `apps/mobile/src/estadoCelular.ts`, `apps/mobile/app/nao-abriu.tsx`, `apps/mobile/src/componentes/Voltar.tsx`, `apps/mobile/__tests__/atalhos.test.ts`
- Modify: `apps/mobile/package.json` (dependências `expo-battery` e `@react-native-community/netinfo`, instaladas com `npx expo install`)

**Interfaces:**
- Consumes: `senior` (Task 1); `abrirApp`, `lanternaDisponivel`, `definirLanterna`, `nivelSinal` (Task 2).
- Produces:
  - `type AtalhoId = 'ligar' | 'whatsapp' | 'foto' | 'video' | 'galeria' | 'alarmes'`.
  - `type Atalho = { id: AtalhoId; rotulo: string; cor: keyof typeof senior.cor; abrir(): Promise<boolean> }`. `abrir()` devolve `false` quando nada abriu e não lança.
  - `atalhos: Atalho[]`, nesta ordem e com estes rótulos e cores: `ligar` "Ligar" `fnLigar`; `whatsapp` "WhatsApp" `fnMensagens`; `foto` "Tirar foto" `fnCamera`; `video` "Gravar vídeo" `fnVideo`; `galeria` "Ver fotos" `fnFotos`; `alarmes` "Alarmes" `fnAlarmes`.
  - O que cada atalho faz em `abrir()`:
    - `ligar`: `router.push('/contatos')`, devolve `true`;
    - `video`: intent `android.media.action.VIDEO_CAMERA`;
    - `alarmes`: intent `android.intent.action.SHOW_ALARMS`;
    - `whatsapp`, `foto` e `galeria`: como hoje.
  - `useLanterna(): { disponivel: boolean; acesa: boolean; alternar(): void }`. Estado no módulo, compartilhado entre telas, com ouvintes. Se `definirLanterna` devolver `false`, o estado não muda.
  - `useEstadoCelular(): { bateria: number | null; internet: 'wifi' | 'dados' | 'nenhuma' | null; sinal: number | null }`, com `BATERIA_FRACA = 15`. Assina expo-battery e netinfo e lê `nivelSinal()` ao montar; `-1` vira `null`.
  - Rota `/nao-abriu?app=<rótulo>`: título "Não deu para abrir" + `{app}` em minúsculas ("Não deu para abrir alarmes"), a frase "Peça ajuda para alguém da família." e o botão `Voltar` (componente `Voltar`: preto, 72px, "Voltar" com seta, `router.back()`).

- [ ] **Step 1: Testes que falham.**
  - **`atalhos.test.ts`:** ids e rótulos na ordem acima; `video` chama `startActivityAsync('android.media.action.VIDEO_CAMERA')`; `alarmes` chama `startActivityAsync('android.intent.action.SHOW_ALARMS')`; quando `startActivityAsync` rejeita, `abrir()` resolve `false`; `ligar` faz `router.push('/contatos')`.
  - **`inicio.test.tsx`** (reescrever os testes de conteúdo, manter os de relógio, "voltar", demo e redirecionamento):
    - "mostra relógio, data, faixa do celular, Protegida, 6 blocos e Isso é golpe?";
    - "atalho que não abre mostra aviso": `abrir` → `false`, então `router.push({ pathname: '/nao-abriu', params: { app: 'Alarmes' } })`;
    - "proteção pendente mostra Ativar a proteção no mesmo lugar e abre /primeira-execucao";
    - "bateria com 15% mostra Carregar": mock de `useEstadoCelular`, `bateria: 15`;
    - "sem internet mostra Sem internet";
    - "lanterna acende e mostra Acesa": `definirLanterna` → `true`;
    - "lanterna escondida sem flash": `lanternaDisponivel` → `false`, sem texto "Lanterna";
    - "tocar em bateria abre /meu-celular";
    - "fica clara no modo escuro": mock de `useColorScheme` → `'dark'`, fundo da tela é `#F7F4EE`.
- [ ] **Step 2:** `pnpm test -- atalhos inicio` → FAIL.
- [ ] **Step 3:** Implementar `atalhos.ts`, `lanterna.ts`, `estadoCelular.ts`, `Voltar.tsx`, `nao-abriu.tsx` e reescrever `inicio.tsx` seguindo o quadro `1b · Início adaptado`, de cima para baixo:
  1. relógio (`clock`) com o `onLongPress` de 1000 ms para `/demo`;
  2. data (`body`);
  3. faixa do celular, 72px de altura, fundo `surfaceRaised`, borda 2px `border`, três partes:
     - bateria com `{n}%`, ou "Carregar" invertida (fundo `ink`, texto `inkInverse`) com `bateria <= BATERIA_FRACA`;
     - internet com "Internet", ou "Sem internet" invertida;
     - lanterna com "Lanterna", ou "Acesa" com fundo `lanternaAcesa`; some se `!disponivel`, e as outras duas ocupam a faixa;
  4. faixa de proteção, 72px: "Protegida" (fundo `surfaceMuted`, escudo `fnLigar`) ou "Ativar a proteção" (fundo branco, borda 3px `ink`, seta, vai para `/primeira-execucao`);
  5. grade 2×3 com os blocos (cor de fundo, ícone de 44px e rótulo `label` branco);
  6. "Isso é golpe?", 72px, borda 3px `ink`, vai para `/golpe`.

  Manter `useAgora`, o "voltar" preso e o redirecionamento da primeira visita como estão.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5:** Commit `feat(mobile): tela inicial do Launcher Sênior com faixa do celular e seis blocos`.

---

### Task 5: Meu celular (1c)

**Files:**
- Create: `apps/mobile/app/meu-celular.tsx`, `apps/mobile/__tests__/meu-celular.test.tsx`

**Interfaces:**
- Consumes: `useEstadoCelular`, `useLanterna`, `Voltar` (Task 4); `senior` (Task 1).

- [ ] **Step 1: Testes que falham** (mockando os dois hooks):
  - **bateria:** `bateria: 82` → "Bateria 82%" e "Não precisa carregar agora"; `bateria: 12` → "Bateria 12%" e "Coloque o celular para carregar"; `bateria: null` → "Bateria" e "Não deu para ver agora".
  - **sinal:**
    - `sinal: 3` ou `4` → "Sinal bom" e "Dá para ligar e receber ligações";
    - `sinal: 1` ou `2` → "Sinal fraco" e "A ligação pode falhar";
    - `sinal: 0` → "Sem sinal" e "Não dá para ligar agora";
    - `null` → "Sinal" e "Não deu para ver agora".
  - **internet:** `'wifi'` → "Internet ligada" e "Pelo Wi-Fi"; `'dados'` → "Internet ligada" e "Pelos dados do celular"; `'nenhuma'` → "Sem internet" e "Mensagens e vídeos não vão chegar".
  - **lanterna:** o botão mostra "Acender lanterna" e, ao tocar, chama `alternar`; acesa, mostra "Apagar lanterna".
  - "sem flash esconde a lanterna": `disponivel: false`, sem "Acender lanterna".
  - "Voltar" chama `router.back()`.
- [ ] **Step 2:** `pnpm test -- meu-celular` → FAIL.
- [ ] **Step 3:** Implementar seguindo o quadro `1c · Meu celular`:
  - três cartões (`surfaceRaised`, borda 2px, padding 20, ícone de 52px, título `title`, frase `caption` de 20px em `inkMuted`);
  - botão da lanterna no fim, com 96px: preto com texto branco quando apagada, `lanternaAcesa` com texto `ink` quando acesa.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5:** Commit `feat(mobile): tela Meu celular`.

---

### Task 6: Lista de contatos (2b) e contatos no painel de demo

**Files:**
- Create: `apps/mobile/src/contatos.ts`, `apps/mobile/app/contatos.tsx`, `apps/mobile/__tests__/contatos.test.ts`, `apps/mobile/__tests__/contatos-tela.test.tsx`
- Modify: `apps/mobile/app/demo.tsx`, `apps/mobile/__tests__/demo.test.tsx`

**Interfaces:**
- Consumes: `contatos`, `gravarContatos`, `Contato` (Task 2); `normalizarNumero` (Task 3); `Voltar` (Task 4).
- Produces:
  - `useContatos(): Contato[]`: lê `contatos()` ao montar e ao voltar o foco (`useFocusEffect`); devolve `[]` se o módulo lançar.
  - `acharContato(lista: Contato[], bruto: string): Contato | undefined`: compara por `normalizarNumero`.
  - `inicial(nome: string): string`: primeira letra maiúscula, ignorando "Dr."/"Dra." (no mockup, "Dra. Helena" → "H").
  - `corDoContato(id: string): string`: cor estável escolhida pelo hash do id entre `fnMensagens`, `fnFotos`, `fnVideo`, `fnCamera`, `fnLigar`.
  - `CONTATOS_DEMO: Contato[]`: Ana/Filha `+5511987654321`, Carlos/Filho `+5511912345678`, Dra. Helena/Médica `+5511900000021`, Rosa/Vizinha `+5511900000022`, Pedro/Neto `+5511900000023`.

- [ ] **Step 1: Testes que falham.**
  - **`contatos.test.ts`:**
    - "acha contato em qualquer formato": lista com Ana `+5511987654321`; `acharContato(lista, '11987654321')`, `'011987654321'` e `'(11) 98765-4321'` acham a Ana; `'190'` → `undefined`;
    - `inicial('Dra. Helena')` → `'H'`, `inicial('ana')` → `'A'`;
    - `corDoContato('c1')` é sempre a mesma e está entre as cinco cores.
  - **`contatos-tela.test.tsx`:**
    - com `contatos` mockado devolvendo dois contatos: mostra "Ligar para", "Ana", "Filha" e "Discar um número";
    - tocar no cartão da Ana → `router.push({ pathname: '/ligar', params: { numero: '+5511987654321' } })`;
    - "Discar um número" → `router.push('/discar')`;
    - lista vazia → "Ainda não tem ninguém aqui" e "Peça para alguém da família colocar os contatos.";
    - `contatos` lança → mostra a lista vazia;
    - contato sem `relacao` → só o nome.
  - **`demo.test.tsx`:** "Colocar contatos de exemplo" chama `gravarContatos(CONTATOS_DEMO)`; "Tirar os contatos" chama `gravarContatos([])`.
- [ ] **Step 2:** `pnpm test -- contatos demo` → FAIL.
- [ ] **Step 3:** Implementar `contatos.ts` e `contatos.tsx`, seguindo o quadro `2b · Ligar para`:
  - cabeçalho com `Voltar` e o título `title`;
  - cartões `surfaceRaised` com borda 2px, avatar de 76px com a inicial, nome `label`, relação `caption` de 20px e círculo verde de 72px com telefone. O cartão inteiro é um `Pressable` com `accessibilityLabel` "Ligar para {nome}";
  - "Discar um número" no fim, com 72px de altura, borda 3px.

  Nos dois botões do demo, mostrar o total depois de gravar.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5:** Commit `feat(mobile): lista de contatos e contatos de exemplo no demo`.

---

### Task 7: Confirmação antes de ligar (2c)

**Files:**
- Create: `apps/mobile/app/ligar.tsx`, `apps/mobile/__tests__/ligar-tela.test.tsx`

**Interfaces:**
- Consumes: `ligar` (Task 3); `formatarDigitando`, `normalizarNumero` (Task 3); `useContatos`, `acharContato`, `inicial`, `corDoContato` (Task 6).
- Rota: `/ligar?numero=<texto>`. O número vem como o usuário digitou ou como está gravado.

- [ ] **Step 1: Testes que falham** (`ligar` de `src/ligar` mockado):
  - **número de contato:** a tela mostra "Ligar para Ana?", "Filha · (11) 98765-4321", "Sim, ligar" e "Não, voltar";
  - **número fora da lista** (`11955554444`): a tela mostra "Ligar para (11) 95555-4444?" e "Não está nos seus contatos";
  - **"Sim, ligar"** chama `ligar('+5511987654321')` uma vez e troca para "Chamando a Ana…", com "Voltar aos contatos";
  - **emergência** (`190`): a tela mostra "Ligar para 190?", e "Sim, ligar" chama `ligar('190')`;
  - **"Não, voltar"** chama `router.back()`;
  - **dois toques rápidos** em "Sim, ligar" chamam `ligar` só uma vez.
- [ ] **Step 2:** `pnpm test -- ligar-tela` → FAIL.
- [ ] **Step 3:** Implementar seguindo o quadro `2c · Confirmar`:
  - avatar de 168px (inicial, ou ícone de pessoa fora da lista);
  - título `display`, linha `body` em `inkMuted`;
  - "Sim, ligar" verde com 112px, e "Não, voltar" com contorno 3px e 96px, empilhados no fim.

  Passa para `ligar` o número normalizado quando ele existe; senão, os dígitos como vieram.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5:** Commit `feat(mobile): confirmação antes de ligar`.

---

### Task 8: Teclado de discar (2d)

**Files:**
- Create: `apps/mobile/app/discar.tsx`, `apps/mobile/__tests__/discar.test.tsx`

**Interfaces:**
- Consumes: `formatarDigitando`, `podeLigar` (Task 3); `useContatos`, `acharContato` (Task 6); `Voltar` (Task 4).

- [ ] **Step 1: Testes que falham.**
  - **começo:** a tela mostra "Digite o número" e o botão "Apagar" desabilitado (`accessibilityState.disabled`).
  - **digitando:** tocar 1,1,9,8,7,6,5,4,3,2,1 mostra "(11) 98765-4321" e "É a Ana" (com a Ana no mock de contatos).
  - **teclas:** cada tecla tem `accessibilityLabel` com o dígito; as letras aparecem ("ABC", "WXYZ").
  - **"Apagar"** tira o último dígito.
  - **limite:** não aceita mais de 15 caracteres.
  - **"Ligar":** desabilitado com "19"; com "190" chama `router.push({ pathname: '/ligar', params: { numero: '190' } })`.
- [ ] **Step 2:** `pnpm test -- discar` → FAIL.
- [ ] **Step 3:** Implementar seguindo o quadro `2d · Discar um número`:
  - linha do número: texto centralizado de 30px (26px em `inkMuted` quando vazio) e, à direita, "Apagar" com 80px, borda 3px, ícone e texto `caption` em negrito; com tudo apagado, fica na cor `desabilitado`;
  - nome do contato achado em `fnLigar`, com 22px;
  - grade 3×4 de teclas brancas redondas de 88px, com espaço de 28px entre colunas e 14px entre linhas, número de 38px e letras de 18px;
  - botão de ligar redondo com 88px, `fnLigar`, ou `border` quando desabilitado.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5:** Commit `feat(mobile): teclado de discar`.

---

### Task 9: Spike da chamada recebida (descartável)

Spike: sem testes e sem merge. Fica numa branch própria `spike/chamada-recebida`, criada a partir desta. Só o resultado volta para cá, no roteiro.

**Files (só no spike):** activity Kotlin mínima `ChamadaSpikeActivity` (fundo claro, "Atender", "Recusar"), um `TelephonyCallback` registrado pelo módulo, e `READ_PHONE_STATE`, `READ_CALL_LOG` e `ANSWER_PHONE_CALLS` no manifesto.

- [ ] **Step 1:** Montar o spike. Em `RINGING`, disparar uma notificação de tela cheia que abre a `ChamadaSpikeActivity` com `setShowWhenLocked(true)` e `setTurnScreenOn(true)`. Os botões chamam `acceptRingingCall()` e `endCall()`. A activity fecha sozinha quando o estado volta a `IDLE`. Anotar, quando chegar, o número que o callback ou o call log entregam.
- [ ] **Step 2:** Rodar no Samsung, ligando de outro celular, e anotar sim/não para cada caso:
  1. tela ligada, app na frente;
  2. tela ligada, outro app na frente;
  3. tela desligada e bloqueada;
  4. app fechado à força e aberto de novo pela tela inicial;
  5. app em segundo plano há mais de 2 horas;
  6. "Atender" atende;
  7. "Recusar" recusa;
  8. desistência de quem liga fecha a nossa tela;
  9. o número de quem liga chega (por qual caminho).

  Tudo sem mexer em nenhuma configuração do aparelho.
- [ ] **Step 3:** Escrever o resultado em `docs/roteiro-teste-aparelho.md`, numa seção "Spike: chamada recebida por cima", com modelo e versão do Android. O Xiaomi fica como "não testado".
- [ ] **Step 4: Ponto de decisão.**
  - **Todos os casos "sim":** seguir para a Task 10.
  - **Qualquer "não":** pular a Task 10, deixar a 1d fora desta issue e registrar no roteiro que ela vira uma issue nova, com o app como telefone padrão (`ROLE_DIALER`). Avisar a Ingridy.
- [ ] **Step 5:** Commit só do roteiro nesta branch: `docs: resultado do spike da chamada recebida`.

---

### Task 10: Chamada recebida (1d) — só se o spike passou

**Files:**
- Create: `.../protecao/ChamadaRecebida.kt` (callback, notificação, decisão), `.../protecao/ChamadaRecebidaTest.kt`, `apps/mobile/app/chamada.tsx` **ou** activity nativa (o que o spike mostrou mais confiável, anotado no roteiro), `apps/mobile/__tests__/chamada.test.tsx` (se for rota React)
- Modify: `ProtecaoAndroidModule.kt`, `index.ts` do módulo, `plugin/index.ts` (+ teste), `src/estadoPermissoes.ts`, `app/primeira-execucao.tsx` (+ teste)

**Interfaces:**
- Consumes: `ContatosLocais.acharPorNumero` (Task 2); `TriagemService.base` e `decidir` (já existem); `senior` (Task 1).
- Produces:
  - **Kotlin:**
    - `fun deveMostrarChamada(numero: String?, decisaoTriagem: Decisao?): Boolean`: `false` quando a decisão é `Avisar` ou `Bloquear` (o alerta "Cuidado!" tem prioridade); `true` nos outros casos, inclusive com número `null`.
    - `atenderChamada(): Boolean`: `acceptRingingCall`, com `false` sem permissão ou em erro.
  - **JS:** `atenderChamada(): boolean`, e `encerrarChamada()`, que já existe.
  - **Permissões:** `READ_PHONE_STATE` (e `READ_CALL_LOG`, se o spike usou) no plugin.
  - **Primeira execução:** novo passo opcional `quemLiga`. Ele fica fora da `ORDEM` da proteção, aparece no fim com o título "Mostrar quem está ligando" e o botão "Agora não". Não muda a faixa "Protegida".
  - **Meu celular:** se `quemLiga` ficou pendente, mostra uma vez um cartão "Mostrar quem está ligando" com o botão "Ligar agora", que pede a permissão. O cartão some depois de tocado ou negado. Isso vale para a tela da Task 5, com um teste a mais em `meu-celular.test.tsx`.

- [ ] **Step 1: Testes que falham.**
  - **`ChamadaRecebidaTest`:** `Avisar` → `false`; `Bloquear` → `false`; `Permitir` → `true`; `null` → `true`.
  - **Tela (`chamada.test.tsx`, se for React):**
    - contato da lista → "Estão ligando para você", "Ana", "Filha", "Atender", "Recusar" e "Toque uma vez. Não precisa arrastar.";
    - número fora → "(11) 4002-8922" e "Não está nos seus contatos";
    - "Atender" chama `atenderChamada` e fecha;
    - "Recusar" chama `encerrarChamada` e fecha;
    - `atenderChamada` lança → a tela fecha mesmo assim.
  - **Plugin:** `READ_PHONE_STATE` presente.
  - **`primeira-execucao.test.tsx`:** o passo "Mostrar quem está ligando" aparece depois dos quatro e "Agora não" termina; com ele negado, `/inicio` continua mostrando "Protegida".
- [ ] **Step 2:** Rodar os testes → FAIL.
- [ ] **Step 3:** Implementar levando para o código o mecanismo que passou no spike:
  - registrar o callback ao abrir o app, depois do reinício e quando o módulo carrega;
  - mostrar a tela pela notificação de tela cheia;
  - fechar a tela no `IDLE`;
  - o visual segue o quadro `1d · Chamada recebida`: fundo `surface`, avatar de 180px, nome em `display`, "Atender" verde com 112px, e "Recusar" com contorno 3px `sos`, texto `sos`, ícone X e 88px.

  Qualquer exceção no caminho apenas deixa a tela do fabricante.
- [ ] **Step 4:** Testes JS e Kotlin → PASS; `./gradlew assembleDebug` → `BUILD SUCCESSFUL`.
- [ ] **Step 5:** Commit `feat: tela de chamada recebida por cima da do fabricante`.

---

### Task 11: Roteiro no aparelho e capturas

**Files:**
- Modify: `docs/roteiro-teste-aparelho.md`

- [ ] **Step 1:** Acrescentar passos (i) em diante, um por item:
  - **um passo por bloco:** Ligar → lista; WhatsApp, inclusive sem WhatsApp → Play Store; Tirar foto; Gravar vídeo; Ver fotos; Alarmes;
  - **atalho que não abre:** aparece o aviso com "Voltar";
  - **faixa do celular:** bateria ≤15%, modo avião e lanterna;
  - **Meu celular;**
  - **lista de contatos:** vazia e com os contatos de exemplo do demo;
  - **ligar para contato:** com e sem `CALL_PHONE`;
  - **discar 190:** só até o discador do fabricante abrir, sem ligar;
  - **voltar, Home e multitarefa** em cada tela;
  - **reinício do aparelho;**
  - **chamada recebida,** se a Task 10 entrou;
  - **Xiaomi:** "não testado".
- [ ] **Step 2:** Build release e rodar o roteiro no Samsung, preenchendo os resultados.
- [ ] **Step 3:** Tirar capturas das telas no claro e guardar em `docs/capturas/launcher/` (`inicio.png`, `meu-celular.png`, `contatos.png`, `ligar.png`, `discar.png`, `chamada.png` se existir).
- [ ] **Step 4:** Commit `docs: roteiro e capturas do launcher`.
