# Código fixo do responsável para destravar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Só o código fixo de 4 dígitos do responsável tira o celular do idoso do launcher. A conferência acontece no próprio celular, sem internet.

**Architecture:** A API sorteia o código e guarda o código, o sal e o hash PBKDF2. O app da família lê e troca o código. O celular do idoso recebe só `{ sal, hash }`, na confirmação do pareamento e em toda sincronização, e o guarda no nativo (SharedPreferences). O nativo confere o código e aplica a trava de 5 erros por 5 minutos. Segurar o relógio abre a tela do código. Com o código certo, aparece um menu com "Voltar ao celular normal" (`restaurarCelular()`) e o painel de demonstração. O pareamento passa a ser obrigatório.

**Tech Stack:** NestJS + Prisma + vitest (API), zod (`packages/contratos`), Kotlin + JUnit (módulo `protecao-android`), Expo/React Native + Jest.

**Spec:** `docs/superpowers/specs/2026-11-30-codigo-destravar-design.md`

## Global Constraints

- **Código:** 4 dígitos, de `0000` a `9999` (zeros à esquerda valem), sorteado com `crypto.randomInt(0, 10000)`.
- **Hash:** PBKDF2-HMAC-SHA256, 100 000 iterações, 32 bytes, com sal aleatório de 16 bytes. O sal e o hash circulam em base64.
- **Vetor de teste**, obrigatório na API e no Kotlin: código `1234`, sal `AAECAwQFBgcICQoLDA0ODw==` (bytes 0..15), hash `hp5sg1DFvrCsw5n7qsO2DSIEM4lrJqZHc00NjxWG4fo=`.
- **Trava:** 5 erros seguidos travam as tentativas por 5 min (`5 * 60_000` ms). O código certo zera a contagem.
- **O código em texto nunca vai para o celular do idoso nem para o log.** A rota do idoso só devolve `{ sal, hash }`.
- **O TOTP do WhatsApp (`Bloqueio`, `Segredo`, `liberar`) não muda.**
- **Textos exatos:**
  - "Código errado. Tente de novo."
  - "Muitas tentativas. Espere 5 minutos e tente de novo."
  - "Este celular ainda não recebeu o código. Ligue a internet e tente de novo."
  - "Voltar ao celular normal"
  - "Painel de demonstração"
  - "Cancelar"
  - "Código para destravar o celular"
  - "Digite no celular dela, segurando o relógio por 1 segundo."
  - "Trocar código"
  - "Sem internet agora. Ligue a internet para continuar."
  - "Tentar de novo"
- **Rodar os testes e2e da API exige um Postgres:**
  - `docker start sapos-db`; se o container não existir, crie-o como em `docs/roteiro-teste-aparelho.md`, "Subar a API no computador";
  - depois, `pnpm --filter api exec prisma migrate deploy` e `pnpm --filter api test:e2e`.

## Review Focus

1. **Idoso que já estava pareado antes desta mudança**, sem código no banco. A sincronização cria o código e já devolve `destravar` (teste na Task 2).
2. **Código com zero à esquerda (`0042`).** O sorteio, o hash e a conferência tratam o código como texto, nunca como número (testes nas Tasks 2 e 3).
3. **O responsável troca o código.** O código antigo continua valendo no celular até a próxima sincronização; depois dela, só o novo vale (teste na Task 4).
4. **Muitas tentativas.** A sexta tentativa, mesmo com o código certo, devolve `travado` enquanto os 5 minutos não passarem (teste na Task 3).
5. **A sincronização falha ou volta sem `destravar`** (API antiga). Nesse caso o código guardado não pode ser apagado (teste na Task 4).

---

### Task 1: Contratos

**Files:**
- Modify: `packages/contratos/src/index.ts` (perto de `RespostaSincronizar`, linha ~97, e de `DetalheAcompanhado`, linha ~108)
- Test: `packages/contratos/src/index.test.ts`

**Interfaces:**
- Produz:
  - `esquemaDestravar = z.object({ sal: z.string().min(1), hash: z.string().min(1) })`;
  - `type Destravar = z.infer<typeof esquemaDestravar>`;
  - `RespostaSincronizar` ganha `destravar: Destravar | null`;
  - `type PareamentoAtual = { pareado: boolean; totalResponsaveis: number; destravar: Destravar | null }`;
  - `DetalheAcompanhado` ganha `codigoDestravar: string | null`;
  - `type CodigoDestravar = { codigoDestravar: string }`.

