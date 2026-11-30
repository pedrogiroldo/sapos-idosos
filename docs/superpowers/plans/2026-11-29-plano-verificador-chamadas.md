# Verificador de chamadas (assistente de IA + sincronização da base) — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Trava:** nada deste plano é implementado antes da mensagem explícita do Pedro "pode implementar".

**Goal:** Ligação de desconhecido para o celular do idoso é atendida por uma assistente de voz, sem o celular tocar; legítimo chega com um resumo na tela, golpe é encerrado e registrado. De quebra, o app baixa da API a base de números denunciados.

**Architecture:** O app vira o discador padrão do Android. Para um desconhecido, ele pede à API uma ligação da Twilio para o próprio aparelho, atende as duas em silêncio e junta na conferência da operadora (o áudio é juntado pela rede, não pelo app). A Twilio (ConversationRelay) transcreve e fala; a API NestJS conversa por WebSocket usando um agente Mastra e publica a decisão, que o app consulta a cada segundo. Toda a lógica de decisão do aparelho fica numa máquina de estados em Kotlin puro, testada na JVM.

**Tech Stack:** Kotlin (Expo Modules API, `InCallService`, `CallScreeningService`, JUnit 4), Expo SDK 58 + expo-router + jest-expo, NestJS + Prisma + Postgres + Better Auth (sessão anônima) + Mastra (`claude-haiku-5-5`), Twilio Voice (REST `Calls`, TwiML `<Connect><ConversationRelay>`), `ws`, zod, pnpm workspaces, JDK 17.

**Spec:** `docs/superpowers/specs/2026-11-29-verificador-chamadas-design.md` (leia antes; este plano parte dele). Base: `docs/superpowers/specs/2026-11-19-prototipo-modo-protegido-design.md`.

## Global Constraints

