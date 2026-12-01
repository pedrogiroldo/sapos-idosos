# Modo responsável (issue #5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O familiar pareia o próprio celular com o do idoso, vê se a proteção está funcionando e o que aconteceu (ligações de golpe avisadas ou barradas) e muda a regra das ligações e os números extras à distância.

**Architecture:** Nova API NestJS (`apps/api`) com Prisma/Postgres e sessões anônimas do Better Auth; contrato zod compartilhado em `packages/contratos`. O celular do idoso faz uma única chamada `POST /sincronizar` (estado + eventos para cima, configuração para baixo) ao abrir, ao voltar para a frente e a cada 60 s. O `TriagemService` grava os eventos de ligação numa fila local em Kotlin, sem rede; o JS os envia depois. O modo responsável é um conjunto de rotas `/familia/*` no mesmo app Expo.

**Tech Stack:** pnpm 10 workspaces; na API, a pilha do esqueleto do João (NestJS + Prisma + Postgres + Better Auth, spec anterior), com os plugins `anonymous` e `bearer`; zod; Vitest em `packages/contratos`; Expo SDK 58, expo-router, expo-secure-store, @react-native-async-storage/async-storage, @expo-google-fonts/atkinson-hyperlegible, jest-expo + @testing-library/react-native; Kotlin + JUnit 4 no módulo `protecao-android`.

**Spec:** `docs/superpowers/specs/2026-11-29-modo-responsavel-design.md` (leia junto; este plano argumenta a partir dela). Mockups: `docs/design/familia/*.dc.html`. Tokens: `docs/design/launcher-senior-tokens.json`.

## Ordem desta execução

