# WhatsApp via WAHA no lugar da Twilio: design curto

*29/11/2026 · issue #2 · branch `feat/motor-golpe-whatsapp` · aprovado pelo João*

## Por quê

Nos testes, o canal do WhatsApp roda no [WAHA](https://waha.devlike.pro), um servidor self-hosted que se conecta a um número real por QR code. Assim não dependemos da conta e do sandbox da Twilio. O idoso encaminha a mensagem suspeita a um número de teste e recebe o veredito. A Twilio **sai** do código: ela não convive com o WAHA.

## Objetivos

- O webhook recebe o evento do WAHA e responde com o mesmo texto de hoje:
  - a instrução de uso para "oi", "join…" e mensagens com menos de 15 caracteres;
  - o aviso de tamanho;
  - `formatarResposta`.
- O número nunca é gravado e, no log, aparece só como hash com sal.
- Dá para subir tudo com Docker Compose, sem domínio nem HTTPS para testar.

## Fora desta mudança

- "Digitando…".
- Limite de mensagens por remetente (continua nas pendências da revisão).
- Mídia.

**Anti-objetivo:** expor o WAHA ou o painel dele na internet.

## Abordagens consideradas

- **A. WAHA como serviço do Docker Compose (escolhida):** o webhook vai pela rede interna, e o painel não fica público. Dá para testar nesta máquina e sobe na VPS com o mesmo `up -d`. Contra: o login do WhatsApp fica num volume do servidor.
- **B. WAHA à parte, chamando a URL pública:** precisa de domínio ou túnel já no teste, e o webhook fica exposto na internet.
- **C. WAHA de terceiros:** as mensagens passariam por um serviço de fora, o que vai contra o cuidado com dados do projeto.

Uma variável que escolhesse entre WAHA e Twilio foi descartada: o João preferiu substituir a Twilio.

## Design

### Recebimento: `POST /whatsapp/webhook`

- Confere `X-Webhook-Hmac`:
  - HMAC-SHA512 em hex do **corpo bruto**, com `WAHA_HMAC_KEY`;
  - comparação em tempo constante (`timingSafeEqual`);
  - sem chave, sem cabeçalho ou com valor diferente: 403.
- Por isso, o Nest sobe com `rawBody: true`.
- Responde 200 na hora, e a verificação segue em segundo plano, como hoje.
- Ignora sem responder:
  - `event` diferente de `message`;
  - `payload.fromMe`;
  - `from` terminado em `@g.us`, `@newsletter` ou igual a `status@broadcast`.
- Sem `body` (foto, áudio): recebe a instrução de uso.

### Envio: `WahaEnviador implements EnviadorWhatsapp`

- `POST {WAHA_URL}/api/sendSeen` e depois `POST {WAHA_URL}/api/sendText`:
  - corpo `{ session, chatId, text }`;
  - cabeçalho `X-Api-Key: WAHA_API_KEY`;
  - sessão `WAHA_SESSAO` (padrão `default`).
- O `sendSeen` tenta uma vez e uma falha nele não impede o envio. A documentação do WAHA pede que se marque como lido antes de responder.
- Prazo de 10 s por chamada (`AbortSignal.timeout`).
- Erro com o status HTTP no `code`: o log mostra o código, nunca o corpo da resposta, que pode citar o número.

### Docker Compose

- Serviço `waha`:
  - imagem `devlikeapro/waha` com versão fixa;
  - `WHATSAPP_DEFAULT_ENGINE=GOWS`;
  - `WHATSAPP_START_SESSION=default`;
  - `WHATSAPP_RESTART_ALL_SESSIONS=True`;
  - volume para as sessões;
  - `WHATSAPP_HOOK_URL`, `WHATSAPP_HOOK_EVENTS=message` e `WHATSAPP_HOOK_HMAC_KEY`;
  - `WAHA_API_KEY`, `WAHA_DASHBOARD_USERNAME/PASSWORD` e `WHATSAPP_SWAGGER_USERNAME/PASSWORD`.
- **Produção** (`deploy/docker-compose.prod.yml`):
  - o webhook é `http://api:3000/whatsapp/webhook`;
  - a API usa `WAHA_URL=http://waha:3000`;
  - a porta fica só em `127.0.0.1:3100`, e o QR code é lido por túnel SSH;
  - o Caddy continua passando só para a API.
- **Desenvolvimento** (`docker-compose.yml`), por decisão de Claude:
  - o WAHA chama a API desta máquina por `host.docker.internal:3000` (`extra_hosts: host-gateway`);
  - o painel fica em `127.0.0.1:3100`, porque 3000 e 3001 já estão em uso aqui.

### O que sai

- O pacote `twilio`.
- `twilio-enviador.ts`.
- As variáveis `TWILIO_*` do `.env.example`.
- A seção do sandbox no README, que vira "Testar pelo WhatsApp (WAHA)", com o passo do QR code e o aviso para usar um chip de teste.

### Testes

- **e2e:** o webhook passa a assinar o JSON com HMAC. Cobre:
  - 403 com assinatura falsa;
  - o caso-base dá golpe;
  - instrução de uso e aviso de tamanho;
  - ignorar `fromMe`, grupo e status.
- **Unidade do `WahaEnviador`:** `fetch` simulado, conferindo URL, cabeçalho, corpo e a ordem `sendSeen` → `sendText`.
- **Log:** sem o número.

## Para conferir com o WAHA rodando

- Se o evento `message` já descarta o `fromMe` (o filtro fica de qualquer jeito).
- Se responder para um `from` em `@lid` funciona. Se não funcionar, usar o `@c.us` que vier no evento.
- A versão da imagem e a pasta das sessões do GOWS dentro do contêiner.

## Riscos

- O WAHA não é oficial, e o número pode ser bloqueado: use um chip de teste, nunca o número pessoal de alguém.
- Quem tem acesso ao servidor tem acesso ao número, porque o volume guarda o login.