- [ ] **Step 1:** Teste `esquemaDestravar` aceita `{ sal: 'AAECAwQFBgcICQoLDA0ODw==', hash: 'x' }` e recusa `{ sal: '', hash: 'x' }`.
- [ ] **Step 2:** Rode `pnpm --filter @sapos/contratos test`. Esperado: FAIL.
- [ ] **Step 3:** Acrescente os tipos e o esquema acima.
- [ ] **Step 4:** Rode `pnpm --filter @sapos/contratos test && pnpm --filter @sapos/contratos build`. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(contratos): tipos do código de destravar`.

### Task 2: API — criar, guardar e entregar o código

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (`model Dispositivo`), mais a migração nova `apps/api/prisma/migrations/<data>_codigo_destravar/migration.sql` (gerada com `prisma migrate dev --name codigo_destravar`)
- Create: `apps/api/src/destravar/destravar.ts`, `apps/api/src/destravar/destravar.spec.ts`
- Modify:
  - `apps/api/src/pareamentos/pareamentos.service.ts` (`aceitar`, `atual`);
  - `apps/api/src/sincronizacao/sincronizacao.service.ts` (`sincronizar`);
  - `apps/api/src/acompanhados/acompanhados.service.ts` (`detalhe`) e `acompanhados.controller.ts` (rota nova).
- Test: `apps/api/test/pareamentos.e2e-spec.ts`, `test/sincronizar.e2e-spec.ts`, `test/acompanhados.e2e-spec.ts`

**Interfaces:**
- Consome: a Task 1.
- Produz:
  - campos `codigoDestravar String?`, `salDestravar String?` e `hashDestravar String?` em `Dispositivo`;
  - em `destravar.ts`:
    - `sortearCodigo(): string` (4 dígitos, com zeros);
    - `derivar(codigo: string, salBase64?: string): { sal: string; hash: string }` (sem sal, sorteia 16 bytes);
    - `garantirCodigo(db: Prisma.TransactionClient | PrismaService, idosoId: string): Promise<{ codigo: string; sal: string; hash: string }>` (cria e grava quando falta; quando existe, devolve o que está gravado);
    - `trocarCodigo(db, idosoId): Promise<string>` (código, sal e hash novos);
  - rota `POST /acompanhados/:idosoId/codigo-destravar` → `201 { codigoDestravar }`. Só responsável que acompanha o idoso pode chamar, com a mesma checagem do `GET :idosoId`.

- [ ] **Step 1:** `destravar.spec.ts`:
  - `derivar('1234', 'AAECAwQFBgcICQoLDA0ODw==').hash === 'hp5sg1DFvrCsw5n7qsO2DSIEM4lrJqZHc00NjxWG4fo='`;
  - `sortearCodigo()`, em 200 chamadas, sempre casa com `/^\d{4}$/`;
  - `derivar('0042').sal` decodifica para 16 bytes;
  - dois `derivar('1234')` dão sais diferentes.
- [ ] **Step 2:** E2E:
  - `pareamentos`: depois do aceite, `GET /pareamentos/atual` devolve `destravar` com `sal` e `hash`, sem `codigoDestravar`. Antes do aceite, devolve `destravar: null`.
  - `sincronizar`:
    - a resposta tem `destravar`;
    - um idoso pareado e sem código no banco (zere os três campos com o Prisma antes) recebe `destravar` e o banco passa a ter um código de 4 dígitos;
    - `JSON.stringify(resposta)` não contém o código.
  - `acompanhados`:
    - `GET /acompanhados/:id` traz `codigoDestravar` (`/^\d{4}$/`), e o `derivar(codigo, sal)` dele bate com o `hash` que o idoso recebe;
    - `POST .../codigo-destravar` devolve um código e o `hash` da sincronização seguinte muda;
    - um responsável que não acompanha o idoso recebe 403/404, igual ao `GET`.
- [ ] **Step 3:** Rode `pnpm --filter api test && pnpm --filter api test:e2e`. Esperado: FAIL.
- [ ] **Step 4:** Faça a migração e o `destravar.ts`, com `pbkdf2Sync` do `node:crypto` e os valores das Global Constraints. Ligue tudo:
  - `aceitar` chama `garantirCodigo(tx, idosoId)` dentro da transação;
  - `atual` devolve `destravar` (de `garantirCodigo`) só com `pareado`;
  - `sincronizar` devolve `destravar` (de `garantirCodigo`) sempre que o idoso tem algum `Acompanhamento`, e `null` quando não tem;
  - `detalhe` devolve `codigoDestravar`;
  - controller e service ganham `trocarCodigoDestravar`.
- [ ] **Step 5:** Rode os testes do Step 3. Esperado: PASS.
- [ ] **Step 6:** Commit `feat(api): código fixo de destravar o celular do idoso`.

### Task 3: Nativo — guardar e conferir

**Files:**
- Create:
  - `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/CodigoDestravar.kt`;
  - `apps/mobile/modules/protecao-android/android/src/test/java/com/saposidosos/protecao/CodigoDestravarTest.kt` (use o `FakePrefs.kt` que já existe).
- Modify:
  - `ProtecaoAndroidModule.kt` (duas `Function`, perto de `temTotp`, linha ~594);
  - `modules/protecao-android/src/ProtecaoAndroid.types.ts`, `src/ProtecaoAndroidModule.ts` e `index.ts`.

**Interfaces:**
- Produz, no Kotlin:
  - `class CodigoDestravar(prefs: SharedPreferences, agora: () -> Long)`;
  - `enum Resultado { CERTO, ERRADO, TRAVADO, SEM_CODIGO }`;
  - `fun definir(salBase64: String, hashBase64: String)`, que **não** zera a trava;
  - `fun conferir(codigo: String): Resultado`;
  - `companion fun abrir(context: Context): CodigoDestravar`, com o arquivo de prefs `codigo_destravar`.
- Produz, no JS (`index.ts`):
  - `type ResultadoDestravar = 'certo' | 'errado' | 'travado' | 'sem_codigo'`;
  - `definirCodigoDestravar(sal: string, hash: string): void`;
  - `conferirCodigoDestravar(codigo: string): ResultadoDestravar`.
- No Kotlin, a `Function("conferirCodigoDestravar")` devolve a string em minúsculas.

- [ ] **Step 1:** `CodigoDestravarTest`:
  - sem `definir`, devolve `SEM_CODIGO`;
  - com o vetor das Global Constraints, `conferir("1234")` dá `CERTO` e `conferir("1235")` dá `ERRADO`;
  - com o vetor de `"0042"` (calculado com Node no próprio teste, com o mesmo sal), `conferir("0042")` dá `CERTO` e `conferir("42")` dá `ERRADO`;
  - 5 erros e depois `conferir("1234")` dá `TRAVADO`; com `agora` 5 min + 1 ms depois, dá `CERTO`;
  - o `CERTO` zera a contagem: 4 erros, um certo e mais 4 erros não travam;
  - `definir` com sal e hash novos faz o código antigo dar `ERRADO`.
- [ ] **Step 2:** Rode `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest --tests '*CodigoDestravarTest'`, com `JAVA_HOME`/`ANDROID_HOME` como no `COMO-CONTINUAR`. Esperado: FAIL na compilação.
- [ ] **Step 3:** Implemente com `javax.crypto.SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")`, `PBEKeySpec(codigo.toCharArray(), sal, 100_000, 256)`, `java.util.Base64` e comparação em tempo constante (`MessageDigest.isEqual`). Exponha as funções no módulo e no JS.
- [ ] **Step 4:** Rode o teste do Step 2 e a suíte inteira, `:protecao-android:testDebugUnitTest`. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(protecao): conferir o código de destravar no celular`.

### Task 4: O celular do idoso recebe o código

**Files:**
- Modify: `apps/mobile/src/sincronizacao.ts` (`sincronizarAgora`, linha ~54) e `apps/mobile/app/parear.tsx` (o tipo `Atual` na linha 21 e a consulta na linha ~73)
- Test: `apps/mobile/__tests__/sincronizacao.test.ts`, `__tests__/parear.test.tsx`

**Interfaces:**
- Consome: `RespostaSincronizar.destravar`, `PareamentoAtual` (Task 1) e `definirCodigoDestravar` (Task 3).
- Produz: `export function guardarDestravar(d: Destravar | null | undefined): void` em `src/sincronizacao.ts`. Com `null`/`undefined` não faz nada, e falha do nativo nunca derruba a sincronização.

- [ ] **Step 1:** Testes:
  - a sincronização com `destravar: { sal: 's', hash: 'h' }` chama `definirCodigoDestravar('s', 'h')`;
  - com `destravar: null`, ou sem o campo, não chama;
  - com o `definirCodigoDestravar` lançando, a sincronização ainda devolve `'ok'`;
  - em `parear.test.tsx`: quando `/pareamentos/atual` devolve `{ pareado: true, totalResponsaveis: 1, destravar: { sal: 's', hash: 'h' } }`, chama `definirCodigoDestravar('s', 'h')` antes de `marcarPareado`.
- [ ] **Step 2:** Rode `cd apps/mobile && npx jest __tests__/sincronizacao __tests__/parear`. Esperado: FAIL.
- [ ] **Step 3:** Implemente `guardarDestravar` e chame em `sincronizarAgora` e em `parear.tsx`, trocando `Atual` por `PareamentoAtual`.
- [ ] **Step 4:** Rode os mesmos testes. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(mobile): celular do idoso guarda o código de destravar`.