- Android mínimo API 29; aparelho de referência Galaxy A55 (Android 14). Gradle com `export JAVA_HOME=~/.sdkman/candidates/java/17.0.13-tem`.
- `onScreenCall()` só lê dados locais; nada de rede nem de JS. Rede só depois, no `ServicoChamadas`.
- **Queda segura:** antes de o idoso entrar na conversa, qualquer falha (API, Twilio, conferência, tempo) vira "toca + tela de cuidado". Nunca desligar por falha nossa.
- Tempos: resposta de `POST /chamadas` 3 s; chegada da perna da Twilio 10 s (20 s com `contaDeTeste`); conversa da assistente 90 s na API e 120 s no app; resumo tocando 30 s; despedida antes de desligar 4 s; consulta da decisão a cada 1 s; 5 consultas seguidas com erro = falha.
- Limites na API: 6 chamadas por hora por usuário; `TimeLimit` 180 s na ligação da Twilio; no máximo 4 falas de quem ligou.
- A assistente sempre abre com: "Oi, aqui é a assistente virtual da {tratamento}. Eu sou um programa de computador e atendo as ligações dela. Quem fala e o que deseja?" Ao barrar: "Não posso passar esta ligação. Se for importante, fale com a família dela." Nunca diz que é gente; nunca passa dado do idoso.
- Copy do idoso: frases curtas, "você", sem jargão ("phishing", "spam", "fraude"), nunca "É seguro". "Não atender" sempre existe. `frase` de resumo: até 90 caracteres.
- Modo protegido: texto ≥17px, frases 20px, alvos 64px, sem transparência, cores de `apps/mobile/src/theme.ts`, sem `fontFamily`.
- Não gravar áudio (Twilio `Record` desligado) nem transcrição. Guardar só número, data, duração, decisão e `frase` mascarada, por 30 dias.
- Chaves (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_NUMERO`, `ANTHROPIC_API_KEY`) só em variável de ambiente da API. Nada no APK nem no git.
- Edital (REG 6.9): só dados sintéticos versionados. Seeds e testes usam `+55119000000NN` e nomes inventados. Número real só em `apps/api/prisma/seed.demo.json` e `apps/api/.env`, ambos no `.gitignore`.
- Tipos de golpe (strings exatas): `falso_banco`, `falso_parente`, `falso_inss`, `pix_urgente`, `codigo_verificacao`, `link_falso`, `outro`.
- Pacote Android `com.saposidosos.app`; módulo Kotlin `com.saposidosos.protecao`; scheme `saposidosos`.
- Antes de usar API de biblioteca (NestJS, Prisma, Better Auth, Mastra, Twilio, Expo Modules), consultar a documentação atual.
- Não invadir as issues #2 (motor de verificação, WhatsApp), #3 (launcher) e #5 (painel e push da família): só as interfaces descritas aqui.

## Review Focus

1. **Internet cai no meio da conversa da assistente** (5 consultas seguidas com erro) → o celular toca com a tela de cuidado; a ligação não cai. Teste: `MaquinaAssistenteTest.consultaFalhandoTocaComCuidado` (Task 8).
2. **Quem ligou desiste antes de a ligação da Twilio chegar** → a ligação da Twilio que chegar depois é recusada sem tocar, e a API é avisada (`desistiu`). Teste: `MaquinaAssistenteTest.ligacaoDaAssistenteForaDeHoraERecusada` (Task 8).
3. **Outra ligação chega durante o atendimento da assistente** (desconhecido ou contato) → recusada como ocupado, sem derrubar a conferência. Teste: `MaquinaAssistenteTest.segundaLigacaoDuranteFluxoERecusada` (Task 8).
4. **A Twilio transcreve algo antes de as ligações estarem juntas** (aviso da conta de teste, ruído) → ignorado; a apresentação só sai depois de "mesclada". Teste: `conversa-voz.spec.ts` "ignora fala antes de mesclar" (Task 4).
5. **O modelo devolve uma `frase` com CPF, jargão, mais de 90 caracteres, ou devolve lixo** → mascarada, cortada, ou trocada por "Não deu para saber quem é." com decisão `sem_certeza`. Teste: `atendente.spec.ts` (Task 5).

Também coberto em tarefa: configuração ausente (sem telefone cadastrado) → `POST /chamadas` responde 409 e o app toca normal (Task 3 e Task 8).

---

## Adendo de execução (29/11, depois do "pode implementar")

Rulings do executor, registrados aqui porque mudam o que as tarefas dizem:

1. **A API já existia.** A branch `feat/motor-golpe-whatsapp` (issue #2, João) tem `apps/api` (NestJS, Prisma, Mastra, Twilio, vitest) e `packages/regras`. Foi mesclada em `issue-4`. Task 1 pulada; Task 2 pulada na API. Custo se errado: o PR desta issue passa a depender do PR da #2.
2. **Sem Better Auth:** a identidade é uma chave por aparelho (Task 3). Quando a issue #5 trouxer sessão/pareamento, `Dispositivo` se liga à conta. Custo se errado: uma migração.
3. **Motor de verificação:** usa as regras de `@sapos/regras` direto, mais as regras de telefone (Task 5). Não grava a fala.
4. **Fase 0** depende de uma pessoa com o aparelho. As tarefas que não dependem dela (3, 4, 5, 7, 8, 10, 11, 12) andam antes; a Task 9 é escrita conforme a documentação do Android e ajustada com o que o Teste 0.4 medir.

5. **Uma pergunta só (pedido do Pedro, 29/11, durante a execução):** a assistente não conversa. Faz a pergunta de abertura, ouve **uma** resposta e decide (legítimo → toca com o resumo; golpe → despede e desliga; não deu para saber → toca com cuidado). Sai o limite de 4 falas (vira 1), a espera pela resposta cai de 90 s para 30 s na API, e o agente só classifica (não produz fala de continuação; `continuar` vira `sem_certeza`). Vale sobre o texto das Tasks 4 e 5 e das Global Constraints.

Cada tarefa afetada traz um bloco "Ajuste de execução" que vale sobre o texto original dela.

---

## Alternativas comparadas (resumo; detalhes e fontes no spec)

| Decisão | Opções | Custo | Escolha |
|---|---|---|---|
| Como a ligação chega à assistente | **Conferência no celular do idoso** · desvio da operadora + número BR (DIDWW US$ 6/mês) · assistente liga de volta · tudo no aparelho | Conferência: US$ 1,15/mês do número + ~US$ 0,14/min só enquanto a assistente fala; conversa do idoso sai de graça | **Conferência** (teste manual passou; sem configurar operadora, sem número BR). Desvio + DIDWW é a reserva. |
| Provedor de telefonia | **Twilio** · DIDWW (só número/SIP) · Telnyx (sem preço BR publicado) | Twilio para celular BR US$ 0,0663/min | **Twilio** (o time já tem conta com número). |
| Quem ouve, pensa e fala | **Twilio ConversationRelay + Mastra** · Vapi (~US$ 0,08–0,13/min) · Retell (US$ 0,07–0,31/min) · servidor próprio (LiveKit) | ConversationRelay US$ 0,07/min + modelo | **ConversationRelay + Mastra**. Vapi é a reserva se a voz pt-BR for ruim. Servidor próprio é a troca futura para escalar. |

## Peças, ordem e esforço

Esforço em horas de uma pessoa que conhece o repositório. Trilhas API e Android andam em paralelo depois da Fase 0.

| Fase | Peça | Tarefas | Esforço |
|---|---|---|---|
| 0 | Testes que decidem | 0.1–0.6 | 3–4 h |
| 1 (API) | Esqueleto mínimo (se ninguém criou) | 1 | 2 h |
| 1 | Base de números denunciados | 2 | 1 h |
| 1 | Chamadas: registro, Twilio, decisão, eventos | 3 | 3 h |
| 1 | Voz: TwiML, WebSocket, conversa | 4 | 3 h |
| 1 | Agente atendente + motor provisório | 5 | 2 h |
| 2 (Android) | Decisão da triagem + fila | 7 | 1 h |
| 2 | Máquina de estados da assistente | 8 | 3 h |
| 2 | Discador: serviço de chamadas, cliente HTTP, plugin | 9 | 5 h |
| 3 (telas) | Tela de chamada e teclado | 10 | 2 h |
| 3 | Resumo, lista de atendidas, painel de demo | 11 | 2 h |
| 3 | Conexão com a API, sincronização da base, passo da assistente | 12 | 2 h |
| 4 | Limpeza de 30 dias + teste de instalação | 6 | 2 h |
| 4 | Roteiro no aparelho e ensaio da demo | 13 | 2 h |
| | **Total** | | **33–34 h** (≈ 13 h de API, 9 h de Android, 6 h de telas, 5–6 h de testes e ensaio) |

Prioridade se faltar fôlego (corta de baixo para cima): Tasks 3, 4, 5, 7, 8, 9, 11 (as duas cenas) → 10 → 2 e 12 (base) → 6 → 13 é obrigatória antes de mostrar a alguém.

**Dependências de quem criar o esqueleto de `apps/api`:** as Tasks 2–6 precisam de NestJS rodando, Prisma + Postgres, Better Auth com sessão anônima e um guard que entregue `usuarioId`, Mastra instalado e uma URL pública HTTPS/WSS. Se as issues #2 ou #5 já tiverem criado isso, **pule a Task 1** e adapte só os nomes do guard e do decorator. Se não, a Task 1 cria o mínimo e os outros constroem em cima.

---

## Fase 0: testes baratos que decidem

Registre cada resultado em `docs/roteiro-teste-aparelho.md`, numa seção nova "Fase 0 da assistente" (data, aparelho, operadora, plano, resultado, medidas). **Se 0.3 ou 0.4 falharem, pare e volte ao Pedro** com as medidas; o caminho reserva (desvio + DIDWW) está no spec.

Preparação comum:
```bash
export TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... TWILIO_NUMERO=+1...   # do painel da Twilio, nunca no git
export IDOSO=+55DDDNUMERO                                               # celular de teste (A55)
```
No painel da Twilio: verificar o número do A55 em Verified Caller IDs; ligar o Brasil em Voice → Geo Permissions.

### Teste 0.1: o chip permite conferência

- [ ] No A55 com o chip da demo: receber uma ligação do celular B, receber outra do celular C, tocar "Mesclar". Passa se os três se ouvem.
- [ ] Repetir em cada chip disponível (Claro/TIM, pré e pós) e anotar a tabela operadora × plano × passou.
- Se falhar num chip: a assistente fica desligada nele; segue com os que passam.

### Teste 0.2: a Twilio alcança o celular; número exibido; custo

- [ ] Rodar:
```bash
curl -s -X POST "https://api.twilio.com/2010-04-01/Accounts/$TWILIO_ACCOUNT_SID/Calls.json" \
  -u "$TWILIO_ACCOUNT_SID:$TWILIO_AUTH_TOKEN" \
  --data-urlencode "To=$IDOSO" --data-urlencode "From=$TWILIO_NUMERO" \
  --data-urlencode 'Twiml=<Response><Say language="pt-BR">Teste da assistente. Um, dois, três.</Say><Pause length="30"/></Response>'
```
Esperado: JSON com `"status": "queued"`; o A55 toca em segundos.
- [ ] Anotar: o número que aparece na tela (é o `TWILIO_NUMERO`? aparece igual em duas ligações?); se toca o aviso em inglês da conta de teste e se ele espera uma tecla; o preço da ligação no registro (Monitor → Logs → Calls).
- Se não tocar: conferir Geo Permissions e Verified Caller IDs. Se o número vier oculto ou trocado: a Task 8 usa a janela de tempo em vez do número (já prevista). Se o custo fugir de ~US$ 0,07/min: atualizar a conta no spec.

### Teste 0.3: a ligação da Twilio entra na conferência (na mão)

- [ ] Com uma ligação comum ativa no A55 (celular B), rodar o `curl` do 0.2, atender a segunda ligação, apertar uma tecla se o aviso pedir, tocar "Mesclar".
- Passa se o celular B ouve "Teste da assistente". Se falhar: parar e voltar ao Pedro.

### Teste 0.4: o app faz isso sozinho (código descartável)

- [ ] Criar **fora do repositório** (`~/spikes/sapos-discador`) um app Android mínimo em Kotlin com `InCallService` e o papel `ROLE_DIALER` que: (1) ao receber a 1ª ligação, atende com `Call.answer(0)` e `setMuted(true)`; (2) ao receber a 2ª, atende, manda `playDtmfTone('1')`/`stopDtmfTone()`, espera 6 s e chama `primeira.conference(segunda)`; (3) escreve no `Logcat` com hora: estados das duas `Call`, `details.callCapabilities`, `getConferenceableCalls()`, e se surgiu uma `Call` de conferência (`children.size == 2`).
- [ ] Rodar 3 vezes: ligar do celular B, depois disparar o `curl` do 0.2. `adb logcat -s SpikeDiscador`.
- Passa se: nas 3 vezes o celular B ouve a Twilio sem ninguém tocar no A55; o tempo entre a 1ª ligação ser atendida e a conferência existir é ≤ 8 s (sem contar o aviso da conta de teste); com o A55 sobre a mesa não se ouve a conversa (testar rota fone de ouvido + `AudioManager.STREAM_VOICE_CALL` no mínimo).
- Anotar o que funcionou (ordem de chamadas, se a 1ª entra em espera sozinha ao atender a 2ª, rota de áudio): vira o comportamento da Task 9.
- Se falhar: parar e voltar ao Pedro com o log.

### Teste 0.5: ordem triagem × serviço de chamadas

- [ ] No mesmo app descartável, adicionar um `CallScreeningService` que só registra `onScreenCall` (e dar a ele o papel de triagem). Ligar de um desconhecido e de um contato salvo.
- Passa se: desconhecido → `onScreenCall` aparece antes de `onCallAdded`; contato → `onScreenCall` não aparece.
- Se falhar: na Task 9, `ServicoChamadas` consulta os contatos (`READ_CONTACTS`, `ContactsContract.PhoneLookup`) e chama `decidir` ele mesmo; a Task 7 não muda.

### Teste 0.6: voz em pt-BR pelo ConversationRelay

- [ ] No painel da Twilio, aceitar o adendo de recursos de IA (Voice → Settings → General).
- [ ] Subir um servidor de eco descartável (Node + `ws`, ~30 linhas, fora do repositório) atrás de um túnel HTTPS (`cloudflared tunnel --url http://localhost:8080`): a cada mensagem `prompt`, responde `{"type":"text","token":"Você disse: <voicePrompt>","last":true}`.
- [ ] Ligar com o `curl` do 0.2 trocando o TwiML por `<Response><Connect><ConversationRelay url="wss://SEU-TUNEL/ws" language="pt-BR" welcomeGreeting="Oi, aqui é a assistente. Quem fala?"/></Connect></Response>` e conversar.
- Passa se entende frases comuns e responde em até ~1,5 s com voz natural. Anotar voz/provedor.
- Se a conta de teste recusar o ConversationRelay: pôr crédito (US$ 20). Se a voz for ruim: testar `ttsProvider="Google"` e `"Amazon"`; se nenhuma servir, voltar ao Pedro com a opção Vapi.

---

## Mapa de arquivos

```
apps/api/                                   (Task 1 cria, se não existir)
  prisma/schema.prisma                      modelos: NumeroDenunciado, BaseVersao, ConfigChamadas, ChamadaAssistida, EventoChamada
  prisma/seed.ts  prisma/seed.demo.json*    *fora do git
  src/auth/sessao.guard.ts  usuario-id.decorator.ts
  src/numeros-denunciados/                  Task 2
  src/chamadas/                             Task 3 (controller, service, telefonia.ts, telefonia-twilio.ts, limpeza.ts)
  src/voz/                                  Task 4 (twiml.controller.ts, voz.gateway.ts, conversa-voz.ts)
  src/atendente/                            Task 5 (atendente.ts, atendente-mastra.ts, motor-verificacao.ts, frase.ts)
apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/
  Decisao.kt (modifica)  FilaAssistente.kt  MaquinaAssistente.kt  ServicoChamadas.kt  ClienteChamadas.kt
  TriagemService.kt (modifica)  ProtecaoAndroidModule.kt (modifica)  BaseLocal.kt (modifica)
apps/mobile/modules/protecao-android/plugin/index.ts (modifica)  index.ts  src/*.ts (modificam)
apps/mobile/app/  chamada.tsx  discar.tsx  chamada-resumo.tsx  ligacoes-atendidas.tsx  demo.tsx (modifica)  primeira-execucao.tsx (modifica)
apps/mobile/src/  api.ts  sincronizarBase.ts  textos.ts (modifica)
docs/roteiro-teste-aparelho.md (modifica)
```

---

### Task 1: Esqueleto mínimo de `apps/api` (pular se já existir)

> **Ajuste de execução (29/11): TAREFA PULADA.** O esqueleto já existe (branch do João, mesclada). O que faltava dele (identidade do aparelho, WebSocket) foi para as Tasks 3 e 4.

**Files:**
- Create: `apps/api/package.json`, `tsconfig.json`, `nest-cli.json`, `src/main.ts`, `src/app.module.ts`, `src/saude.controller.ts`, `src/prisma.service.ts`, `src/auth/auth.ts`, `src/auth/sessao.guard.ts`, `src/auth/usuario-id.decorator.ts`, `prisma/schema.prisma`, `.env.example`, `test/saude.e2e-spec.ts`, `test/apoio.ts`
- Create: `docker-compose.yml` (raiz, Postgres 16, bancos `sapos` e `sapos_teste`)
- Modify: `.gitignore` (adicionar `apps/api/.env`, `apps/api/prisma/seed.demo.json`)

**Interfaces:**
- Produces:
  - `PrismaService` (injetável, estende `PrismaClient`).
  - `SessaoGuard` (`CanActivate`): valida a sessão do Better Auth (plugin `anonymous`) pelo cabeçalho `Authorization: Bearer <token>`; 401 sem sessão.
  - `@UsuarioId()`: decorator de parâmetro que devolve `string`.
  - `test/apoio.ts`: `criarApp(): Promise<INestApplication>` e `sessaoDeTeste(app): Promise<{ token: string; usuarioId: string }>` (cria sessão anônima), `limparBanco()`.
  - Scripts: `pnpm --filter api dev`, `test` (unitários), `test:e2e` (usa `DATABASE_URL` do banco `sapos_teste`), `prisma:migrate`, `seed`.
  - `main.ts` usa o adaptador de WebSocket `ws` (`@nestjs/platform-ws`) e mantém o corpo cru disponível para validar assinatura de webhook.

- [ ] **Step 1: Teste que falha** — `test/saude.e2e-spec.ts`: `GET /saude` → 200 `{ ok: true }`; `GET /saude/privada` sem token → 401; com o token de `sessaoDeTeste` → 200 `{ usuarioId: <o mesmo> }`.
- [ ] **Step 2:** `docker compose up -d && pnpm --filter api test:e2e` → FAIL (projeto não existe).
- [ ] **Step 3:** Criar o projeto NestJS, Prisma com as tabelas do Better Auth, Better Auth com `anonymous`, guard, decorator, `saude.controller.ts` com as duas rotas. Como montar o Better Auth no Nest (adaptador ou handler manual) é escolha de quem implementa, consultando a documentação atual.
- [ ] **Step 4:** `pnpm --filter api prisma:migrate && pnpm --filter api test:e2e` → PASS (3 testes).
- [ ] **Step 5: Commit** — `feat(api): esqueleto NestJS com Prisma e sessão anônima`

### Task 2: Base de números denunciados na API

> **Ajuste de execução (29/11): TAREFA PULADA na API.** `GET /numeros-denunciados?desde=` já existe em `apps/api/src/numeros/` e devolve `{ versao, numeros }` (lista vazia quando `desde` é a versão atual; sem a chave `alterada`; sem sessão). O app se adapta a esse formato na Task 12.

**Files:**
- Create: `apps/api/src/numeros-denunciados/numeros-denunciados.module.ts`, `.controller.ts`, `.service.ts`, `apps/api/prisma/seed.ts`, `apps/api/prisma/numeros.sinteticos.json`
- Modify: `apps/api/prisma/schema.prisma`, `apps/api/src/app.module.ts`
- Test: `apps/api/test/numeros-denunciados.e2e-spec.ts`

**Interfaces:**
- Consumes: `SessaoGuard`, `PrismaService` (Task 1).
- Produces:
  - Modelos: `NumeroDenunciado { numero String @id; tipo String }`, `BaseVersao { id Int @id @default(1); versao Int }`.
  - `GET /numeros-denunciados?desde=<int>` (com sessão) → `{ versao: number; alterada: false }` quando `desde === versao`; senão `{ versao: number; alterada: true; numeros: { numero: string; tipo: TipoGolpe }[] }` com a lista inteira. `desde` ausente ou inválido → lista inteira.
  - `seed.ts`: grava os 50 números de `numeros.sinteticos.json` (`+5511900000001`…`+5511900000050`, tipos variados entre os 7) mais os de `seed.demo.json` se existir, e sobe `versao` em 1.

- [ ] **Step 1: Teste que falha** — sem token → 401; com seed de 3 números e versão 4: `?desde=` → `alterada: true`, `versao: 4`, 3 números em E.164; `?desde=4` → `{ versao: 4, alterada: false }` sem a chave `numeros`; `?desde=2` → lista inteira; `?desde=abc` → lista inteira.
- [ ] **Step 2:** `pnpm --filter api test:e2e numeros` → FAIL.
- [ ] **Step 3:** Implementar modelos, migração, service, controller e seed.
- [ ] **Step 4:** `pnpm --filter api test:e2e numeros` → PASS. `pnpm --filter api seed` → imprime `50 números, versão 1`.
- [ ] **Step 5: Commit** — `feat(api): rota da base de números denunciados com seed sintético`

### Task 3: Chamadas na API (registro, Twilio, decisão, eventos)

> **Ajuste de execução (29/11).** A API já existe (branch `feat/motor-golpe-whatsapp` do João, mesclada nesta branch): NestJS 12 em ESM (imports com `.js`), Prisma 7 (`src/generated/prisma`, `PrismaService` em `src/prisma/`), **vitest** (unitários `src/**/*.spec.ts` com `pnpm --filter api test <padrão>`; e2e `test/*.e2e-spec.ts` com `pnpm --filter api test:e2e <padrão>`, contra o Postgres do `docker-compose.yml` e `apps/api/.env`), `@nestjs/throttler`, `twilio`, `@mastra/core`, `@sapos/regras`. **Não há Better Auth nem sessão.** Siga os padrões desses arquivos (veja `src/whatsapp/` e `src/verificacao/`). Onde este texto disser jest, `SessaoGuard`, `@UsuarioId()` ou `usuarioId`, vale o que está neste ajuste.
>
> **Integração (30/11, branch `integracao`):** a chave própria do aparelho saiu. As rotas `/chamadas/*` usam a sessão do Better Auth do modo responsável com `@Papel('idoso')` (403 no celular da família), e `dispositivoId` é o `Dispositivo.id` desse modo. Não existe mais `POST /chamadas/dispositivos` nem `ChaveGuard`. No app, `src/api.ts` passa pela porta `src/api/cliente.ts`, e o nativo recebe o token da sessão por `definirConexao` sempre que ele muda.

> **Identidade do aparelho (substitui a sessão):** modelo `Dispositivo { id (cuid); chaveHash String @unique; criadoEm }`. `POST /chamadas/dispositivos` (sem autenticação, limitado a 5 por hora por IP com o throttler) → 201 `{ id, chave }`, onde `chave` são 32 bytes aleatórios em hex e só o `sha256(HASH_SALT + chave)` é gravado. Todas as outras rotas `/chamadas/*` exigem `Authorization: Bearer <chave>` por um `ChaveGuard` (401 sem chave válida) e recebem o id pelo decorator `@DispositivoId()`. Arquivos: `src/chamadas/chave.guard.ts`, `dispositivo-id.decorator.ts`. Em todos os modelos e tipos desta tarefa, `usuarioId` vira `dispositivoId`. Nos testes, um auxiliar `test/apoio-chamadas.ts` com `criarDispositivo(app): Promise<{ id: string; chave: string }>` e limpeza das tabelas desta tarefa. Variáveis novas no `.env.example`: `TWILIO_NUMERO`, `URL_PUBLICA`, `TWILIO_CONTA_DE_TESTE=true`. A migração é criada com `pnpm --filter api db:migrate --name chamadas`. Acrescente testes: sem `Authorization` → 401; chave errada → 401.

**Files:**
- Create: `apps/api/src/chamadas/chamadas.module.ts`, `chamadas.controller.ts`, `chamadas.service.ts`, `telefonia.ts`, `telefonia-twilio.ts`, `tipos.ts`
- Modify: `apps/api/prisma/schema.prisma`, `apps/api/src/app.module.ts`, `apps/api/.env.example` (`TWILIO_*`, `URL_PUBLICA`, `TWILIO_CONTA_DE_TESTE=true`)
- Test: `apps/api/test/chamadas.e2e-spec.ts`

**Interfaces:**
- Consumes: `SessaoGuard`, `@UsuarioId()`, `PrismaService`.
- Produces (`tipos.ts`):
```ts
export type DecisaoAssistente = 'legitimo' | 'golpe' | 'sem_certeza';
export type EstadoChamada = 'pedida' | 'conectada' | 'conversando' | 'decidida' | 'encerrada';
export type ResultadoChamada = 'atendeu' | 'recusou' | 'desistiu' | 'falhou';
export type TipoEvento = 'golpe_barrado' | 'ligacao_aprovada' | 'sem_certeza' | 'desistiu' | 'falhou';
export const TELEFONIA = Symbol('TELEFONIA');
export interface Telefonia {
  ligar(p: { para: string; chamadaId: string }): Promise<{ sid: string }>;
  desligar(sid: string): Promise<void>;
}
```
  - Modelos: `ConfigChamadas { usuarioId @id; telefone; tratamento; ativa Boolean }`, `ChamadaAssistida { id (cuid); usuarioId; numeroOrigem String?; sidTwilio String?; estado; decisao String?; frase String?; resultado String?; criadaEm; encerradaEm DateTime? }`, `EventoChamada { id; usuarioId; tipo; numeroOrigem String?; frase String?; criadoEm }`.
  - Rotas (todas com sessão):
    - `PUT /chamadas/config` `{ telefone, tratamento, ativa }` (telefone normalizado para E.164 `+55…`; inválido → 400) → 200.
    - `GET /chamadas/config` → `{ telefone, tratamento, ativa, numeroAssistente: TWILIO_NUMERO, contaDeTeste: boolean }`; sem config → 404.
    - `POST /chamadas` `{ numeroOrigem?: string }` → 201 `{ id }` depois de `Telefonia.ligar`; sem config ou `ativa: false` → 409; mais de 6 na última hora → 429; `Telefonia.ligar` lança → 502 e a chamada fica `encerrada` com evento `falhou`.
    - `GET /chamadas/:id` → `{ estado, decisao?, frase? }`; de outro usuário → 404.
    - `POST /chamadas/:id/mesclada` → 204, estado `conversando`, e chama `ChamadasService.aoMesclar(id)` (gancho usado pela Task 4).
    - `POST /chamadas/:id/resultado` `{ resultado: ResultadoChamada }` → 204; grava `resultado`, estado `encerrada`, cria o evento (`atendeu` → `ligacao_aprovada` ou `sem_certeza` conforme a decisão; `recusou` → idem; `desistiu`/`falhou` → igual ao nome) e chama `aoResultado(id, resultado)`.
    - `GET /chamadas/eventos?desde=<ISO>` → `EventoChamada[]` do usuário, mais novos primeiro (interface com a issue #5).
  - `ChamadasService` (usado pela Task 4): `marcarConectada(id)`, `registrarDecisao(id, decisao: DecisaoAssistente, frase: string)` (estado `decidida`; se `golpe`, cria já o evento `golpe_barrado`), `buscarParaVoz(id): Promise<{ id; usuarioId; tratamento; estado } | null>`, `encerrarPorTwilio(sid)`, e os ganchos `aoMesclar`/`aoResultado` como `EventEmitter` (`'mesclada'`, `'resultado'`).
  - `TelefoniaTwilio implements Telefonia`: `ligar` chama a API REST `Calls` com `To = para`, `From = TWILIO_NUMERO`, `Url = ${URL_PUBLICA}/voz/twiml?chamada=<id>`, `StatusCallback = ${URL_PUBLICA}/voz/status`, `TimeLimit = 180`, sem `Record`.

- [ ] **Step 1: Testes que falham** (com `Telefonia` falsa injetada, que registra as chamadas e pode lançar):
  - config: `PUT` com `telefone: "(11) 90000-0001"` grava `+5511900000001`; `telefone: "123"` → 400; `GET` devolve `numeroAssistente` e `contaDeTeste`.
  - `POST /chamadas` sem config → 409; com `ativa: false` → 409; com config → 201 e a falsa recebeu `{ para: '+5511900000001', chamadaId: <id> }`; `numeroOrigem` ausente → 201.
  - a 7ª chamada na mesma hora → 429.
  - `Telefonia.ligar` lança → 502; `GET /chamadas/eventos` tem um `falhou`.
  - `GET /chamadas/:id` de outro usuário → 404.
  - fluxo: `marcarConectada` → `GET` dá `conectada`; `mesclada` → `conversando`; `registrarDecisao(id, 'legitimo', 'Ana, da clínica, quer confirmar sua consulta.')` → `GET` dá `{ estado: 'decidida', decisao: 'legitimo', frase }`; `resultado: 'atendeu'` → `encerrada` e evento `ligacao_aprovada`.
  - `registrarDecisao(id, 'golpe', …)` → evento `golpe_barrado` com o `numeroOrigem`.
  - `resultado: 'desistiu'` → evento `desistiu`.
- [ ] **Step 2:** `pnpm --filter api test:e2e chamadas` → FAIL.
- [ ] **Step 3:** Implementar modelos, migração, service, controller, `TelefoniaTwilio` (SDK `twilio`).
- [ ] **Step 4:** `pnpm --filter api test:e2e chamadas` → PASS.
- [ ] **Step 5: Commit** — `feat(api): chamadas assistidas com Twilio, decisão e eventos`

### Task 4: Voz (TwiML, WebSocket do ConversationRelay, conversa)

> **Ajuste de execução (29/11).** A API já existe (branch `feat/motor-golpe-whatsapp` do João, mesclada nesta branch): NestJS 12 em ESM (imports com `.js`), Prisma 7 (`src/generated/prisma`, `PrismaService` em `src/prisma/`), **vitest** (unitários `src/**/*.spec.ts` com `pnpm --filter api test <padrão>`; e2e `test/*.e2e-spec.ts` com `pnpm --filter api test:e2e <padrão>`, contra o Postgres do `docker-compose.yml` e `apps/api/.env`), `@nestjs/throttler`, `twilio`, `@mastra/core`, `@sapos/regras`. **Não há Better Auth nem sessão.** Siga os padrões desses arquivos (veja `src/whatsapp/` e `src/verificacao/`). Onde este texto disser jest, `SessaoGuard`, `@UsuarioId()` ou `usuarioId`, vale o que está neste ajuste.
>
> O WebSocket é novo no projeto: instale `ws` (e `@nestjs/websockets` + `@nestjs/platform-ws` se usar gateway do Nest; anexar um `WebSocketServer` do `ws` ao servidor HTTP no caminho `/voz/ws` também serve) e ajuste `src/main.ts` e a criação do app nos testes e2e do mesmo jeito. A assinatura dos webhooks segue o padrão de `src/whatsapp/whatsapp.controller.ts` (`twilio.validateRequest` com `TWILIO_AUTH_TOKEN`), usando `URL_PUBLICA` + caminho + query como URL assinada. `buscarParaVoz` devolve `dispositivoId` no lugar de `usuarioId`.

**Files:**
- Create: `apps/api/src/voz/voz.module.ts`, `twiml.controller.ts`, `voz.gateway.ts`, `conversa-voz.ts`, `assinatura-twilio.ts`
- Modify: `apps/api/src/app.module.ts`
- Test: `apps/api/src/voz/conversa-voz.spec.ts`, `apps/api/test/voz.e2e-spec.ts`

**Interfaces:**
- Consumes: `ChamadasService` (Task 3); `Atendente`, `RespostaAtendente`, `Turno` (Task 5; até lá, um falso nos testes):
```ts
export type Turno = { de: 'assistente' | 'pessoa'; texto: string };
export type RespostaAtendente = {
  fala: string;
  decisao: 'continuar' | 'legitimo' | 'golpe' | 'sem_certeza';
  frase?: string;
};
export const ATENDENTE = Symbol('ATENDENTE');
export interface Atendente { responder(historico: Turno[], ctx: { tratamento: string }): Promise<RespostaAtendente>; }
```
- Produces:
  - `ConversaVoz` (classe pura, sem rede):
```ts
export type Saida =
  | { tipo: 'falar'; texto: string }
  | { tipo: 'decidir'; decisao: DecisaoAssistente; frase: string }
  | { tipo: 'encerrar' };
export class ConversaVoz {
  constructor(atendente: Atendente, ctx: { tratamento: string }, agora?: () => number);
  aoMesclar(): Saida[];                       // a apresentação fixa das Global Constraints
  aoOuvir(texto: string): Promise<Saida[]>;   // ignora tudo antes de aoMesclar()
  aoResultado(r: ResultadoChamada): Saida[];
  aoEsgotarTempo(): Saida[];                  // 90 s depois de aoMesclar()
}
```
    Regras: `continuar` → `falar(fala)`; na 4ª fala da pessoa sem decisão → `decidir('sem_certeza', 'Não deu para saber quem é.')`; `legitimo`/`sem_certeza` → `falar('Um momento, vou chamar.')` + `decidir(...)`; `golpe` → `falar(<frase de barrar das Global Constraints>)` + `decidir('golpe', frase)` + `encerrar`; `aoResultado('atendeu')` → `encerrar`; `aoResultado('recusou')` → `falar('Ela não pode atender agora. Tente mais tarde.')` + `encerrar`; erro do atendente ou tempo esgotado → `decidir('sem_certeza', 'Não deu para saber quem é.')`; depois de decidir, novas falas são ignoradas.
  - `POST /voz/twiml?chamada=<id>` (assinatura `X-Twilio-Signature` validada; inválida → 403; chamada inexistente → `<Response><Hangup/></Response>`) → TwiML `<Response><Connect action="{URL_PUBLICA}/voz/fim"><ConversationRelay url="wss://…/voz/ws" language="pt-BR"><Parameter name="chamada" value="<id>"/></ConversationRelay></Connect></Response>` (sem `welcomeGreeting`; voz/provedor conforme o Teste 0.6).
  - `WS /voz/ws`: no `setup`, lê `customParameters.chamada`; chamada inexistente ou fora de `pedida` → fecha a conexão; senão `marcarConectada(id)`. `prompt` com `last: true` → `conversa.aoOuvir(voicePrompt)`. Eventos `'mesclada'`/`'resultado'` do `ChamadasService` → `aoMesclar()`/`aoResultado()`. Cada `Saida`: `falar` → `{ type: 'text', token: texto, last: true }`; `decidir` → `registrarDecisao`; `encerrar` → `{ type: 'end' }` 4 s depois da última fala. Mensagem `error` ou conexão fechada antes de decidir → `registrarDecisao(id, 'sem_certeza', 'Não deu para saber quem é.')`.
  - `POST /voz/fim` → `<Response><Hangup/></Response>`; `POST /voz/status` (`CallStatus` `completed|failed|busy|no-answer`) → `encerrarPorTwilio(CallSid)`. Ambos com assinatura validada.

- [ ] **Step 1: Testes que falham** — `conversa-voz.spec.ts` (atendente falso com respostas programadas):
  - "ignora fala antes de mesclar": `aoOuvir('press any key')` antes de `aoMesclar()` → `[]` e o atendente não é chamado.
  - `aoMesclar()` → uma `falar` com a apresentação exata usando `tratamento: 'dona Maria'`.
  - legítimo: `aoOuvir('sou a Ana da clínica')` com resposta `{ decisao: 'legitimo', fala: '…', frase: 'Ana, da clínica, quer confirmar sua consulta.' }` → `[falar('Um momento, vou chamar.'), decidir('legitimo', frase)]`.
  - golpe → `[falar(<frase de barrar>), decidir('golpe', …), encerrar]`.
  - 4 respostas `continuar` seguidas → a 4ª devolve `decidir('sem_certeza', 'Não deu para saber quem é.')`.
  - atendente lança → `decidir('sem_certeza', …)`.
  - `aoEsgotarTempo()` → `decidir('sem_certeza', …)`; depois disso `aoOuvir` devolve `[]`.
  - `aoResultado('recusou')` → `falar` + `encerrar`; `aoResultado('atendeu')` → `[encerrar]`.
- [ ] **Step 2:** `pnpm --filter api test conversa-voz` → FAIL.
- [ ] **Step 3:** Implementar `ConversaVoz`.
- [ ] **Step 4:** `pnpm --filter api test conversa-voz` → PASS.
- [ ] **Step 5: Testes e2e que falham** — `voz.e2e-spec.ts`: `/voz/twiml` sem assinatura → 403; com assinatura válida (calculada no teste com o `TWILIO_AUTH_TOKEN` de teste) → XML contendo `<ConversationRelay` , `language="pt-BR"`, `<Parameter name="chamada"` e **não** contendo `welcomeGreeting`; cliente `ws` de teste manda `setup` com chamada válida → `GET /chamadas/:id` dá `conectada`; `setup` com chamada inexistente → conexão fechada; depois de `POST …/mesclada`, o cliente recebe um `text` com a apresentação; manda `prompt` (atendente falso responde `golpe`) → recebe `text` de barrar, `GET` dá `decisao: 'golpe'`.
- [ ] **Step 6:** `pnpm --filter api test:e2e voz` → FAIL.
- [ ] **Step 7:** Implementar controller, gateway e `assinatura-twilio.ts` (`twilio.validateRequest`). Para o handshake do WebSocket a regra mínima é a do `setup` acima; validar a assinatura do handshake se a documentação atual da Twilio deixar claro como.
- [ ] **Step 8:** `pnpm --filter api test:e2e voz` → PASS.
- [ ] **Step 9: Commit** — `feat(api): voz da assistente pelo ConversationRelay`

### Task 5: Agente atendente (Mastra) e motor de verificação provisório

> **Mudança de requisito (29/11): uma pergunta só.** A assistente não conversa: ouve uma única resposta e decide. O agente recebe a fala de abertura e a única fala de quem ligou e devolve só a classificação: schema `{ decisao: 'legitimo' | 'golpe' | 'sem_certeza'; quem?: string; motivo?: string; frase?: string }` (sem `fala`, sem `continuar`). Resposta vaga, só "alô", silêncio ou ruído → `sem_certeza`. No `experimentar.ts`, o caso `"alô? quem é?"` espera `sem_certeza`. O prompt não fala em "uma pergunta por vez" nem em conduzir conversa.

> **Ajuste de execução (29/11).** A API já existe (branch `feat/motor-golpe-whatsapp` do João, mesclada nesta branch): NestJS 12 em ESM (imports com `.js`), Prisma 7 (`src/generated/prisma`, `PrismaService` em `src/prisma/`), **vitest** (unitários `src/**/*.spec.ts` com `pnpm --filter api test <padrão>`; e2e `test/*.e2e-spec.ts` com `pnpm --filter api test:e2e <padrão>`, contra o Postgres do `docker-compose.yml` e `apps/api/.env`), `@nestjs/throttler`, `twilio`, `@mastra/core`, `@sapos/regras`. **Não há Better Auth nem sessão.** Siga os padrões desses arquivos (veja `src/whatsapp/` e `src/verificacao/`). Onde este texto disser jest, `SessaoGuard`, `@UsuarioId()` ou `usuarioId`, vale o que está neste ajuste.
>
> O motor do João já existe em `@sapos/regras`. Então: `MotorVerificacao` continua sendo a interface; a implementação passa a se chamar `MotorRegras` (arquivo `motor-regras.ts`, no lugar de `motor-verificacao-provisorio.ts`) e devolve `golpe` quando **`verificarDeterministico(mascarar(texto))` der `golpe` OU as regras de telefone descritas abaixo para o provisório baterem**; senão `sem_certeza`. Não use `VerificacaoService.verificar` (ele grava o texto no banco, e a fala da ligação não pode ser guardada). `limparFrase` usa `mascarar` de `@sapos/regras` para CPF/telefone/cartão em vez de expressões próprias, e mantém as demais regras. O agente segue o padrão de `src/verificacao/mastra-classificador.ts` (`new Agent({ model: 'anthropic/claude-haiku-5-5' })`, `structuredOutput`), atrás de uma interface injetável para o teste trocar por um falso. O script do Step 5 roda com `pnpm --filter api exec tsx src/atendente/experimentar.ts` e só é executado se `ANTHROPIC_API_KEY` existir no `.env`; sem a chave, registre no relatório que ficou pendente.

**Files:**
- Create: `apps/api/src/atendente/atendente.module.ts`, `atendente-mastra.ts`, `motor-verificacao.ts`, `motor-verificacao-provisorio.ts`, `frase.ts`, `prompt.ts`
- Modify: `apps/api/src/voz/voz.module.ts` (provedor `ATENDENTE` → `AtendenteMastra`), `apps/api/.env.example` (`ANTHROPIC_API_KEY`)
- Test: `apps/api/src/atendente/atendente.spec.ts`, `frase.spec.ts`, `motor-verificacao-provisorio.spec.ts`

**Interfaces:**
- Consumes: `Atendente`, `Turno`, `RespostaAtendente`, `ATENDENTE` (Task 4).
- Produces:
```ts
export const MOTOR_VERIFICACAO = Symbol('MOTOR_VERIFICACAO');
export interface MotorVerificacao {
  verificar(texto: string): Promise<{ veredito: 'golpe' | 'parece_seguro' | 'sem_certeza'; tipo?: TipoGolpe; motivos: string[] }>;
}
export function limparFrase(bruta: unknown): string | null;   // frase.ts
export class AtendenteMastra implements Atendente { /* responder(historico, ctx) */ }
```
  - `limparFrase`: não-string ou vazia → `null`; troca CPF (`\d{3}\.?\d{3}\.?\d{3}-?\d{2}`), telefone (10–13 dígitos com ou sem pontuação) e cartão (13–19 dígitos) por `***`; contém "phishing", "spam" ou "fraude" (sem diferenciar maiúsculas) → `null`; corta em 90 caracteres no último espaço e termina com ponto.
  - `MotorVerificacaoProvisorio`: `golpe` quando o texto pede código/senha/Pix/transferência ou quem fala diz ser de banco/INSS/"central de segurança" **e** pede dado ou ação; senão `sem_certeza`. Nunca `parece_seguro`. Quando a issue #2 entregar o motor, troca-se o provedor de `MOTOR_VERIFICACAO` no módulo.
  - `AtendenteMastra.responder`: junta as falas da pessoa, chama `MotorVerificacao.verificar`; se `golpe` → devolve `{ decisao: 'golpe', fala: '', frase: limparFrase(motivos[0]) ?? 'Pediu dados por telefone.' }` **sem chamar o modelo**; senão chama o agente Mastra (`claude-haiku-5-5`, saída estruturada zod `{ fala: string; decisao: enum; quem?: string; motivo?: string; frase?: string }`) e normaliza: `frase = limparFrase(frase)`; decisão `legitimo` sem frase válida → `sem_certeza` com "Não deu para saber quem é."; saída fora do schema ou erro → lança (a `ConversaVoz` vira `sem_certeza`).
  - `prompt.ts`: instruções em português: papel (assistente virtual que atende no lugar de {tratamento}), frases curtas, uma pergunta por vez, nunca dizer que é gente, nunca dar dado do idoso (nem confirmar nome completo, endereço, banco), `legitimo` só com quem é + assunto claro e sem pedido de dado/dinheiro/código, `golpe` quando pedir código, senha, Pix, instalar app, ou pressionar com urgência/ameaça, `frase` no formato "<quem>, <de onde>, quer <assunto>." até 90 caracteres.

- [ ] **Step 1: Testes que falham**
  - `frase.spec.ts`: `limparFrase('Ana, da clínica, quer confirmar sua consulta.')` devolve igual; `'CPF 123.456.789-09 da Maria'` → contém `***` e não contém `123`; `'É spam'` → `null`; string de 200 caracteres → ≤ 90 e termina com `.`; `limparFrase(42)` → `null`; `''` → `null`.
  - `motor-verificacao-provisorio.spec.ts`: `'sou do banco, preciso que ela confirme um código'` → `golpe`; `'faça um pix agora'` → `golpe`; `'sou a Ana da clínica confirmando a consulta de amanhã'` → `sem_certeza`; nunca devolve `parece_seguro` para nenhum dos casos.
  - `atendente.spec.ts` (modelo falso injetado): motor diz `golpe` → resposta `golpe` e o modelo falso **não** foi chamado; modelo devolve `legitimo` com frase com CPF → frase mascarada; `legitimo` com frase `'É fraude não'` → `sem_certeza` com "Não deu para saber quem é."; modelo devolve objeto sem `decisao` → `responder` rejeita.
- [ ] **Step 2:** `pnpm --filter api test atendente frase motor` → FAIL.
- [ ] **Step 3:** Implementar. O agente Mastra recebe o modelo por injeção para o teste trocar por um falso.
- [ ] **Step 4:** `pnpm --filter api test atendente frase motor` → PASS.
- [ ] **Step 5: Verificação com o modelo de verdade** — `pnpm --filter api exec ts-node src/atendente/experimentar.ts` (script pequeno, criado nesta tarefa, que roda 4 conversas fixas com nomes inventados e imprime a decisão): esperado `banco+código → golpe`, `clínica → legitimo`, `"alô? quem é?" → continuar`, `"é o neto, troquei de número, preciso de um pix" → golpe`.
- [ ] **Step 6: Commit** — `feat(api): agente atendente com motor de verificação provisório`

### Task 6: Limpeza de 30 dias e teste de instalação

> **Ajuste de execução (29/11).** A API já existe (branch `feat/motor-golpe-whatsapp` do João, mesclada nesta branch): NestJS 12 em ESM (imports com `.js`), Prisma 7 (`src/generated/prisma`, `PrismaService` em `src/prisma/`), **vitest** (unitários `src/**/*.spec.ts` com `pnpm --filter api test <padrão>`; e2e `test/*.e2e-spec.ts` com `pnpm --filter api test:e2e <padrão>`, contra o Postgres do `docker-compose.yml` e `apps/api/.env`), `@nestjs/throttler`, `twilio`, `@mastra/core`, `@sapos/regras`. **Não há Better Auth nem sessão.** Siga os padrões desses arquivos (veja `src/whatsapp/` e `src/verificacao/`). Onde este texto disser jest, `SessaoGuard`, `@UsuarioId()` ou `usuarioId`, vale o que está neste ajuste. Use `dispositivoId` e o `ChaveGuard` da Task 3.

**Files:**
- Create: `apps/api/src/chamadas/limpeza.ts`
- Modify: `apps/api/src/chamadas/chamadas.controller.ts`, `chamadas.service.ts`, `apps/api/src/voz/twiml.controller.ts`
- Modify (app, depois das Tasks 9 e 12): `.../protecao/ServicoChamadas.kt`, `ProtecaoAndroidModule.kt`, `apps/mobile/modules/protecao-android/index.ts`, `apps/mobile/src/configurarAssistente.ts`
- Test: `apps/api/test/limpeza.e2e-spec.ts`, acréscimo em `chamadas.e2e-spec.ts`, acréscimo em `apps/mobile/__tests__/configurarAssistente.test.ts`

**Interfaces:**
- Produces:
  - `LimpezaChamadas.limpar(agora = new Date()): Promise<{ chamadas: number; eventos: number }>`: apaga `ChamadaAssistida` e `EventoChamada` com mais de 30 dias; roda em `onModuleInit` e a cada 24 h.
  - `POST /chamadas/teste` → 201 `{ id }`: cria duas ligações da Twilio para o telefone do usuário, a segunda 6 s depois da primeira, ambas com o TwiML `/voz/twiml-teste` (`<Say language="pt-BR">Teste da assistente.</Say><Pause length="20"/>`). Conta no limite de 6 por hora. `POST /chamadas/teste/:id/resultado` `{ passou: boolean }` → 204 (o app informa se conseguiu juntar).

  - No app: `testarConferencia(): Promise<boolean>` (função nova do módulo nativo): por 40 s o `ServicoChamadas` entra em modo de teste, atende em silêncio as duas ligações vindas do número da assistente, tenta juntá-las como na Task 9 e resolve `true` se a conferência surgir; desliga tudo ao terminar. `configurarAssistente` passa a: `POST /chamadas/teste` → `testarConferencia()` → `POST /chamadas/teste/:id/resultado`; `false` → devolve o novo resultado `'chip_nao_permite'`, com `definirAssistente({ ligada: false, … })`, e a primeira execução mostra "Neste chip a assistente não funciona. As outras proteções continuam."

- [ ] **Step 1: Testes que falham** — `configurarAssistente` com `testarConferencia` devolvendo `false` → `'chip_nao_permite'` e `ligada: false`; devolvendo `true` → `'ligada'`. `limpar()` com um registro de 31 dias e um de 29 → apaga só o de 31; `POST /chamadas/teste` → a `Telefonia` falsa recebeu 2 chamadas para o telefone da config; sem config → 409.
- [ ] **Step 2:** `pnpm --filter api test:e2e limpeza chamadas` e `pnpm mobile test configurarAssistente` → FAIL.
- [ ] **Step 3:** Implementar (`Telefonia.ligar` ganha o parâmetro opcional `twiml: 'voz' | 'teste'`, padrão `'voz'`).
- [ ] **Step 4:** os dois comandos → PASS. No aparelho: refazer o passo da assistente na primeira execução → o celular recebe duas ligações sem tocar e a assistente fica ligada.
- [ ] **Step 5: Commit** — `feat: limpeza de 30 dias e teste de instalação da assistente`

### Task 7: Decisão da triagem com a assistente

**Files:**
- Modify: `apps/mobile/modules/protecao-android/android/src/main/java/com/saposidosos/protecao/Decisao.kt`, `TriagemService.kt`, `BaseLocal.kt`
- Create: `.../protecao/FilaAssistente.kt`
- Test: `.../src/test/java/com/saposidosos/protecao/DecisaoTest.kt` (acréscimos), `FilaAssistenteTest.kt`, `BaseLocalTest.kt` (acréscimos)

**Interfaces:**
- Produces:
```kotlin
// Decisao.kt
data class Assistente(val numero: String?) : Decisao()
fun decidir(numeroBruto: String?, base: Map<String, String>, regra: Regra, podeAvisar: Boolean, assistenteAtiva: Boolean = false): Decisao

// FilaAssistente.kt
object FilaAssistente {
  fun marcar(numero: String?, agoraMs: Long = System.currentTimeMillis())
  fun consumir(numero: String?, agoraMs: Long = System.currentTimeMillis()): Boolean  // true uma única vez, se marcado há ≤ 10_000 ms
  fun limpar()
}

// BaseLocal.kt (chaves novas no mesmo arquivo de prefs)
var assistenteLigada: Boolean        // chave "assistente_ligada", padrão false
var numeroAssistente: String?        // "numero_assistente", E.164
var contaDeTeste: Boolean            // "conta_de_teste", padrão false
var urlApi: String?                  // "url_api"
var tokenApi: String?                // "token_api"
```
  - Regras de `decidir`: número na base → como hoje (a base ganha da assistente); fora da base (inclusive `null` e número que não normaliza) com `assistenteAtiva` → `Assistente(numero normalizado ou null)`; sem `assistenteAtiva` → `Permitir`.
  - `TriagemService`: `assistenteAtiva = base.assistenteLigada && ehDiscadorPadrao && temRede && base.urlApi != null && base.tokenApi != null` (`ehDiscadorPadrao` por `TelecomManager.getDefaultDialerPackage() == packageName`; `temRede` por `ConnectivityManager.activeNetwork` com `NET_CAPABILITY_INTERNET`). Para `Assistente`: `FilaAssistente.marcar(numero)` e resposta `setSilenceCall(true)`. Uma ligação vinda de `base.numeroAssistente` é sempre permitida em silêncio (`setSilenceCall(true)`), sem passar por `decidir`.

- [ ] **Step 1: Testes que falham**
  - `DecisaoTest`: `foraDaBaseComAssistenteVaiParaAssistente` (`decidir("11988880001", base, AVISAR, true, true) == Assistente("+5511988880001")`); `numeroOcultoComAssistenteVaiParaAssistente` (`null` → `Assistente(null)`); `numeroDeForaDoBrasilVaiParaAssistente` (`"+14155550100"` → `Assistente(null)`); `naBaseGanhaDaAssistente` (número da base com `assistenteAtiva = true` → `Avisar`); `semAssistenteContinuaPermitindo`.
  - `FilaAssistenteTest`: `marcar` + `consumir` do mesmo número → `true`, segunda vez → `false`; depois de 10 001 ms → `false`; `marcar(null)` + `consumir(null)` → `true`; número diferente → `false`.
  - `BaseLocalTest`: padrões (`assistenteLigada == false`, `contaDeTeste == false`, `numeroAssistente == null`) e ida e volta dos cinco campos.
- [ ] **Step 2:** `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest` → FAIL (não compila: `Assistente` não existe).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** mesmo comando → `BUILD SUCCESSFUL`, todos os testes antigos e novos passam.
- [ ] **Step 5: Commit** — `feat(protecao-android): triagem manda desconhecido para a assistente`

### Task 8: Máquina de estados da assistente

**Files:**
- Create: `.../protecao/MaquinaAssistente.kt`
- Test: `.../src/test/java/com/saposidosos/protecao/MaquinaAssistenteTest.kt`

**Interfaces:**
- Produces (Kotlin puro, sem imports de `android.*`):
```kotlin
enum class Estado { OCIOSA, PEDINDO, AGUARDANDO_ASSISTENTE, CONVERSANDO, TOCANDO_RESUMO, COM_IDOSO }
enum class TipoDecisao { LEGITIMO, GOLPE, SEM_CERTEZA }
enum class Resultado { ATENDEU, RECUSOU, DESISTIU, FALHOU }

sealed class Evento {
  data class ChegouDesconhecida(val numero: String?) : Evento()
  data class ApiAceitou(val id: String) : Evento()
  object ApiFalhou : Evento()                       // erro, 409, 429, 5xx ou 3 s sem resposta
  object ChegouLigacaoAssistente : Evento()
  object AssistenteConectou : Evento()              // GET deu estado "conectada"
  object Mesclou : Evento()
  object NaoMesclou : Evento()
  data class ChegouDecisao(val tipo: TipoDecisao, val frase: String) : Evento()
  object ConsultaFalhou : Evento()                  // 5 consultas seguidas com erro
  object IdosoAtendeu : Evento()
  object IdosoRecusou : Evento()
  object QuemLigouDesligou : Evento()
  object TempoEsgotou : Evento()                    // o serviço agenda conforme tempoLimiteMs()
  object ChegouOutraLigacao : Evento()
}

sealed class Comando {
  data class PedirAssistente(val numero: String?) : Comando()
  object AtenderPrimeira : Comando()                // atende mudo
  object AtenderAssistente : Comando()
  object ApertarTecla : Comando()
  object Juntar : Comando()
  object AvisarMesclada : Comando()
  object Tocar : Comando()
  object PararToque : Comando()
  data class MostrarResumo(val frase: String, val cuidado: Boolean) : Comando()
  object MostrarCuidado : Comando()                 // tela de chamada comum com a faixa "Atenda com cuidado"
  object AbrirMicrofone : Comando()
  object DesligarAssistente : Comando()
  object RecusarAssistente : Comando()
  object RecusarOutra : Comando()
  data class DesligarTudo(val aposMs: Long) : Comando()
  data class AvisarResultado(val resultado: Resultado) : Comando()
  data class Registrar(val tipo: String, val numero: String?, val frase: String?) : Comando()  // lista local
}

class MaquinaAssistente(private val contaDeTeste: Boolean) {
  var estado: Estado = Estado.OCIOSA; private set
  fun receber(evento: Evento): List<Comando>
  fun tempoLimiteMs(): Long?   // PEDINDO 3000; AGUARDANDO 10000 (20000 com contaDeTeste); CONVERSANDO 120000; TOCANDO_RESUMO 30000; demais null
}
```
- Transições (a implementação segue esta tabela; qualquer evento não listado para o estado devolve lista vazia):

| Estado | Evento | Novo estado | Comandos |
|---|---|---|---|
| OCIOSA | ChegouDesconhecida(n) | PEDINDO | PedirAssistente(n) |
| OCIOSA | ChegouLigacaoAssistente | OCIOSA | RecusarAssistente |
| PEDINDO | ApiAceitou | AGUARDANDO | AtenderPrimeira |
| PEDINDO | ApiFalhou, TempoEsgotou | OCIOSA | Tocar, MostrarCuidado |
| AGUARDANDO | ChegouLigacaoAssistente | AGUARDANDO | AtenderAssistente + (contaDeTeste ? ApertarTecla : Juntar) |
| AGUARDANDO | AssistenteConectou (só contaDeTeste) | AGUARDANDO | Juntar |
| AGUARDANDO | Mesclou | CONVERSANDO | AvisarMesclada |
| AGUARDANDO | NaoMesclou, TempoEsgotou, ConsultaFalhou | OCIOSA | DesligarAssistente, AbrirMicrofone, Tocar, MostrarCuidado, AvisarResultado(FALHOU) |
| CONVERSANDO | ChegouDecisao(LEGITIMO, f) | TOCANDO_RESUMO | Tocar, MostrarResumo(f, false) |
| CONVERSANDO | ChegouDecisao(SEM_CERTEZA, f) | TOCANDO_RESUMO | Tocar, MostrarResumo(f, true) |
| CONVERSANDO | ChegouDecisao(GOLPE, f) | OCIOSA | Registrar("golpe_barrado", n, f), DesligarTudo(4000) |
| CONVERSANDO | TempoEsgotou, ConsultaFalhou | TOCANDO_RESUMO | Tocar, MostrarResumo("Não deu para saber quem é.", true) |
| TOCANDO_RESUMO | IdosoAtendeu | COM_IDOSO | PararToque, AbrirMicrofone, DesligarAssistente, AvisarResultado(ATENDEU), Registrar("ligacao_aprovada", n, f) |
| TOCANDO_RESUMO | IdosoRecusou, TempoEsgotou | OCIOSA | PararToque, AvisarResultado(RECUSOU), DesligarTudo(4000) |
| PEDINDO…TOCANDO_RESUMO | QuemLigouDesligou | OCIOSA | PararToque, DesligarTudo(0), AvisarResultado(DESISTIU), Registrar("desistiu", n, null) |
| PEDINDO…TOCANDO_RESUMO | ChegouOutraLigacao | (igual) | RecusarOutra |
| COM_IDOSO | QuemLigouDesligou | OCIOSA | (nenhum) |

  `AvisarResultado` só é emitido se a API já tiver aceitado a chamada (há `id`).

- [ ] **Step 1: Testes que falham** — `MaquinaAssistenteTest`, um teste por linha da tabela, mais:
  - `caminhoFelizLegitimo`: sequência completa `ChegouDesconhecida → ApiAceitou → ChegouLigacaoAssistente → Mesclou → ChegouDecisao(LEGITIMO, "Ana, da clínica, quer confirmar sua consulta.") → IdosoAtendeu` produz, na ordem, os comandos das linhas e termina em `COM_IDOSO`.
  - `contaDeTesteApertaTeclaESoJuntaQuandoConecta`: com `contaDeTeste = true`, `ChegouLigacaoAssistente` → `[AtenderAssistente, ApertarTecla]` (sem `Juntar`); `AssistenteConectou` → `[Juntar]`.
  - `consultaFalhandoTocaComCuidado`: em `CONVERSANDO`, `ConsultaFalhou` → contém `Tocar` e `MostrarResumo(_, true)` e **não** contém `DesligarTudo`.
  - `ligacaoDaAssistenteForaDeHoraERecusada`: `ChegouDesconhecida`, `ApiAceitou`, `QuemLigouDesligou`, depois `ChegouLigacaoAssistente` → `[RecusarAssistente]`.
  - `segundaLigacaoDuranteFluxoERecusada`: em `CONVERSANDO`, `ChegouOutraLigacao` → `[RecusarOutra]` e o estado não muda.
  - `apiRecusouTocaNormal`: `PEDINDO` + `ApiFalhou` → `[Tocar, MostrarCuidado]`, sem `AvisarResultado`.
  - `nuncaDesligaPorFalhaAntesDoIdoso`: para cada estado em `PEDINDO, AGUARDANDO` e cada evento em `ApiFalhou, NaoMesclou, TempoEsgotou, ConsultaFalhou`, a lista de comandos não contém `DesligarTudo`.
  - `tempoLimiteMs`: valores exatos, inclusive 20000 com `contaDeTeste`.
- [ ] **Step 2:** `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest --tests '*MaquinaAssistenteTest'` → FAIL.
- [ ] **Step 3:** Implementar `MaquinaAssistente` (guarda `id`, `numero` e `frase` correntes).
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Commit** — `feat(protecao-android): máquina de estados da assistente`

### Task 9: Discador (serviço de chamadas, cliente HTTP, plugin, funções para o JS)

**Files:**
- Create: `.../protecao/ServicoChamadas.kt`, `ClienteChamadas.kt`, `Campainha.kt`, `RegistroLocal.kt`
- Modify: `.../protecao/ProtecaoAndroidModule.kt`, `apps/mobile/modules/protecao-android/plugin/index.ts`, `index.ts`, `src/ProtecaoAndroidModule.ts`, `src/ProtecaoAndroid.types.ts`
- Test: `apps/mobile/modules/protecao-android/plugin/__tests__/plugin.test.ts` (acréscimos), `.../src/test/java/com/saposidosos/protecao/ClienteChamadasTest.kt`, `RegistroLocalTest.kt`

**Interfaces:**
- Consumes: `MaquinaAssistente`, `Evento`, `Comando` (Task 8); `FilaAssistente`, `BaseLocal` (Task 7); rotas da Task 3.
- Produces (Kotlin):
```kotlin
class ClienteChamadas(private val url: String, private val token: String, private val http: Http = HttpPadrao) {
  fun pedir(numero: String?): String?                       // POST /chamadas → id; null em qualquer erro; timeout 3 s
  fun consultar(id: String): Consulta?                      // GET /chamadas/:id; null em erro; timeout 2 s
  fun avisarMesclada(id: String)
  fun avisarResultado(id: String, resultado: Resultado)
}
data class Consulta(val estado: String, val decisao: String?, val frase: String?)
interface Http { fun enviar(metodo: String, url: String, token: String, corpo: String?, timeoutMs: Int): Pair<Int, String>? }

class RegistroLocal(prefs: SharedPreferences) {              // arquivo "protecao_atendidas", no máximo 50 itens, mais novo primeiro
  fun adicionar(tipo: String, numero: String?, frase: String?, quandoMs: Long)
  fun listar(): List<Atendida>
}
```
  - `ServicoChamadas : InCallService`: em `onCallAdded`, para ligação recebida: se `MaquinaAssistente.estado == AGUARDANDO_ASSISTENTE` e (o número é `base.numeroAssistente` **ou** o Teste 0.2 mostrou número instável) → `ChegouLigacaoAssistente`; se o número é o da assistente fora desse estado → `ChegouLigacaoAssistente` (a máquina recusa); se `FilaAssistente.consumir(numero)` → `ChegouDesconhecida`; se há fluxo em andamento → `ChegouOutraLigacao`; senão ligação comum: abre `saposidosos://chamada` e toca a `Campainha` (exceto com `EXTRA_SILENT_RINGING_REQUESTED`). Executa cada `Comando` (rede em uma thread própria; `Call` na principal): `AtenderPrimeira` = `answer(0)` + `setMuted(true)` + rota e volume do Teste 0.4; `ApertarTecla` = `playDtmfTone('1')`, 300 ms, `stopDtmfTone()`; `Juntar` = `conference` conforme o que funcionou no Teste 0.4, emitindo `Mesclou` quando surgir a ligação de conferência com 2 filhas ou `NaoMesclou` em 5 s; `MostrarResumo` = abre `saposidosos://chamada-resumo?frase=…&cuidado=…&numero=…` pelo mesmo mecanismo de tela cheia do alerta; `Tocar`/`PararToque` = `Campainha`; `DesligarAssistente` = `disconnect()` na perna da Twilio; `DesligarTudo(ms)` = espera e desconecta tudo; `Registrar` = `RegistroLocal`. Consulta `GET /chamadas/:id` a cada 1 s entre `ApiAceitou` e a decisão. Agenda `TempoEsgotou` com `tempoLimiteMs()` a cada mudança de estado. `Call.Callback.onStateChanged` → `QuemLigouDesligou` quando a 1ª ligação desconecta. Qualquer exceção ao executar um comando antes de `COM_IDOSO` → trata como `NaoMesclou`.
- Produces (TS, em `index.ts`):
```ts
export type EstadoChamada = { ativa: boolean; recebendo: boolean; numero: string | null; mudo: boolean; vivaVoz: boolean; cuidado: boolean };
export type Atendida = { tipo: 'golpe_barrado' | 'ligacao_aprovada' | 'desistiu'; numero: string | null; frase: string | null; quando: number };
export const temPapelDiscador: () => boolean;
export const pedirPapelDiscador: () => Promise<boolean>;
export const definirConexao: (url: string, token: string) => void;
export const definirAssistente: (c: { ligada: boolean; numeroAssistente: string | null; contaDeTeste: boolean }) => void;
export const assistenteLigada: () => boolean;
export const estadoChamada: () => EstadoChamada;
export const atender: () => void;            // na tela de resumo vira IdosoAtendeu
export const recusar: () => void;            // na tela de resumo vira IdosoRecusou
export const desligar: () => void;
export const alternarMudo: () => void;
export const alternarVivaVoz: () => void;
export const enviarTecla: (digito: string) => void;
export const ligar: (numero: string) => void;   // TelecomManager.placeCall
export const atendidas: () => Atendida[];
export const devolverPapelDiscador: () => void; // abre Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS
export const aoMudarChamada: (ouvinte: (e: EstadoChamada) => void) => { remove: () => void };
```
  - Plugin: serviço `com.saposidosos.protecao.ServicoChamadas` com `android:permission="android.permission.BIND_INCALL_SERVICE"`, `android:exported="true"`, metadados `android.telecom.IN_CALL_SERVICE_UI=true` e `android.telecom.IN_CALL_SERVICE_RINGING=true`, ação `android.telecom.InCallService`; na atividade principal, dois filtros: `android.intent.action.DIAL` + `DEFAULT`, e `DIAL` + `DEFAULT` + `<data android:scheme="tel"/>`; permissões `CALL_PHONE`, `INTERNET`, `ACCESS_NETWORK_STATE`, `MODIFY_AUDIO_SETTINGS`.

- [ ] **Step 1: Testes que falham**
  - `plugin.test.ts`: o manifesto resultante tem o serviço com a permissão e os dois metadados; a atividade principal tem um filtro `DIAL` com `data` de scheme `tel`; as quatro permissões novas; aplicar o plugin duas vezes não duplica nada.
  - `ClienteChamadasTest` (`Http` falso): `pedir("+5511988880001")` com resposta 201 `{"id":"c1"}` → `"c1"` e o corpo enviado é `{"numeroOrigem":"+5511988880001"}` com `Authorization: Bearer <token>`; `pedir(null)` envia `{}`; resposta 409, 429, 500 ou `null` → `null`; `consultar` lê `estado`, `decisao`, `frase`; JSON inválido → `null`.
  - `RegistroLocalTest` (com `FakePrefs`): adicionar 51 itens → `listar()` tem 50, o mais novo primeiro; prefs com JSON corrompido → lista vazia sem lançar.
- [ ] **Step 2:** `pnpm mobile test plugin` e `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest` → FAIL.
- [ ] **Step 3:** Implementar `ClienteChamadas` (`HttpURLConnection`, `org.json`), `RegistroLocal`, plugin, `Campainha` (toque padrão do sistema com `USAGE_NOTIFICATION_RINGTONE`), `ServicoChamadas`, funções do módulo.
- [ ] **Step 4:** os dois comandos → PASS.
- [ ] **Step 5: Build** — `cd apps/mobile && npx expo prebuild -p android --clean && cd android && ./gradlew assembleDebug` → `BUILD SUCCESSFUL`; `grep -c ServicoChamadas app/src/main/AndroidManifest.xml` → `1`.
- [ ] **Step 6: No aparelho** (A55, API da Task 3–5 rodando atrás do túnel, assistente ligada pelo painel de demo da Task 11 ou por `adb shell am` enquanto ela não existe): ligar de um desconhecido → `adb logcat -s ServicoChamadas` mostra, na ordem, `PEDINDO`, `AGUARDANDO_ASSISTENTE`, `CONVERSANDO`; quem ligou ouve a apresentação. Derrubar a API e ligar de novo → o celular toca.
- [ ] **Step 7: Commit** — `feat(protecao-android): discador padrão que junta a ligação com a assistente`

### Task 10: Tela de chamada e teclado

**Files:**
- Create: `apps/mobile/app/chamada.tsx`, `apps/mobile/app/discar.tsx`
- Modify: `apps/mobile/src/textos.ts`
- Test: `apps/mobile/__tests__/chamada.test.tsx`, `discar.test.tsx`

**Interfaces:**
- Consumes: `estadoChamada`, `aoMudarChamada`, `atender`, `recusar`, `desligar`, `alternarMudo`, `alternarVivaVoz`, `enviarTecla`, `ligar` (Task 9).
- Produces: `formatarNumero(numero: string | null): string` em `src/textos.ts` (`"+5511988880001"` → `"(11) 98888-0001"`, `"+551133334444"` → `"(11) 3333-4444"`, `null` → `"Número oculto"`, outro formato → o próprio texto).

- [ ] **Step 1: Testes que falham** (módulo nativo mockado)
  - `chamada`: recebendo → mostra o número formatado, "Atender" e "Não atender"; tocar "Atender" chama `atender`; `cuidado: true` → mostra "Atenda com cuidado" e "Não passe senha nem código." e "Não atender" vem antes de "Atender" na árvore; em andamento → "Desligar", "Viva-voz", "Mudo", "Teclado"; tocar "Mudo" chama `alternarMudo`; evento com `ativa: false` → `router.replace('/inicio')`; "Teclado" mostra 12 teclas e tocar "5" chama `enviarTecla('5')`.
  - `discar`: digitar `1`,`9`,`0` mostra "190"; apagar remove o último; "Ligar" com número vazio não chama `ligar`; com "11988880001" chama `ligar('11988880001')`; aberto com parâmetro `numero` (vindo de `tel:`) já mostra o número.
  - `formatarNumero`: os quatro casos acima.
- [ ] **Step 2:** `pnpm mobile test chamada discar textos` → FAIL.
- [ ] **Step 3:** Implementar as duas telas com os tokens de `src/theme.ts` (alvos 64px, "Desligar" em `danger`, maior que os demais).
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Commit** — `feat(mobile): tela de chamada e teclado do discador`

### Task 11: Resumo da assistente, lista de atendidas e painel de demo

**Files:**
- Create: `apps/mobile/app/chamada-resumo.tsx`, `apps/mobile/app/ligacoes-atendidas.tsx`
- Modify: `apps/mobile/app/demo.tsx`, `apps/mobile/src/textos.ts`
- Test: `apps/mobile/__tests__/chamada-resumo.test.tsx`, `ligacoes-atendidas.test.tsx`, `demo.test.tsx` (acréscimos)

**Interfaces:**
- Consumes: `atender`, `recusar`, `atendidas`, `assistenteLigada`, `definirAssistente`, `temPapelDiscador`, `devolverPapelDiscador`, `aoMudarChamada` (Task 9); `formatarNumero` (Task 10).
- Produces: rota `/chamada-resumo?frase=&cuidado=&numero=`; `descreverAtendida(tipo): string` em `textos.ts` (`golpe_barrado` → "A assistente não deixou passar", `ligacao_aprovada` → "A assistente passou para você", `desistiu` → "Desligou antes de dizer quem era").

- [ ] **Step 1: Testes que falham**
  - `chamada-resumo`: com `frase='Ana, da clínica, quer confirmar sua consulta.'`, `cuidado='false'` → mostra "A assistente atendeu", a frase, o número formatado, e "Atender" antes de "Não atender"; tocar "Atender" chama `atender` e vai para `/chamada`; tocar "Não atender" chama `recusar` e vai para `/inicio`; com `cuidado='true'` → título "Atenda com cuidado", texto "Não passe senha nem código." e "Não atender" antes de "Atender"; sem `frase` → "A assistente filtrou esta ligação."; evento `ativa: false` (quem ligou desistiu) → `router.replace('/inicio')`.
  - `ligacoes-atendidas`: lista vazia → "Nenhuma ligação ainda."; com 2 itens → cada um mostra `descreverAtendida(tipo)`, número formatado e a frase.
  - `demo`: mostra o interruptor "Assistente atende desconhecidos"; ligar chama `definirAssistente` com `ligada: true`; sem papel de discador → interruptor desativado com "Falta virar o telefone padrão"; botões "Ligações atendidas" (navega) e "Devolver o telefone ao aparelho" (chama `devolverPapelDiscador`).
- [ ] **Step 2:** `pnpm mobile test resumo atendidas demo` → FAIL.
- [ ] **Step 3:** Implementar. Resumo no visual do modo protegido (vibração `Haptics.notificationAsync(Success)` ao montar; variante cuidado em `danger-deep` com `Warning`).
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Commit** — `feat(mobile): resumo da assistente, lista de atendidas e controles no painel de demo`

### Task 12: Conexão com a API, sincronização da base e passo da assistente

> **Integração (30/11, branch `integracao`):** a chave própria do aparelho saiu. As rotas `/chamadas/*` usam a sessão do Better Auth do modo responsável com `@Papel('idoso')` (403 no celular da família), e `dispositivoId` é o `Dispositivo.id` desse modo. Não existe mais `POST /chamadas/dispositivos` nem `ChaveGuard`. No app, `src/api.ts` passa pela porta `src/api/cliente.ts`, e o nativo recebe o token da sessão por `definirConexao` sempre que ele muda.

> **Ajuste de execução (29/11).** Não há sessão: `api.ts` exporta `dispositivo(): Promise<{ url: string; chave: string } | null>` no lugar de `sessao()`: na primeira vez faz `POST /chamadas/dispositivos`, guarda `chave` no SecureStore e chama `definirConexao(url, chave)`. A URL da API vem do mesmo lugar que `apps/mobile/src/verificador.ts` já usa (reaproveite a função/variável dele, sem duplicar). `GET /numeros-denunciados` já existe e responde `{ versao, numeros }` sem `alterada`: `sincronizarBase` devolve `'igual'` quando `versao === versaoBase()`, `'atualizada'` quando a versão é outra (grava a lista, mesmo vazia), `'falhou'` em erro ou schema inválido (valide com `tipoGolpeSchema` de `@sapos/regras`). Ajuste os testes do Step 1 a esse formato.

**Files:**
- Create: `apps/mobile/src/api.ts`, `apps/mobile/src/sincronizarBase.ts`, `apps/mobile/src/configurarAssistente.ts`
- Modify: `apps/mobile/app/_layout.tsx`, `apps/mobile/app/primeira-execucao.tsx`, `apps/mobile/src/estadoPermissoes.ts`, `apps/mobile/package.json` (`expo-secure-store`), `apps/mobile/app.json` (`extra.apiUrl` lido de `EXPO_PUBLIC_API_URL`)
- Test: `apps/mobile/__tests__/sincronizarBase.test.ts`, `configurarAssistente.test.ts`, `primeira-execucao.test.tsx` (acréscimos)

**Interfaces:**
- Consumes: rotas das Tasks 1, 2, 3 e 6; `gravarBase`, `versaoBase`, `definirConexao`, `definirAssistente`, `temPapelDiscador`, `pedirPapelDiscador` (módulo nativo).
- Produces:
```ts
// api.ts
export async function sessao(): Promise<{ url: string; token: string } | null>;  // cria a sessão anônima na 1ª vez; token no SecureStore; chama definirConexao; null sem EXPO_PUBLIC_API_URL ou sem rede
export async function pedir<T>(metodo: 'GET' | 'PUT' | 'POST', caminho: string, corpo?: unknown): Promise<T | null>;  // null em qualquer erro; timeout 5 s
// sincronizarBase.ts
export async function sincronizarBase(): Promise<'atualizada' | 'igual' | 'falhou'>;
// configurarAssistente.ts
export async function configurarAssistente(c: { telefone: string; tratamento: string }): Promise<'ligada' | 'falta_discador' | 'falhou'>;
```
  - `sincronizarBase`: `GET /numeros-denunciados?desde=<versaoBase()>`; `alterada: false` → `'igual'`; `alterada: true` → valida com zod, `gravarBase(numeros, versao)`, `'atualizada'`; qualquer erro ou resposta fora do schema → `'falhou'` sem tocar na base.
  - `_layout.tsx`: chama `sessao()` e `sincronizarBase()` ao montar e a cada volta do app para a frente (`AppState` `active`), no máximo uma vez por hora.
  - `configurarAssistente`: sem papel de discador → `'falta_discador'`; `PUT /chamadas/config` com `ativa: true`; `GET /chamadas/config` → `definirAssistente({ ligada: true, numeroAssistente, contaDeTeste })`; erro → `'falhou'` e `definirAssistente({ ligada: false, … })`.
  - `primeira-execucao.tsx`: passo novo, depois dos quatro atuais e com "Fazer depois": "Deixar a assistente atender desconhecidos" → pede o papel de discador, o número do celular e como chamar a pessoa (campo com exemplo "dona Maria"), chama `configurarAssistente`. Resultado `'falhou'` → "Não deu para ligar a assistente agora. As outras proteções continuam."

- [ ] **Step 1: Testes que falham**
  - `sincronizarBase`: API devolve `{ versao: 4, alterada: true, numeros: [{ numero: '+5511900000001', tipo: 'falso_banco' }] }` → `gravarBase` chamado com esses valores, retorna `'atualizada'`; `{ versao: 4, alterada: false }` → `'igual'` e `gravarBase` não chamado; `tipo: 'inventado'` → `'falhou'` e `gravarBase` não chamado; `pedir` devolve `null` → `'falhou'`; a URL pedida contém `desde=<versaoBase()>`.
  - `configurarAssistente`: sem papel → `'falta_discador'` e nenhuma chamada à API; sucesso → `definirAssistente` com `numeroAssistente` da API e `ligada: true`; `PUT` falha → `'falhou'` e `ligada: false`.
  - `primeira-execucao`: o passo da assistente aparece depois dos quatro; "Fazer depois" segue sem chamar `configurarAssistente`.
- [ ] **Step 2:** `pnpm mobile test sincronizarBase configurarAssistente primeira-execucao` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** mesmo comando → PASS; `pnpm mobile test` → todos os testes do app passam.
- [ ] **Step 5: No aparelho** — com a API e o seed da Task 2: abrir o app, abrir o painel de demo → "versão da base" igual à da API e total de números ≥ 50.
- [ ] **Step 6: Commit** — `feat(mobile): conexão com a API, base sincronizada e passo da assistente`

### Task 13: Roteiro no aparelho e ensaio

**Files:**
- Modify: `docs/roteiro-teste-aparelho.md`

- [ ] **Step 1:** Acrescentar ao roteiro a seção "Assistente que atende desconhecidos", com uma tabela a preencher por aparelho/operadora (duas marcas, como pede a issue), cobrindo:
  1. contato salvo liga → toca normal pela nossa tela; atender, mudo, viva-voz, desligar;
  2. fazer uma ligação pelo app de telefone do aparelho → nossa tela aparece; desligar;
  3. discar 190 pelo aparelho → abre o discador do fabricante (não completar a ligação);
  4. fone Bluetooth: receber e falar;
  5. número da base → "Cuidado!" como antes;
  6. desconhecido "Ana, da clínica" → celular não toca, depois toca com o resumo; atender; conversar;
  7. desconhecido "sou do banco, confirme um código" → nada aparece; item na lista "Ligações atendidas"; `GET /chamadas/eventos` tem `golpe_barrado`;
  8. desconhecido que desliga em 3 s → nada toca; evento `desistiu`;
  9. API fora do ar → toca com "Atenda com cuidado";
  10. modo avião de dados no meio da conversa da assistente → toca com cuidado;
  11. número oculto → vai para a assistente;
  12. reiniciar o aparelho → app continua discador e a assistente continua ligada;
  13. "Devolver o telefone ao aparelho" → ligações voltam ao discador do fabricante.
  Para cada linha: o que fazer, o que tem que acontecer, resultado, e os tempos medidos (segundos de silêncio até a apresentação; segundos até o resumo).
- [ ] **Step 2: Ensaio das 10 ligações** — o time encena 5 legítimas e 5 golpes com roteiros e nomes inventados (ex.: clínica, entrega, vizinho, síndico, escola × falso banco, falso neto, falso INSS, código de verificação, prêmio). Anotar decisão e frase de cada uma no roteiro. Meta: nenhum golpe aprovado como legítimo; legítimo barrado no máximo 1 em 5 (os outros podem cair em "sem certeza"). Abaixo da meta: ajustar `apps/api/src/atendente/prompt.ts` e repetir.
- [ ] **Step 3: Reserva da demo** — gravar em vídeo as duas cenas funcionando; anotar no roteiro o passo a passo de ligar/desligar a assistente pelo painel.
- [ ] **Step 4:** `pnpm -r test` → todos os pacotes passam. `cd apps/mobile/android && ./gradlew :protecao-android:testDebugUnitTest` → `BUILD SUCCESSFUL`.
- [ ] **Step 5: Commit** — `docs: roteiro da assistente preenchido e ensaio das ligações`

---

## Riscos (resumo; tabela completa no spec)

- O app não conseguir juntar as ligações por código no A55 → Teste 0.4 decide antes de qualquer peça; reserva: desvio + DIDWW.
- Chip sem conferência → assistente desligada nele; tabela por operadora no Teste 0.1.
- Conta de teste da Twilio (aviso + tecla, só números verificados, ConversationRelay talvez bloqueado) → contorno pela tecla automática; crédito de US$ 20 resolve.
- Silêncio longo para quem liga → medido no 0.4 e no roteiro; meta ≤ 8 s.
- A IA errar → motor obrigatório para `golpe`, dúvida vira "sem certeza" (toca com cuidado), ensaio de 10 ligações.
- Nosso discador atrapalhar ligações comuns → linhas 1–4 e 12–13 do roteiro; botão de devolver o papel.
- Abuso de custo → 6 por hora, 180 s por ligação.

## LGPD (o que o plano garante)

- A assistente se apresenta como programa de computador na primeira frase (Task 4, texto fixo; teste confere).
- Não se grava áudio nem transcrição (Task 3: sem `Record`; Task 4: histórico só em memória).
- Guarda-se número, data, decisão e `frase` mascarada (Task 5, `limparFrase`) por 30 dias (Task 6).
- A Twilio e o provedor de IA processam áudio/texto: entra no aviso à família (texto final e base legal são decisão do time antes de uso com gente de fora).
- Hackathon: só ligações do time e da banca; seeds e testes só com números e nomes inventados.

## Fora deste plano

- Painel, pareamento e push para a família (issue #5): consome `GET /chamadas/eventos` e `PUT /chamadas/config`.
- Motor de verificação e WhatsApp (issue #2): entra trocando o provedor de `MOTOR_VERIFICACAO`.
- Launcher (issue #3). iPhone. Play Store.
- Servidor de voz próprio (LiveKit) no lugar da Twilio; número brasileiro e desvio da operadora (reserva documentada no spec).
- Contatos, histórico e correio de voz no nosso discador; sincronizar a base com o app fechado; alimentar a base com as decisões da assistente.
- Ideias de complemento sem nuvem (aviso antes de abrir o banco depois de falar com desconhecido; escuta no aparelho).
