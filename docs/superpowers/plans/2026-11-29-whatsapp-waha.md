# WhatsApp via WAHA: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** trocar a Twilio pelo WAHA no canal do WhatsApp da API, sem mudar o que o idoso recebe.

**Arquitetura:**
- O `WahaEnviador` implementa a interface `EnviadorWhatsapp`, que já existe.
- O webhook passa a validar o HMAC-SHA512 do WAHA sobre o corpo bruto e filtra os eventos.
- O WAHA roda como serviço do Docker Compose e chama a API pela rede interna.

**Stack:** NestJS 12 (ESM), Vitest, supertest, `fetch` nativo do Node, imagem Docker `devlikeapro/waha`.

**Spec:** `docs/superpowers/specs/2026-11-29-whatsapp-waha-design.md`

## Restrições globais

- **Textos para o usuário:** são as mesmas constantes de `formatar.ts` (`RESPOSTA_COMO_USAR`, `RESPOSTA_MUITO_LONGA`, `formatarResposta`). Não mudam.
- **Número de quem escreve:**
  - nunca é gravado nem vai para o log;
  - no log aparece só `sha256(HASH_SALT + from)`, com 12 caracteres hex, como já é feito hoje;
  - num erro de envio, o log mostra só o código (o status HTTP do WAHA), nunca a mensagem nem o corpo da resposta.
- **Variáveis da API:**
  - `WAHA_URL` (sem barra no fim; tolerar uma barra final);
  - `WAHA_API_KEY`;
  - `WAHA_HMAC_KEY`;
  - `WAHA_SESSAO` (padrão `default`);
  - `HASH_SALT`.
- **Prazos:** 10 s por chamada ao WAHA (`AbortSignal.timeout(10_000)`).
- **Twilio:** some tudo: o pacote `twilio`, `twilio-enviador.ts`, as `TWILIO_*` e as menções no README e na `description` do `package.json`.
- **Dados de teste:** sintéticos. Números `5511900000099@c.us` e chaves de teste inventadas.
- **Commits:** em português, no padrão `tipo(escopo): …`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Pontos de atenção na revisão

Cada um destes pontos tem um teste na tarefa responsável.

1. **Corpo sem JSON válido ou sem `payload`, mas com HMAC correto:** responde 200 e não envia nada (não pode dar 500).
2. **`X-Webhook-Hmac` com outro tamanho ou com caracteres que não são hex:** dá 403, não uma exceção do `timingSafeEqual`.
3. **`WAHA_HMAC_KEY` vazia no ambiente:** dá 403 sempre, mesmo que o atacante assine com a chave vazia.
4. **`sendSeen` falha (500 ou timeout):** o `sendText` sai do mesmo jeito.
5. **`WAHA_URL` com barra no fim:** o endereço não fica com `//api`.

---

### Tarefa 1: `WahaEnviador`

**Arquivos:**
- Criar: `apps/api/src/whatsapp/waha-enviador.ts`
- Criar: `apps/api/src/whatsapp/waha-enviador.spec.ts`
- Modificar: `apps/api/src/whatsapp/whatsapp.module.ts` (o provider passa a usar `useClass: WahaEnviador`)
- Apagar: `apps/api/src/whatsapp/twilio-enviador.ts`

**Interfaces:**
- Usa: `EnviadorWhatsapp { enviar(para: string, texto: string): Promise<void> }` e `ENVIADOR_WHATSAPP`, de `enviador-whatsapp.ts`.
- Entrega:
  - `class WahaEnviador implements EnviadorWhatsapp`, com `@Injectable()` e as variáveis lidas a cada chamada;
  - `class ErroWaha extends Error { code: number }`, exportada; `code` é o status HTTP.

- [ ] **Passo 1: escrever o teste que falha** (`waha-enviador.spec.ts`, com `vi.stubGlobal('fetch', ...)` e as variáveis `WAHA_URL=http://waha.teste/`, `WAHA_API_KEY=chave-teste` e `WAHA_SESSAO` sem valor):
  - `'marca como lido e depois envia o texto'`:
    - são 2 chamadas, na ordem `http://waha.teste/api/sendSeen` e depois `http://waha.teste/api/sendText`, sem `//`;
    - método `POST`;
    - cabeçalhos `X-Api-Key: chave-teste` e `Content-Type: application/json`;
    - corpo do `sendText`: `{ session: 'default', chatId: '5511900000099@c.us', text: 'oi' }`;
    - corpo do `sendSeen`: `{ session: 'default', chatId: '5511900000099@c.us' }`;
    - as duas chamadas levam um `signal`.
  - `'falha no sendSeen não impede o envio'`: o primeiro `fetch` rejeita e o segundo devolve `ok`. Então `enviar` resolve e o `sendText` foi chamado.
  - `'sendText com erro lança ErroWaha com o status, sem o corpo'`: o `sendText` devolve `{ ok: false, status: 422, text: () => 'chatId 5511900000099 inválido' }`. Então rejeita com `ErroWaha`, `code === 422`, e `message` não contém `5511900000099`.