### Task 5: Relógio → código → menu

**Files:**
- Modify:
  - `apps/mobile/src/vigia.ts` (`conferirCodigo`);
  - `apps/mobile/app/codigo-responsavel.tsx`;
  - `apps/mobile/app/inicio.tsx` (o `onLongPress` do relógio);
  - `apps/mobile/app/demo.tsx` (tira os botões "Voltar ao celular normal" e "Digitar o código do responsável").
- Test: `apps/mobile/__tests__/bloqueio-telas.test.tsx`, `__tests__/inicio.test.tsx`, `__tests__/demo.test.tsx`

**Interfaces:**
- Consome: `conferirCodigoDestravar` (Task 3), `sincronizar()` (de `src/sincronizacao.ts`) e `marcarRestaurado`/`restaurarCelular`, que já existem.
- Produz: `conferirCodigo(codigo: string): ResultadoDestravar`, que repassa o nativo e devolve `'sem_codigo'` quando o nativo lança. O tipo `ResultadoCodigo` antigo sai.

- [ ] **Step 1:** Testes em `bloqueio-telas.test.tsx`:
  - com `conferirCodigoDestravar` dando `'certo'` e "Liberar o celular", aparecem "Voltar ao celular normal", "Painel de demonstração" e "Cancelar";
  - "Voltar ao celular normal" chama `restaurarCelular` e deixa `foiRestaurado()` em `true`;
  - "Painel de demonstração" faz `router.replace('/demo')`;
  - "Cancelar" faz `router.replace('/inicio')`;
  - `'errado'` mostra "Código errado. Tente de novo." e limpa as caixas;
  - `'travado'` mostra "Muitas tentativas. Espere 5 minutos e tente de novo.";
  - `'sem_codigo'` mostra "Este celular ainda não recebeu o código. Ligue a internet e tente de novo." e chama `sincronizar()`;
  - em `inicio.test.tsx`: segurar o relógio por 1 s faz `router.push('/codigo-responsavel')`, e não `/demo`;
  - em `demo.test.tsx`: os textos "Voltar ao celular normal" e "Digitar o código do responsável" não existem.