O esqueleto de `apps/api` está sendo feito pelo João (#2) e ainda não foi publicado. Por isso as Tasks 1–6 (contrato, Kotlin e app) não dependem do servidor: nos testes, a API é sempre simulada a partir de `@sapos/contratos` e das rotas da spec. As Tasks 7–10 (rotas da API) começam quando o esqueleto dele estiver numa branch ou na `main`, e seguem as convenções dele (test runner, Better Auth, Prisma, docker-compose). A Task 11 junta tudo nos dois celulares. Se o João criar um pacote compartilhado próprio, combinar se `@sapos/contratos` entra nele ou fica ao lado.

## Global Constraints

- Ordem e corte (spec, "Ordem e cortes"): Tasks 1–11 = passos 1–4 (critério de pronto); Task 12 = passo 5 (tema/fonte); Task 13 = passo 6 (funções e contatos). Se o prazo apertar, corta-se de trás para frente.
- `onScreenCall()` só lê e grava dados locais; nunca rede nem JS. Falha ao gravar evento nunca muda a resposta da ligação.
- Nenhum evento, rota ou tela leva número de quem ligou, texto de mensagem, contatos do aparelho, bateria ou nome do idoso. O responsável só vê o `apelido`.
- Nenhuma tela de configuração no modo idoso.
- Sem internet ou API fora do ar: o idoso segue com a última configuração e nunca vê erro; o responsável vê o último dado com "Sem internet. Mostrando o que veio às {HH:mm}." e não grava ajustes.
- Segredos só em `apps/api/.env` (fora do git; o `.gitignore` já tem `.env*`); o repo traz `apps/api/.env.example`. O app só conhece `EXPO_PUBLIC_API_URL`.
- Só dados sintéticos versionados (REG 6.9): números `+55119000000xx`, nomes inventados.
- Tipos de golpe (strings exatas, já no Kotlin): `falso_banco`, `falso_parente`, `falso_inss`, `pix_urgente`, `codigo_verificacao`, `link_falso`, `outro`. Veredito: `golpe`, `parece_seguro`, `sem_certeza`.
- Código de pareamento: 6 dígitos, vale 10 min, uso único, um ativo por idoso.
- Limites da configuração: `funcoes` ⊂ {`ligar`,`mensagens`,`video`,`fotos`,`camera`}, sem repetir, até 6; `contatos` até 5; `numerosExtras` em E.164 `^\+55\d{10,11}$`, até 50 (o limite de 50 é decisão do plano).
- "Hoje" e "Ontem" contam no fuso `America/Sao_Paulo`.
- Copy do responsável: frases curtas, sem jargão ("phishing", "spam", "fraude"), e **sem gênero do idoso** (o apelido pode ser "Pai"): "Mandar para o celular", "não atendeu", nunca "dela". (Ajuste do plano sobre o texto dos mockups.)
- Escala do responsável: texto 15/17/18/20/28 px; alvos 48 px (mínimo), 52 px (secundário), 56 px (principal); cantos 16 e 22 px. Só tema claro. Cores: as do Launcher Sênior + atenção `#8A5A00` sobre `#FDF0D5` e protegido `#17603A` sobre `#E3F1E8`. Vermelho `#C1121F` (`sos`) nunca aparece no modo responsável.
- Gradle com JDK 17 (`export JAVA_HOME=<seu JDK 17>`; nesta máquina, `~/.sdkman/candidates/java/17.0.0-tem`). Kotlin testado com `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest` (rodar `npx expo prebuild -p android` antes, se `android/` não existir).
- Antes de usar API de biblioteca nova (Better Auth, Prisma, Nest, Expo), consultar a documentação atual (Context7).

## Review Focus

1. **Resposta do `/sincronizar` perdida** (rede cai depois de o servidor gravar) → o app reenvia os mesmos eventos; o servidor não duplica e devolve os ids como recebidos. Teste: Task 9 "eventos repetidos não duplicam"; Task 3 "falha de rede não confirma eventos".
2. **Código de pareamento vencido, já usado, inexistente ou substituído por um novo** → erro em texto simples, nenhum acompanhamento criado. Teste: Task 8 (quatro casos).
3. **Responsável pede um `idosoId` que não acompanha** (ou um idoso pede rota de responsável) → 404 / 403, sem vazar dados. Teste: Task 10 "outro responsável recebe 404"; Task 7 "papel errado recebe 403".
4. **Fila de eventos corrompida ou cheia no Kotlin** → JSON inválido vira fila vazia; acima de 200 descarta os mais antigos; a ligação nunca é afetada. Teste: Task 2 `FilaEventosTest`.
5. **"Hoje" na virada do dia** (evento às 23:30 de Brasília = 02:30 UTC do dia seguinte) → conta no dia de Brasília (29/11), não no dia UTC (30/11). Teste: Task 10 "golpesHoje usa o fuso de São Paulo"; Task 5 `agruparPorDia`.

---

### Task 1: `packages/contratos`

**Files:**
- Create: `packages/contratos/package.json` (`"name": "@sapos/contratos"`, `"main": "src/index.ts"`, script `"test": "vitest run"`), `packages/contratos/tsconfig.json`, `packages/contratos/src/index.ts`
- Test: `packages/contratos/src/index.test.ts`

**Interfaces:**
- Produces (todos exportados de `@sapos/contratos`):
  - tipos `TipoGolpe`, `Regra = 'avisar' | 'bloquear'`, `Veredito`, `Funcao`, `EstadoProtecao`, `Contato`, `ConfigIdoso`, `ConfigEntrada = Omit<ConfigIdoso, 'versao'>`, `Evento` (união da spec, inclusive os reservados), `CorpoSincronizar = { estado: EstadoProtecao; regraAtual: Regra; versaoBase: number; versaoConfig: number; eventos: Evento[] }`, `RespostaSincronizar = { eventosRecebidos: string[]; config: ConfigIdoso | null }`, `Acompanhado = { idosoId: string; apelido: string; vistoEm: string | null; estado: EstadoProtecao | null; regraAtual: Regra | null; golpesHoje: number }`, `DetalheAcompanhado = Acompanhado & { versaoBase: number; eventosHoje: Evento[] }`.
  - schemas zod `esquemaEvento`, `esquemaConfigIdoso`, `esquemaConfigEntrada`, `esquemaCorpoSincronizar`.
  - `configPadrao(regra: Regra): ConfigIdoso` → `{ versao: 1, regraLigacoes: regra, numerosExtras: [], funcoes: ['ligar','mensagens','fotos','camera'], contatos: [] }`.

- [ ] **Step 1: Testes que falham** em `index.test.ts`:
  - `configPadrao('bloquear')` igual ao objeto acima com `regraLigacoes: 'bloquear'`.
  - `esquemaConfigEntrada` recusa: 7 funções; função repetida; função `'remedios'`; 6 contatos; número extra `'11900000001'` (sem `+55`); 51 números extras. Aceita o padrão sem `versao`.
  - `esquemaEvento` aceita um `ligacao_avisada` com `dados.tipoGolpe: 'pix_urgente'` e recusa `tipoGolpe: 'inventado'` e um evento sem `id`.
  - `esquemaCorpoSincronizar` aceita um corpo com `eventos: []` e recusa `regraAtual: 'talvez'`.
- [ ] **Step 2:** `pnpm install && pnpm --filter @sapos/contratos test` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar os tipos como `z.infer` dos schemas em `src/index.ts`.
- [ ] **Step 4:** `pnpm --filter @sapos/contratos test` → PASS.
- [ ] **Step 5: Commit** — `feat(contratos): tipos e schemas compartilhados do modo responsável`

### Task 2: Kotlin — fila de eventos e números extras

**Files:**
- Create: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/FilaEventos.kt`
- Modify: `BaseLocal.kt` (chave `extras`), `TriagemService.kt` (enfileirar), `AlertaNotificacao.kt` (`linkAlerta`/`intentAlerta`/`mostrar` ganham `eventoId: String`), `ProtecaoAndroidModule.kt`, `apps/mobile/modules/protecao-android/src/ProtecaoAndroidModule.ts`, `apps/mobile/modules/protecao-android/index.ts`
- Test: `.../src/test/java/com/saposidosos/protecao/FilaEventosTest.kt`, `BaseLocalTest.kt` (casos novos)

**Interfaces:**
- Produces (Kotlin):
  - `class FilaEventos(prefs: SharedPreferences)` (arquivo `protecao_eventos`, chave `fila`): `fun acrescentar(evento: JSONObject)`, `fun pendentes(): List<JSONObject>`, `fun confirmar(ids: Set<String>)`; no máximo 200 (descarta os mais antigos); JSON inválido = fila vazia; escrita com `commit()`. `companion fun novoEvento(tipo: String, dados: JSONObject): JSONObject` → `{ id: UUID, tipo, ocorridoEm: Instant.now().toString(), dados }`.
  - `BaseLocal.gravarExtras(numeros: List<String>)` substitui a chave `extras` (normalizados com `Numero.normalizar`, inválidos descartados, tipo `outro`); `numeros()` = embutida + numeros + extras + teste.
  - `TriagemService`: em `Avisar`, cria `ligacao_avisada` (`dados.tipoGolpe`), enfileira e passa o id para `AlertaNotificacao.mostrar(context, numero, tipo, eventoId)`; em `Bloquear`, enfileira `ligacao_bloqueada`. Enfileirar fica num `try` próprio: erro só gera log.
  - Deep link: `saposidosos://alerta-ligacao?numero=…&tipo=…&evento=<id>`.
- Produces (TS, `modules/protecao-android`): `eventosPendentes(): Evento[]` (Kotlin devolve string JSON; o wrapper faz `JSON.parse`, e `[]` se falhar), `confirmarEventos(ids: string[]): void`, `enfileirarEvento(evento: Evento): void` (o wrapper faz `JSON.stringify`), `gravarExtras(numeros: string[]): void`. `Evento` vem de `@sapos/contratos`.

- [ ] **Step 1: Testes que falham:**
  - `FilaEventosTest`: acrescentar 2 e ler na ordem; `confirmar` remove só os ids dados; 201 acrescentados → 200 pendentes, sem o primeiro; `fila = "[quebrado"` → `pendentes()` vazio e `acrescentar` volta a funcionar; `novoEvento` tem `id` UUID e `ocorridoEm` terminado em `Z`.
  - `BaseLocalTest`: `gravarExtras(listOf("11900000020", "123"))` → `numeros()` contém `+5511900000020 → outro` e não `123`; segunda chamada substitui a primeira; `extras` não mexe em `versao()` nem em `numeros` gravados por `gravar`.
- [ ] **Step 2:** `./gradlew :protecao-android:testDebugUnitTest` → FAIL.
- [ ] **Step 3:** Implementar e expor as quatro funções no módulo.
- [ ] **Step 4:** Mesmo comando → PASS; `./gradlew assembleDebug` → `BUILD SUCCESSFUL`.
- [ ] **Step 5: Commit** — `feat(protecao-android): fila de eventos de ligação e números extras`

### Task 3: App — cliente da API, modo e sincronização do idoso

**Files:**
- Create: `apps/mobile/src/api/cliente.ts`, `apps/mobile/src/modo.ts`, `apps/mobile/src/configLocal.ts`, `apps/mobile/src/sincronizacao.ts`
- Modify: `apps/mobile/package.json` (deps `@sapos/contratos: workspace:*`, `expo-secure-store`, `@react-native-async-storage/async-storage`), `apps/mobile/app/_layout.tsx` (liga `useSincronizacaoIdoso()` quando o modo é `idoso`)
- Test: `apps/mobile/__tests__/sincronizacao.test.ts`, `apps/mobile/__tests__/cliente.test.ts`

**Interfaces:**
- Consumes: `CorpoSincronizar`, `RespostaSincronizar`, `ConfigIdoso` (Task 1); `eventosPendentes`, `confirmarEventos`, `gravarExtras`, `definirRegra`, `regra`, `versaoBase` (Task 2 e existentes); `estadoPermissoes()` de `src/estadoPermissoes.ts`.
- Produces:
  - `cliente.ts`: `api<T>(caminho: string, opcoes?: { metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE'; corpo?: unknown }): Promise<T>`; base `process.env.EXPO_PUBLIC_API_URL`; garante sessão (se não há token no SecureStore, chama `entrarAnonimo(): Promise<string>` e guarda o token). `entrarAnonimo` é a **única** função que conhece o Better Auth (`POST /api/auth/sign-in/anonymous`, token no cabeçalho `set-auth-token`), exportada à parte para a Task 7 (API) ajustar se o esqueleto do João montar o Better Auth em outro caminho; 401 → apaga o token, cria sessão nova e repete uma vez; 409 ("Escolha o modo primeiro") → lê o modo direto do AsyncStorage (chave `modo`, para não importar `modo.ts`), chama `POST /dispositivos { papel }` e repete uma vez. Erros: `class ErroApi extends Error { status: number }` (mensagem = `corpo.mensagem`) e `class SemInternet extends Error`.
  - `modo.ts`: `type Modo = 'idoso' | 'responsavel'`; `lerModo(): Promise<Modo | null>`, `escolherModo(m: Modo): Promise<void>` (grava no AsyncStorage e chama `POST /dispositivos`), `lerPareado(): Promise<boolean>`, `marcarPareado(): Promise<void>`.
  - `configLocal.ts`: `lerConfigLocal(): Promise<ConfigIdoso | null>`, `gravarConfigLocal(c: ConfigIdoso): Promise<void>` (AsyncStorage `config_idoso`; a #3 lê daqui).
  - `sincronizacao.ts`: `sincronizar(): Promise<'ok' | 'nao_pareado' | 'falhou'>`; `aplicarConfig(c: ConfigIdoso): Promise<void>` (`definirRegra`, `gravarExtras`, `gravarConfigLocal`); `useSincronizacaoIdoso(): void` (ao montar, em `AppState` `active` e a cada 60 000 ms; nada de UI; erros engolidos).

- [ ] **Step 1: Testes que falham** (`fetch`, SecureStore, AsyncStorage e o módulo nativo mockados):
  - `sincronizar()` sem pareamento → `'nao_pareado'` e nenhum `fetch`.
  - pareado: o corpo enviado tem `estado`, `regraAtual` = `regra()`, `versaoBase`, `versaoConfig` da config local (0 sem config) e os `eventosPendentes()`; `confirmarEventos` recebe `eventosRecebidos`.
  - resposta com `config` (versão 2, `regraLigacoes: 'bloquear'`, extras `['+5511900000020']`) → `definirRegra('bloquear')`, `gravarExtras(['+5511900000020'])` e config local na versão 2.
  - "falha de rede não confirma eventos": `fetch` rejeita → `'falhou'`, `confirmarEventos` não chamado, regra não mexida.
  - `cliente`: sem token, faz `sign-in/anonymous` antes; com 401, renova e repete uma vez; com 401 de novo → `ErroApi` status 401; com 409 e modo `idoso` guardado → `POST /dispositivos { papel: 'idoso' }` e repete.
- [ ] **Step 2:** `pnpm mobile test sincronizacao cliente` → FAIL.
- [ ] **Step 3:** Implementar contra o contrato de `@sapos/contratos` e as rotas da spec; nos testes a API é sempre simulada (o servidor só chega nas Tasks 7–10). Conferir que o Metro resolve `@sapos/contratos` do workspace (SDK 58 detecta monorepo; se não, ajustar `metro.config.js` com `watchFolders`).
- [ ] **Step 4:** `pnpm mobile test` → PASS (testes antigos inclusos).
- [ ] **Step 5: Commit** — `feat(mobile): cliente da API e sincronização do celular do idoso`

### Task 4: App — escolha do modo, código no celular do idoso, alerta e painel de demo

**Files:**
- Create: `apps/mobile/app/modo.tsx`, `apps/mobile/app/parear.tsx`, `apps/mobile/src/temaFamilia.ts`
- Modify: `apps/mobile/app/index.tsx`, `apps/mobile/app/inicio.tsx` (primeira visita só no modo idoso), `apps/mobile/app/alerta-ligacao.tsx`, `apps/mobile/app/demo.tsx`
- Test: `apps/mobile/__tests__/modo.test.tsx`, `parear.test.tsx`, ajustes em `alerta-ligacao.test.tsx`, `demo.test.tsx`

**Interfaces:**
- Consumes: `lerModo`, `escolherModo`, `lerPareado`, `marcarPareado`, `api`, `SemInternet` (Task 3); `regra`, `enfileirarEvento` (Task 2).
- Produces:
  - `temaFamilia.ts`: `cores` (todos os tokens de `docs/design/launcher-senior-tokens.json` em camelCase + `atencao: '#8A5A00'`, `atencaoFundo: '#FDF0D5'`, `protegido: '#17603A'`, `protegidoFundo: '#E3F1E8'`), `texto` (`legenda` 15, `corpo` 17, `secao` 18, `destaque` 20, `titulo` 28, com `fontWeight`), `alvo` (`minimo` 48, `secundario` 52, `principal` 56), `canto` (`md` 16, `lg` 22). Sem `fontFamily` (a Task 12 acrescenta).
  - `/` → `/modo` se `lerModo()` é `null`; `/inicio` se `idoso`; `/familia` se `responsavel`.
  - `/modo` (mockup `Main.dc.html`): dois cartões. "Este celular é de quem vou proteger" → `escolherModo('idoso')` e `/parear?primeira=1`; "Vou acompanhar alguém" → `escolherModo('responsavel')` e `/familia/parear`. Sem internet: grava o modo mesmo assim e segue; `POST /dispositivos` é tentado de novo na próxima chamada da API (o `cliente` faz isso quando recebe 409).
  - `/parear` (mockup `ParearIdoso.dc.html`; nesta task com `temaFamilia` na escala do idoso: título 34, número 72, botão 72): `POST /pareamentos { regra: regra() }`; mostra o código como `"482 915"`; consulta `GET /pareamentos/atual` a cada 3 000 ms; com `pareado: true` → `marcarPareado()`, mostra `"Pronto! {apelido} acompanha você."` por 3 s e `router.replace('/inicio')`. Botão secundário `"Fazer isso depois"` → `/inicio`. Sem internet: `"Sem internet agora. Dá para fazer isso depois."` + o mesmo botão. Código vencido (10 min): pede outro sozinho.
  - `alerta-ligacao.tsx`: lê `evento` dos parâmetros; "Não atender" e "Atender mesmo assim" chamam `enfileirarEvento({ id: <uuid novo>, tipo: 'alerta_respondido', ocorridoEm, dados: { eventoId, resposta: 'nao_atender' | 'atender' } })` antes do que já fazem; sem `evento` nos parâmetros, não enfileira; erro ao enfileirar nunca impede fechar a tela.
  - `demo.tsx`: botão `"Mostrar código para a família"` → `/parear`; botão `"Usar como celular da família"` → `escolherModo('responsavel')` e `router.replace('/familia')`; depois de pareado, o botão de trocar regra some e aparece `"Quem muda é a família"`.

- [ ] **Step 1: Testes que falham:**
  - `modo.test.tsx`: os dois cartões levam às rotas acima e chamam `escolherModo` com o modo certo; `index` redireciona para `/modo`, `/inicio` e `/familia` conforme `lerModo`.
  - `parear.test.tsx`: mostra `"482 915"` vindo da API; depois de `GET /pareamentos/atual` devolver `{ pareado: true, responsaveis: [{ apelido: 'Mãe' }] }` (timers falsos, 3 s) mostra `"Pronto! Mãe acompanha você."` e chama `marcarPareado`; `SemInternet` → texto sem internet e `"Fazer isso depois"` leva a `/inicio`.
  - `alerta-ligacao.test.tsx`: com `evento: 'e1'`, "Não atender" enfileira `alerta_respondido` com `{ eventoId: 'e1', resposta: 'nao_atender' }` e ainda chama `router.replace('/inicio')`; `enfileirarEvento` lançando → a tela fecha mesmo assim; sem `evento`, não enfileira.
  - `demo.test.tsx`: pareado → sem `"Trocar para bloquear"` e com `"Quem muda é a família"`; `"Mostrar código para a família"` → `router.push('/parear')`.
  - `inicio.test.tsx`: os testes existentes continuam passando.
- [ ] **Step 2:** `pnpm mobile test` → FAIL nos novos.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `pnpm mobile test` → PASS.
- [ ] **Step 5: Commit** — `feat(mobile): escolha do modo, código de pareamento e alerta que registra a resposta`

### Task 5: App — responsável: parear, painel, detalhe e "O que aconteceu"

**Files:**
- Create: `apps/mobile/src/familia/api.ts`, `apps/mobile/src/familia/textos.ts`, `apps/mobile/src/familia/usoDados.ts`, `apps/mobile/app/familia/_layout.tsx`, `app/familia/index.tsx`, `app/familia/parear.tsx`, `app/familia/[idosoId]/index.tsx`, `app/familia/[idosoId]/atividade.tsx`
- Test: `apps/mobile/__tests__/familia-textos.test.ts`, `familia-painel.test.tsx`, `familia-parear.test.tsx`, `familia-detalhe.test.tsx`

**Interfaces:**
- Consumes: `api`, `ErroApi`, `SemInternet`; `Acompanhado`, `DetalheAcompanhado`, `Evento`; `cores`, `texto`, `alvo`, `canto`; `descreverTipo` de `src/textos.ts`.
- Produces:
  - `familia/api.ts`: `aceitarPareamento(codigo: string, apelido: string): Promise<{ idosoId: string }>`, `listarAcompanhados(): Promise<Acompanhado[]>`, `detalhe(idosoId: string): Promise<DetalheAcompanhado>`, `eventos(idosoId: string, antes?: string): Promise<Evento[]>`, `lerConfig(idosoId: string): Promise<ConfigIdoso>`, `gravarConfig(idosoId: string, c: ConfigEntrada): Promise<ConfigIdoso>`.
  - `familia/textos.ts` (funções puras, recebem `agora: Date`):
    - `tempoDesde(iso: string | null, agora): string` → `null` → `"Ainda não deu sinal"`; < 1 min → `"Visto agora há pouco"`; < 60 min → `"Visto há {n} min"`; < 24 h → `"Visto há {n} h"`; senão `"Visto há {n} dia(s)"` (`1 dia`, `2 dias`).
    - `estadoPainel(a: Acompanhado, agora): 'nunca_visto' | 'sem_sinal' | 'aviso_desligado' | 'protegida'` — nessa ordem de prioridade; `sem_sinal` quando `vistoEm` tem mais de 2 h; `aviso_desligado` quando `triagem` ou `avisar` é `false`.
    - `rotuloEstado(e)` → `"Ainda não deu sinal"`, `"Celular sem sinal"`, `"Aviso de golpe desligado"`, `"Protegido"`.
    - `pendencias(estado: EstadoProtecao): { chave: keyof EstadoProtecao; texto: string }[]` com os textos: `telaInicial` "Tela inicial simples", `triagem` "Aviso de golpe nas ligações", `avisar` "Aviso na tela quando o telefone toca", `encerrar` "Desligar golpista com um toque"; dica fixa abaixo de cada pendente: "No celular da pessoa, a faixa “Falta ativar a proteção” leva direto ao pedido."
    - `descreverEventos(eventos: Evento[]): { id: string; titulo: string; detalhe: string; hora: string; tom: 'atencao' | 'protegido' | 'neutro' | 'ajuda'; icone: 'ligacao' | 'mensagem' | 'ajuda' }[]` — junta cada `alerta_respondido` ao seu `ligacao_avisada` e não o lista sozinho. Textos: `ligacao_avisada` → "Ligação de golpe avisada", detalhe `descreverTipo(tipo)` + (`" · não atendeu"` | `" · atendeu mesmo assim"` | nada); `ligacao_bloqueada` → "Ligação de golpe barrada", `descreverTipo(tipo) + " · nem tocou"`; `mensagem_conferida` → `golpe`: "Mensagem de golpe" / `descreverTipo`; `parece_seguro`: "Mensagem conferida" / "Parece seguro"; `sem_certeza`: "Mensagem conferida" / "Não deu para ter certeza"; `pedido_ajuda` → "Pediu ajuda" / "Ligou para um contato de ajuda". `hora` em `HH:mm` no fuso de São Paulo.
    - `agruparPorDia(itens, agora)` → grupos `"Hoje"`, `"Ontem"` e, para os outros, data por extenso (`"Sexta, 27 de novembro"`), no fuso de São Paulo.
  - `usoDados.ts`: `useDados<T>(carregar: () => Promise<T>, intervaloMs?: number): { dados: T | null; semInternetDesde: Date | null; recarregar(): Promise<void> }` — guarda o último resultado; em `SemInternet` mantém `dados` e preenche `semInternetDesde`.
  - Telas (mockups `ParearResponsavel`, `Painel`, `Idoso`, `Atividade`): `/familia` sem acompanhados → `router.replace('/familia/parear')`; puxar para atualizar no painel e no detalhe; detalhe recarrega a cada 30 000 ms; com `semInternetDesde`, faixa `"Sem internet. Mostrando o que veio às {HH:mm}."`. `/familia/parear`: código só números, 6 dígitos; botão "Ligar os celulares" desligado até ter 6 dígitos e apelido; `ErroApi` → mostra `mensagem` da API embaixo do campo; sucesso → `router.replace('/familia/' + idosoId)`. Detalhe: título = apelido; seção "Proteção" com `pendencias`; seção "Hoje" com os 3 primeiros de `descreverEventos(eventosHoje)` e "Ver tudo"; seção "Ajustar o celular" com Ligações suspeitas (Task 6), Funções e Contatos (Task 13; enquanto não existirem, as duas linhas não aparecem). Painel: opção discreta "Usar este celular como o da pessoa protegida" no rodapé → `escolherModo('idoso')` e `/parear`.

- [ ] **Step 1: Testes que falham:**
  - `familia-textos.test.ts`: `tempoDesde` nos cinco casos acima (inclui `"Visto há 1 dia"`); `estadoPainel` com visto há 3 h e triagem desligada → `'sem_sinal'`; visto há 5 min e `avisar: false` → `'aviso_desligado'`; tudo ligado → `'protegida'`; `descreverEventos` de [avisada `e1` `falso_banco`, respondido `{eventoId: 'e1', resposta: 'nao_atender'}`] → um item `"Ligação de golpe avisada"` / `"Finge ser do banco · não atendeu"`; `agruparPorDia` com agora `2026-11-30T12:00:00Z` coloca `2026-11-30T02:30:00Z` em "Ontem".
  - `familia-painel.test.tsx`: lista vazia → `replace('/familia/parear')`; dois acompanhados → apelidos e rótulos de estado; `SemInternet` depois de uma carga → mantém os cartões e mostra a faixa sem internet.
  - `familia-parear.test.tsx`: botão desligado com 5 dígitos; `ErroApi` "Esse código venceu. Peça um novo no celular da pessoa." aparece na tela; sucesso → `replace('/familia/idoso-1')`.
  - `familia-detalhe.test.tsx`: pendência "Desligar golpista com um toque" quando `encerrar: false`; nenhum texto de bateria; "Ver tudo" → `/familia/idoso-1/atividade`.
- [ ] **Step 2:** `pnpm mobile test familia` → FAIL.
- [ ] **Step 3:** Implementar as telas seguindo os mockups com `temaFamilia`.
- [ ] **Step 4:** `pnpm mobile test` → PASS.
- [ ] **Step 5: Commit** — `feat(mobile): modo responsável com pareamento, painel e o que aconteceu`

### Task 6: App — ajuste das ligações suspeitas

**Files:**
- Create: `apps/mobile/app/familia/[idosoId]/ligacoes.tsx`, `apps/mobile/src/familia/edicao.ts`
- Test: `apps/mobile/__tests__/familia-ligacoes.test.tsx`

**Interfaces:**
- Consumes: `lerConfig`, `gravarConfig`, `detalhe`, `useDados`; normalização de número igual à do Kotlin (portar `Numero.normalizar` para TS em `edicao.ts`).
- Produces:
  - `edicao.ts`: `normalizarNumero(bruto: string): string | null` (mesmas regras e casos de `NumeroTest.kt`); `useEdicaoConfig(idosoId): { rascunho: ConfigEntrada | null; mudar(p: Partial<ConfigEntrada>): void; mandar(): Promise<void>; enviando: boolean; erro: string | null; podeMandar: boolean }` — edita cópia local; `podeMandar` é `false` sem internet ou sem mudança; `mandar()` chama `gravarConfig` e volta ao detalhe.
  - Tela (mockup `AjusteLigacoes.dc.html`): duas opções "Avisar na tela" / "Barrar sem tocar" com os textos do mockup; lista de extras com "Tirar"; campo "DDD + número" + "Barrar" (inválido → `"Número inválido. Use DDD + número."`; repetido → ignora); botão "Mandar para o celular" e, abaixo, "Muda na próxima vez que o celular estiver na internet."; quando `detalhe.regraAtual` ≠ `config.regraLigacoes` → `"Ainda não chegou ao celular."`.

- [ ] **Step 1: Testes que falham:**
  - `normalizarNumero` com os mesmos casos de `NumeroTest.kt` (`"11987654321"` → `"+5511987654321"`, `"01511987654321"` → `"+5511987654321"`, `"12345"` → `null`).
  - escolher "Barrar sem tocar" e mandar → `gravarConfig` com `regraLigacoes: 'bloquear'` e os outros campos intactos.
  - adicionar `"(11) 90000-0020"` → extra `"+5511900000020"`; `"123"` → aviso de número inválido e nada adicionado.
  - `regraAtual: 'avisar'` com config `'bloquear'` → `"Ainda não chegou ao celular."`.
  - sem internet → botão "Mandar para o celular" desligado.
- [ ] **Step 2:** `pnpm mobile test familia-ligacoes` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `pnpm mobile test && pnpm --filter @sapos/contratos test` → PASS.
- [ ] **Step 5: Commit** — `feat(mobile): ajuste das ligações à distância`

### Task 7: Modelos, sessões e `Dispositivo` no esqueleto da API do João

**Pré-requisito:** o esqueleto de `apps/api` do João (#2) publicado numa branch ou na `main`. Partir dele: usar o test runner, a forma de montar o Better Auth, o Prisma e o docker-compose que ele escolheu. Onde o esqueleto já fizer algo listado abaixo, reaproveitar; o que faltar, acrescentar. Os nomes de arquivo abaixo são os da convenção padrão do Nest e se ajustam aos dele.

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (modelos da #5), configuração do Better Auth (plugins `anonymous` e `bearer`, se ainda não houver), `apps/api/.env.example`
- Create: `apps/api/src/auth/sessao.guard.ts` e `dispositivo.decorator.ts` (se o esqueleto não tiver equivalentes), `apps/api/src/dispositivos/*`, `apps/api/src/push/ganchos-push.ts`, `apps/api/test/ajuda.ts`
- Test: `apps/api/test/dispositivos.e2e.test.ts`

**Interfaces:**
- Consumes: `@sapos/contratos` (Task 1).
- Produces:
  - Prisma: modelos `Dispositivo`, `Pareamento`, `Acompanhamento`, `Configuracao`, `Evento` exatamente com os campos da spec ("Modelo de dados"), mais as tabelas do Better Auth. `Dispositivo.papel` enum `idoso | responsavel`; `Dispositivo.regraAtual` texto opcional; `Evento.id` texto (UUID do celular) como chave primária.
  - Better Auth montado em `/api/auth/*`, plugins `anonymous()` e `bearer()`. Entrar: `POST /api/auth/sign-in/anonymous` → token no cabeçalho `set-auth-token`.
  - `SessaoGuard`: sem `Authorization: Bearer <token>` válido → 401. Decorator `@DispositivoAtual()` → o `Dispositivo` da sessão (ou 409 `"Escolha o modo primeiro"` se não houver). Decorator `@Papel('idoso' | 'responsavel')` → 403 se o papel for outro.
  - `POST /dispositivos { papel }` → `{ id, papel }`; idempotente (segunda chamada com o mesmo papel devolve o mesmo; com papel diferente troca o papel e apaga acompanhamentos dele).
  - Ganchos: classe `GanchosPush` com `aoMudarConfig(idosoId: string): Promise<void>` e `aoReceberEventos(idosoId: string, eventos: Evento[]): Promise<void>`, ambos vazios (spec, "Preparado para o push").
  - `test/ajuda.ts`: `novaSessao(app): Promise<string>` (token) e `novoDispositivo(app, papel): Promise<{ token: string; id: string }>`; banco limpo antes de cada arquivo (`prisma migrate reset --force --skip-seed` no setup global, `TRUNCATE` entre testes).
  - `.env.example`: acrescentar o que a #5 precisar além do que o esqueleto já tem (`BETTER_AUTH_SECRET`, se faltar); nenhum valor real.

- [ ] **Step 1: Testes que falham** em `dispositivos.e2e.test.ts`:
  - `POST /api/auth/sign-in/anonymous` devolve `set-auth-token`.
  - `POST /dispositivos` sem token → 401.
  - `POST /dispositivos { papel: 'idoso' }` → 201 `{ papel: 'idoso' }`; repetir → mesmo `id`.
  - "papel errado recebe 403": um dispositivo `responsavel` chamando uma rota marcada `@Papel('idoso')` (use `POST /pareamentos`, que a Task 8 cria; até lá, uma rota de teste `GET /dispositivos/so-idoso`).
  - `POST /dispositivos { papel: 'vovo' }` → 400.
- [ ] **Step 2:** rodar os testes da API com o comando do esqueleto (abaixo, `pnpm --filter @sapos/api test`; usar o nome de pacote dele) → FAIL.
- [ ] **Step 3:** Acrescentar os modelos e a migração (`prisma migrate dev --name modo-responsavel`), os plugins do Better Auth, o guard, os decorators, `POST /dispositivos` e `GanchosPush`. Se o esqueleto usar outro caminho para o Better Auth ou outro jeito de mandar o token, ajustar só `entrarAnonimo()` no app (Task 3).
- [ ] **Step 4:** testes da API → PASS (inclusive os do João).
- [ ] **Step 5: Commit** — `feat(api): sessões anônimas e dispositivos do modo responsável`

### Task 8: Pareamento

**Files:**
- Create: `apps/api/src/pareamentos/pareamentos.controller.ts`, `pareamentos.service.ts`, `pareamentos.module.ts`
- Test: `apps/api/test/pareamentos.e2e.test.ts`

**Interfaces:**
- Consumes: `SessaoGuard`, `@DispositivoAtual()`, `@Papel()`, `configPadrao()`, `GanchosPush`.
- Produces:
  - `POST /pareamentos { regra: Regra }` (idoso) → `{ codigo: string, expiraEm: string }`; invalida o código ativo anterior; grava `regraAtual` do dispositivo; cria `Configuracao` com `configPadrao(regra)` se o idoso ainda não tiver.
  - `GET /pareamentos/atual` (idoso) → `{ pareado: boolean, responsaveis: { apelido: string }[] }`.
  - `POST /pareamentos/:codigo/aceitar { apelido }` (responsável; `apelido` 1–30 caracteres, sem espaços nas pontas) → `{ idosoId }`; marca `usadoEm`; cria `Acompanhamento` (repetir com o mesmo par não duplica).
  - Erros (status 400, corpo `{ mensagem }`): `"Código errado. Confira os 6 números."`, `"Esse código venceu. Peça um novo no celular da pessoa."`, `"Esse código já foi usado. Peça um novo no celular da pessoa."`.

- [ ] **Step 1: Testes que falham:**
  - fluxo feliz: idoso pede código (6 dígitos, `expiraEm` ≈ agora + 10 min) → responsável aceita com `apelido: 'Mãe'` → `GET /pareamentos/atual` devolve `{ pareado: true, responsaveis: [{ apelido: 'Mãe' }] }`.
  - configuração criada com `regraLigacoes: 'bloquear'` quando o idoso pediu o código com `regra: 'bloquear'`.
  - código inexistente → 400 "Código errado…"; código vencido (avance o relógio com `vi.setSystemTime` 11 min) → "…venceu…"; código usado duas vezes → segunda dá "…já foi usado…"; código antigo depois de pedir um novo → "Código errado…".
  - nenhum `Acompanhamento` criado em todos os casos de erro.
- [ ] **Step 2:** `pnpm --filter @sapos/api test pareamentos` → FAIL.
- [ ] **Step 3:** Implementar. Geração do código: aleatório de 6 dígitos (com zeros à esquerda), repetindo se já houver outro ativo igual.
- [ ] **Step 4:** `pnpm --filter @sapos/api test` → PASS.
- [ ] **Step 5: Commit** — `feat(api): pareamento por código de 6 dígitos`

### Task 9: `POST /sincronizar`

**Files:**
- Create: `apps/api/src/sincronizacao/sincronizacao.controller.ts`, `sincronizacao.service.ts`, `sincronizacao.module.ts`
- Test: `apps/api/test/sincronizar.e2e.test.ts`

**Interfaces:**
- Consumes: `esquemaCorpoSincronizar`, `RespostaSincronizar`, `GanchosPush.aoReceberEventos`.
- Produces: `POST /sincronizar` (idoso) — corpo validado por `esquemaCorpoSincronizar` (400 se inválido); atualiza `estado`, `regraAtual`, `versaoBase`, `vistoEm = agora`; grava eventos com `createMany({ skipDuplicates: true })`; `eventosRecebidos` = todos os ids do corpo (novos e repetidos); `config` = a `Configuracao` se `versao > versaoConfig`, senão `null`; chama `aoReceberEventos` só com os eventos novos.

- [ ] **Step 1: Testes que falham:**
  - atualiza `vistoEm` e o estado (confira por `GET /acompanhados` depois da Task 10, ou direto no Prisma neste teste).
  - devolve `config` com `versaoConfig: 0` e `null` com `versaoConfig` igual à versão atual.
  - "eventos repetidos não duplicam": enviar o mesmo evento duas vezes → uma linha em `Evento`, e as duas respostas trazem o id em `eventosRecebidos`.
  - evento com `tipo` desconhecido → 400 e nada gravado.
  - `aoReceberEventos` (espione com `vi.spyOn`) recebe só os eventos novos.
- [ ] **Step 2:** `pnpm --filter @sapos/api test sincronizar` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `pnpm --filter @sapos/api test` → PASS.
- [ ] **Step 5: Commit** — `feat(api): sincronização do celular do idoso`

### Task 10: Rotas do responsável (`/acompanhados`)

**Files:**
- Create: `apps/api/src/acompanhados/acompanhados.controller.ts`, `acompanhados.service.ts`, `acompanhados.module.ts`
- Test: `apps/api/test/acompanhados.e2e.test.ts`

**Interfaces:**
- Consumes: `Acompanhado`, `DetalheAcompanhado`, `esquemaConfigEntrada`, `GanchosPush.aoMudarConfig`.
- Produces (todas com `@Papel('responsavel')`; sem `Acompanhamento` do par → 404 `{ mensagem: "Pessoa não encontrada." }`):
  - `GET /acompanhados` → `Acompanhado[]`, ordenado por `apelido`.
  - `GET /acompanhados/:idosoId` → `DetalheAcompanhado` (`eventosHoje` mais novos primeiro).
  - `GET /acompanhados/:idosoId/eventos?antes=<ISO>&limite=<1..100, padrão 50>` → `Evento[]` com `ocorridoEm < antes`, mais novos primeiro.
  - `GET /acompanhados/:idosoId/config` → `ConfigIdoso`. `PUT` com `ConfigEntrada` → `ConfigIdoso` com `versao + 1`; chama `aoMudarConfig`; 400 sem gravar se inválida.
  - `DELETE /acompanhados/:idosoId` → 204.
  - `golpesHoje` = eventos de hoje (fuso `America/Sao_Paulo`) com tipo `ligacao_avisada`, `ligacao_bloqueada`, ou `mensagem_conferida` com `veredito: 'golpe'`.

- [ ] **Step 1: Testes que falham:**
  - lista e detalhe depois de parear e sincronizar dois eventos (`ligacao_avisada`, `ligacao_bloqueada`) → `golpesHoje: 2`, `regraAtual` e `estado` iguais aos do último `/sincronizar`.
  - "golpesHoje usa o fuso de São Paulo": com `vi.setSystemTime('2026-11-30T12:00:00Z')`, um evento em `2026-11-30T02:30:00Z` (23:30 de 29/11 em Brasília) não conta; um em `2026-11-30T03:30:00Z` conta.
  - "outro responsável recebe 404" nas seis rotas.
  - `PUT` válido → `versao: 2`, e o próximo `/sincronizar` do idoso com `versaoConfig: 1` recebe a nova config; `PUT` com 7 funções → 400 e `GET` continua na versão 1.
  - paginação: 60 eventos → primeira página 50, `antes` = `ocorridoEm` do último → 10.
- [ ] **Step 2:** `pnpm --filter @sapos/api test acompanhados` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `pnpm --filter @sapos/api test` → PASS (todas as rotas da API cobertas: critério 4 da spec).
- [ ] **Step 5: Commit** — `feat(api): painel, eventos e configuração do responsável`

### Task 11: Verificação de ponta a ponta com dois celulares

**Files:**
- Modify: `docs/roteiro-teste-aparelho.md` (seção "Modo responsável (dois celulares)")

**Interfaces:**
- Consumes: tudo das Tasks anteriores, com a API rodando.

- [ ] **Step 1:** `pnpm -r test` → PASS (contratos, API e app); `./gradlew :protecao-android:testDebugUnitTest` → PASS.
- [ ] **Step 2:** Escrever em `docs/roteiro-teste-aparelho.md` a seção "Modo responsável (dois celulares)" e rodá-la: API no computador (com o comando de subir do esqueleto do João), os dois APKs com `EXPO_PUBLIC_API_URL=http://<IP da máquina>:3000`. Passos: (a) parear (critério 1); (b) trocar para "Barrar sem tocar" e, em até ~1 min com o app do idoso na frente, a ligação de teste é barrada (critério 2); (c) voltar a "avisar", ligar do celular de teste e ver "Ligação de golpe avisada" no painel depois de tocar "Não atender" (critério 3); (d) desligar as notificações no idoso e ver "Aviso de golpe desligado" no painel; (e) desligar o Wi-Fi do responsável e ver a faixa "Sem internet". Preencher a tabela de resultados.
- [ ] **Step 3: Commit** — `docs: roteiro do modo responsável com dois celulares`

### Task 12: Tema Sênior com a fonte Atkinson (corte possível)

**Files:**
- Modify: `apps/mobile/src/temaFamilia.ts`, `apps/mobile/app/_layout.tsx` (carregar fonte), `apps/mobile/package.json` (`@expo-google-fonts/atkinson-hyperlegible`, `expo-font` já existe)
- Test: `apps/mobile/__tests__/temaFamilia.test.ts`

**Interfaces:**
- Produces: `temaFamilia.texto.*` ganham `fontFamily` `'AtkinsonHyperlegible_400Regular'` ou `'AtkinsonHyperlegible_700Bold'` conforme o peso (e sem `fontWeight`, que no Android anula a família carregada). A fonte carrega no `_layout` com `useFonts`; enquanto carrega, a splash continua. As telas do idoso (`src/theme.ts`) não mudam.

- [ ] **Step 1: Teste que falha:** todo estilo em `texto` tem `fontFamily` começando com `AtkinsonHyperlegible_`; nenhum tem `fontSize` < 15; os pares de cor `atencao/atencaoFundo` e `protegido/protegidoFundo` têm contraste ≥ 4.5 (função de contraste WCAG no próprio teste).
- [ ] **Step 2:** `pnpm mobile test temaFamilia` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `pnpm mobile test` → PASS; abrir o app no aparelho e conferir a fonte nas telas `/familia` e `/parear`.
- [ ] **Step 5: Commit** — `feat(mobile): fonte Atkinson Hyperlegible no modo responsável`

### Task 13: Ajustes de funções e contatos (primeiro corte)

**Files:**
- Create: `apps/mobile/app/familia/[idosoId]/funcoes.tsx`, `app/familia/[idosoId]/contatos.tsx`
- Modify: `app/familia/[idosoId]/index.tsx` (as duas linhas em "Ajustar o celular")
- Test: `apps/mobile/__tests__/familia-funcoes.test.tsx`, `familia-contatos.test.tsx`

**Interfaces:**
- Consumes: `useEdicaoConfig`, `normalizarNumero` (Task 6).
- Produces: telas dos mockups `AjusteTelaInicial` e `AjusteContatos`. Funções: interruptor por função na ordem fixa `ligar, mensagens, video, fotos, camera`, prévia em grade de 2 colunas (ímpar → última ocupa as duas), linha fixa "“Isso é golpe?” fica sempre". Contatos: até 5 (o botão "Adicionar contato" some no 5º); formulário com nome (obrigatório, até 30), parentesco (até 20), telefone (via `normalizarNumero`), cor (uma das 5 funções); botão "Ajuda" por contato. As duas gravam com "Mandar para o celular". O celular do idoso só guarda isso (Task 3); quem usa é a #3.

- [ ] **Step 1: Testes que falham:** desligar "Vídeo" e mandar → `gravarConfig` sem `video` e com as outras na ordem fixa; prévia com 3 funções → a terceira com `gridColumn: 'span 2'`; adicionar um 5º contato esconde "Adicionar contato"; telefone `"123"` → aviso e contato não salvo; tocar "Ajuda" em "Ana" → `ajuda: true` só nela.
- [ ] **Step 2:** `pnpm mobile test familia-funcoes familia-contatos` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `pnpm mobile test` → PASS.
- [ ] **Step 5: Commit** — `feat(mobile): ajustes de funções e contatos da tela inicial`