- [ ] **Passo 2: rodar e ver o teste falhar.** Comando: `pnpm --filter api test -- waha-enviador`. Esperado: FAIL (o módulo não existe).
- [ ] **Passo 3: implementar `WahaEnviador`.**
  - Escrever `enviar(para, texto)`.
  - Montar a base com `WAHA_URL` sem a barra final.
  - Usar `AbortSignal.timeout(10_000)` em cada chamada.
  - `sendSeen` dentro de `try/catch` vazio. Um `!ok` no `sendSeen` também é ignorado.
  - `sendText` com `!ok` lança `new ErroWaha(status)`, com a mensagem `WAHA respondeu ${status}`.
- [ ] **Passo 4: trocar o provider no `whatsapp.module.ts` e apagar `twilio-enviador.ts`.**
- [ ] **Passo 5: rodar os testes e ver passar.** Comando: `pnpm --filter api test -- waha-enviador`. Esperado: PASS.
- [ ] **Passo 6: commit.** Mensagem: `feat(api): envio pelo WAHA no lugar da Twilio`.

### Tarefa 2: webhook do WAHA

**Arquivos:**
- Criar: `apps/api/src/whatsapp/assinatura-waha.ts`
- Criar: `apps/api/src/whatsapp/assinatura-waha.spec.ts`
- Modificar: `apps/api/src/whatsapp/whatsapp.controller.ts`
- Modificar: `apps/api/src/whatsapp/whatsapp.controller.spec.ts` (o remetente vira `5511900000099@c.us`, o erro vira `new ErroWaha(422)` e o log tem `422`, sem o número)
- Modificar: `apps/api/src/main.ts` (`NestFactory.create(AppModule, { rawBody: true })`)
- Reescrever: `apps/api/test/whatsapp.e2e-spec.ts`
- Modificar: `apps/api/package.json` (remover `twilio` e trocar "Twilio" por "WAHA" na `description`), depois rodar `pnpm install` para atualizar o `pnpm-lock.yaml`

**Interfaces:**
- Usa: `ErroWaha` (tarefa 1) e `VerificacaoService.verificar(texto, 'whatsapp')`, que já existe.
- Entrega:
  - `assinaturaWahaValida(corpoBruto: Buffer | undefined, assinatura: string | undefined, chave: string): boolean`, em `assinatura-waha.ts`;
  - a rota `POST /whatsapp/webhook`, que responde 200 com `{}` em JSON.

- [ ] **Passo 1: escrever o teste que falha** (`assinatura-waha.spec.ts`; `hmac` é `createHmac('sha512', 'chave').update(corpo).digest('hex')`):
  - `'aceita o HMAC certo'` → `true`;
  - `'recusa HMAC de outra chave'` → `false`;
  - `'recusa cabeçalho ausente, curto ou que não é hex'` (`undefined`, `'abc'`, `'z'.repeat(128)`) → `false`, sem lançar exceção;
  - `'recusa sempre quando a chave está vazia'`, mesmo com o HMAC calculado com `''` → `false`;
  - `'recusa corpo ausente'` → `false`.
- [ ] **Passo 2: rodar e ver falhar.** Comando: `pnpm --filter api test -- assinatura-waha`. Esperado: FAIL.
- [ ] **Passo 3: implementar `assinaturaWahaValida`.**
  - Recusar se a chave estiver vazia, se não houver corpo, ou se a assinatura não casar com `/^[0-9a-f]{128}$/i`.
  - Se passar, comparar com `timingSafeEqual` entre `Buffer.from(hex, 'hex')`.