- [ ] **Step 2:** Rode `npx jest __tests__/bloqueio-telas __tests__/inicio.test __tests__/demo`. Esperado: FAIL.
- [ ] **Step 3:** Implemente:
  - o menu é um estado da própria tela `codigo-responsavel.tsx`, com componentes `Botao`: escuro, altura 112, para "Voltar ao celular normal"; contorno, altura 96, para os outros dois;
  - continua com 4 caixas;
  - remova os testes do painel que cobriam os botões retirados.
- [ ] **Step 4:** Rode os mesmos testes e a suíte toda, `npx jest`. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(mobile): segurar o relógio pede o código do responsável`.

### Task 6: Pareamento obrigatório

**Files:**
- Modify: `apps/mobile/app/parear.tsx` (o botão "Fazer isso depois", linha ~128, e as mensagens de falha, linhas ~111-112) e `apps/mobile/app/index.tsx`
- Test: `apps/mobile/__tests__/parear.test.tsx` e `__tests__/index.test.tsx` (crie se não houver; o padrão de mock de `../src/modo` está em `modo.test.tsx`)

**Interfaces:**
- Consome: `lerModo()` e `lerPareado()` de `src/modo.ts`.

- [ ] **Step 1:** Testes:
  - `parear.tsx` não tem "Fazer isso depois";
  - na falha por rede, mostra "Sem internet agora. Ligue a internet para continuar." e um botão "Tentar de novo" que pede o código outra vez;
  - `index.tsx`: com o modo `idoso` e `lerPareado()` falso, redireciona para `/parear`; com o modo `idoso` e pareado, para `/inicio`; com o modo `responsavel`, para `/familia`.
- [ ] **Step 2:** Rode `npx jest __tests__/parear __tests__/index`. Esperado: FAIL.
- [ ] **Step 3:** Implemente. Em `index.tsx`, leia `lerPareado()` junto com `lerModo()`.
- [ ] **Step 4:** Rode os mesmos testes e `npx jest`. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(mobile): launcher só depois de parear com o responsável`.

### Task 7: Cartão do código no app da família

**Files:**
- Modify: `apps/mobile/src/familia/api.ts` e `apps/mobile/app/familia/[idosoId]/index.tsx` (o cartão fica depois da seção "Proteção", linha ~56)
- Test: `apps/mobile/__tests__/familia-detalhe.test.tsx` (os mocks estão em `__tests__/familia-mocks.ts`)

**Interfaces:**
- Consome: `DetalheAcompanhado.codigoDestravar` e a rota `POST /acompanhados/:idosoId/codigo-destravar` (Task 2).
- Produz: `trocarCodigoDestravar(idosoId: string): Promise<CodigoDestravar>` em `src/familia/api.ts`.

- [ ] **Step 1:** Testes:
  - com `codigoDestravar: '0427'`, aparecem "Código para destravar o celular", os dígitos `0 4 2 7` (um `Text` com `accessibilityLabel="Código 0 4 2 7"`) e "Digite no celular dela, segurando o relógio por 1 segundo.";
  - "Trocar código" pede confirmação. "Trocar" chama `trocarCodigoDestravar` e mostra o código novo; "Cancelar" não chama;
  - com `codigoDestravar: null`, o cartão não aparece.
- [ ] **Step 2:** Rode `npx jest __tests__/familia-detalhe`. Esperado: FAIL.
- [ ] **Step 3:** Implemente no estilo da tela, com `texto`/`cores` de `src/temaFamilia.ts`.
- [ ] **Step 4:** Rode o mesmo teste e `npx jest`. Esperado: PASS.
- [ ] **Step 5:** Commit `feat(familia): mostrar e trocar o código de destravar`.

### Task 8: Fechamento

**Files:**
- Modify: `docs/roteiro-teste-aparelho.md` (o item (l) "Voltar ao celular normal" vira o fluxo com código; a tabela também muda)

- [ ] **Step 1:** Reescreva o item (l):
  - segurar o relógio → código errado (aviso) → 5 erros (trava) → código do app da família → menu → "Voltar ao celular normal";
  - pareamento sem "Fazer isso depois";
  - trocar o código na família → depois de ~1 min com o app do idoso aberto, só o novo vale.
- [ ] **Step 2:** Rode tudo:
  - `npx tsc --noEmit` (em `apps/mobile`, antes regenere as rotas com `timeout 60 npx expo start --port 8095`);
  - `npx jest`;
  - `:protecao-android:testDebugUnitTest`;
  - `pnpm --filter api test`, `pnpm --filter api test:e2e` e `pnpm --filter @sapos/contratos test`.

  Esperado: tudo PASS.
- [ ] **Step 3:** Commit `docs: roteiro do código de destravar`.