- [ ] **Passo 4: rodar e ver passar.** Mesmo comando. Esperado: PASS.
- [ ] **Passo 5: reescrever o e2e** (`whatsapp.e2e-spec.ts`).
  - **Preparação:**
    - `process.env.WAHA_HMAC_KEY = 'chave-hmac-teste'`;
    - `createNestApplication({ rawBody: true })`;
    - `mandar(evento: object, assinatura?)` envia `JSON.stringify(evento)` com `Content-Type: application/json` e `X-Webhook-Hmac`, calculado sobre essa mesma string.
  - **Evento padrão:** `{ event: 'message', session: 'default', payload: { from: '5511900000099@c.us', fromMe: false, body } }`.
  - **Casos:**
    - `'assinatura inválida dá 403 e não envia nada'`.
    - `'caso-base: responde 200 e depois manda o veredito'`: `enviar` é chamado com `'5511900000099@c.us'` e um texto que começa com `'Pare. É golpe.'`.
    - `it.each(['join palavra-teste', 'oi', ''])`: a instrução de uso, sem chamar a IA.
    - `'mensagem sem texto (foto) recebe a instrução de uso'`: `payload` sem `body`, com `hasMedia: true`.
    - `'mensagem gigante recebe o aviso de tamanho'`.
    - `it.each` ignorados, todos com 200 e `enviar` sem chamada depois de 50 ms:
      - `fromMe: true`;
      - `from: '1203630000@g.us'`;
      - `from: 'status@broadcast'`;
      - `from: '1203630000@newsletter'`;
      - `event: 'message.ack'`.
    - `'corpo assinado sem payload dá 200 e não envia nada'`: o evento é `{ event: 'message' }`.
- [ ] **Passo 6: rodar e ver falhar.**
  - Antes, subir o Postgres de teste, como no README e na seção 10 do `memoria.md`: porta 5544, `DATABASE_URL` no `apps/api/.env`.
  - Comando: `pnpm --filter api test:e2e -- whatsapp`. Esperado: FAIL (o controller ainda é o da Twilio).
- [ ] **Passo 7: reescrever o `receber` do controller.**
  - **Assinatura do método:**
    - `@Headers('x-webhook-hmac') assinatura`;
    - `@Req() req: RawBodyRequest<Request>`;
    - `@Body() evento: unknown`.
  - **Verificação:** `assinaturaWahaValida(req.rawBody, assinatura, process.env.WAHA_HMAC_KEY ?? '')`. Se falhar, lança `ForbiddenException`.
  - **Filtro:** só segue se todas estas condições valerem; senão, devolve `{}` sem responder:
    - `event === 'message'`;
    - `payload` é um objeto;
    - `from` é string;
    - `!fromMe`;
    - `from` não termina em `@g.us` nem em `@newsletter`;
    - `from !== 'status@broadcast'`.
  - **Resposta:** chama `void this.responder(from, typeof body === 'string' ? body : '')` e devolve `{}`.
  - **Limpeza:**
    - tirar o `@Header('content-type', 'text/xml')` e o import do `twilio`;
    - trocar o comentário sobre a Twilio por um sobre o WAHA (responde na hora e verifica depois);
    - o `responder` não muda.
- [ ] **Passo 8: atualizar o `whatsapp.controller.spec.ts` e o `main.ts`, e remover o `twilio` do `package.json`.** Depois, `pnpm install`.
- [ ] **Passo 9: rodar tudo.** Comandos:
  - `pnpm --filter api test && pnpm --filter api test:e2e && pnpm --filter api lint && pnpm --filter api build`
  - `grep -rni twilio apps/api/src apps/api/test apps/api/package.json`

  Esperado: tudo verde, e o `grep` não acha nada.
- [ ] **Passo 10: commit.** Mensagem: `feat(api): webhook do WAHA com HMAC e filtro de grupos, status e mensagens próprias`.

### Tarefa 3: Compose, variáveis e README

**Arquivos:**
- Modificar: `docker-compose.yml`
- Modificar: `deploy/docker-compose.prod.yml`
- Modificar: `apps/api/.env.example`
- Modificar: `README.md`

**Interfaces:**
- Usa: as variáveis da API listadas nas restrições globais e a rota `POST /whatsapp/webhook` (tarefa 2).

- [ ] **Passo 1: escolher a versão da imagem.** Rodar `docker pull devlikeapro/waha:latest` e `docker image inspect` para descobrir a versão (pelos labels ou pela data). Fixar a tag de versão mais recente publicada no Docker Hub (`curl -s 'https://hub.docker.com/v2/repositories/devlikeapro/waha/tags?page_size=25'`). Pelo mesmo caminho, confirmar a pasta das sessões do GOWS dentro do contêiner; a esperada é `/app/.sessions`.
- [ ] **Passo 2: serviço `waha` no `deploy/docker-compose.prod.yml`.**
  - **Imagem e reinício:** `image: devlikeapro/waha:<tag>` e `restart: unless-stopped`.
  - **Porta e volume:**
    - `ports: ['127.0.0.1:3100:3000']`;
    - o volume `waha:/app/.sessions`.
  - **Variáveis de ambiente:**
    - `WHATSAPP_DEFAULT_ENGINE: GOWS`, `WHATSAPP_START_SESSION: default` e `WHATSAPP_RESTART_ALL_SESSIONS: 'True'`;
    - `WHATSAPP_HOOK_URL: http://api:3000/whatsapp/webhook`, `WHATSAPP_HOOK_EVENTS: message` e `WHATSAPP_HOOK_HMAC_KEY: ${WAHA_HMAC_KEY:?defina WAHA_HMAC_KEY}`;
    - `WAHA_API_KEY: ${WAHA_API_KEY:?defina WAHA_API_KEY}`;
    - `WAHA_DASHBOARD_USERNAME/PASSWORD` e `WHATSAPP_SWAGGER_USERNAME/PASSWORD`, vindas de `WAHA_PAINEL_USUARIO` e `WAHA_PAINEL_SENHA` (com `:?`).
  - **Na API:** acrescentar `WAHA_URL: http://waha:3000` em `api.environment`.
  - **No Caddy:** não muda.
- [ ] **Passo 3: o mesmo serviço no `docker-compose.yml` de desenvolvimento.**
  - `WHATSAPP_HOOK_URL: http://host.docker.internal:3000/whatsapp/webhook`, com `extra_hosts: ['host.docker.internal:host-gateway']`.
  - As chaves vêm de `apps/api/.env` (`env_file` não serve aqui, porque os nomes do WAHA são outros; usar `${VAR}` com `--env-file apps/api/.env`).
  - Comentário no topo: `docker compose --env-file apps/api/.env up -d waha`.
  - Neste caso, a API usa `WAHA_URL=http://localhost:3100`.
- [ ] **Passo 4: `.env.example`.**
  - **Remover:** as `TWILIO_*`.
  - **Acrescentar, com comentários de uma linha:**
    - `WAHA_URL=http://localhost:3100`;
    - `WAHA_API_KEY=`;
    - `WAHA_HMAC_KEY=`;
    - `WAHA_SESSAO=default`;
    - `WAHA_PAINEL_USUARIO=` e `WAHA_PAINEL_SENHA=`, na parte "Só na VPS / no Compose".
  - **Comentário de como gerar as chaves:** `openssl rand -hex 32`.
- [ ] **Passo 5: README.**
  - **Textos a trocar:**
    - "Twilio" vira "WAHA" na árvore e na tabela de rotas;
    - a lista de variáveis passa a listar as do WAHA.
  - **A seção "Testar pelo WhatsApp (sandbox da Twilio)" vira "Testar pelo WhatsApp (WAHA)", com estes passos:**
    1. Subir o WAHA (o comando do dev ou o `up -d` da VPS).
    2. Abrir o painel em `http://localhost:3100/dashboard`. Na VPS, antes, abrir o túnel com `ssh -L 3100:127.0.0.1:3100 <vps>`.
    3. Ler o QR code da sessão `default` com o WhatsApp do **chip de teste**.
    4. De outro celular, encaminhar a mensagem do caso-base.
  - **Aviso:** o WAHA não é oficial, e o número pode ser bloqueado; nunca use o número pessoal.
  - **Em "Publicar":** trocar a frase sobre o webhook da Twilio por uma dizendo que o WAHA chama a API pela rede interna e que a porta 3100 só existe no `127.0.0.1`.
- [ ] **Passo 6: verificar.** Comandos:
  - `WAHA_HMAC_KEY=x WAHA_API_KEY=x WAHA_PAINEL_USUARIO=x WAHA_PAINEL_SENHA=x DOMINIO=x POSTGRES_PASSWORD=x docker compose -f deploy/docker-compose.prod.yml config -q`
  - `docker compose config -q` (com as mesmas variáveis)
  - `grep -ni twilio README.md apps/api/.env.example deploy docker-compose.yml`

  Esperado: sem erro, e o `grep` não acha nada.
- [ ] **Passo 7: commit.** Mensagem: `chore: WAHA no Docker Compose e README do teste pelo WhatsApp`.

### Tarefa 4: teste de verdade com o WAHA (precisa do João e de um chip de teste)

- [ ] **Passo 1:** gerar as chaves em `apps/api/.env` e subir o WAHA de desenvolvimento. Subir a API pelo `dist` (porta 3000), do mesmo jeito que ela roda hoje.
- [ ] **Passo 2:** o João lê o QR code no painel `http://localhost:3100/dashboard`.
- [ ] **Passo 3:** de outro número, mandar "oi" e depois o caso-base. Esperado: a instrução de uso e, em seguida, "Pare. É golpe.".
- [ ] **Passo 4:** conferir as dúvidas que ficaram da spec, olhando o log da API e o que o WAHA mandou no webhook (sem guardar números):
  - se o `message` traz `fromMe`;
  - se o `from` vem em `@lid` e a resposta chegou;
  - se não chegou: ajustar o destino para o `@c.us` do evento, com teste e commit `fix(api): …`.
- [ ] **Passo 5:** atualizar o `memoria.md`, que fica fora do git: o que mudou, como o WAHA está rodando e como parar.
