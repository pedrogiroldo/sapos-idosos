# sapos-idosos

App família anti-golpe (Hack Brasil 2026, trilha Cibersegurança). Instalado pelo filho ou neto no celular do idoso, junta um launcher simplificado, o aviso de ligações de números denunciados e a **proteção do WhatsApp**.

A proteção lê as mensagens que o idoso recebe enquanto o WhatsApp está aberto. Quando uma delas é golpe, o celular mostra **"Pare. É golpe."**, com os motivos e o que fazer. O app também pausa o WhatsApp, o Facebook e o SMS até o responsável liberar. Também dá para encaminhar uma mensagem suspeita para o nosso número de WhatsApp, que responde **"Pare. É golpe."**, **"Parece seguro"** ou **"Não deu para ter certeza"**.

## Como o verificador decide

1. **Máscara (LGPD):** CPF, telefone, cartão e e-mail viram `***` no próprio celular, antes de qualquer envio.
2. **Regras fixas** (`packages/regras`): combinações fortes viram "golpe" na hora, sem internet. Exemplos: número novo pedindo dinheiro, link escondido pedindo Pix, alguém pedindo um código, falso banco ou INSS com link. As regras nunca dizem "seguro".
3. **IA, só na dúvida** (`apps/api`): um agente Mastra com Claude Haiku interpreta a mensagem e devolve uma resposta validada por schema. Se a IA disser "parece seguro" depois que as regras viram algo suspeito, a resposta vira "sem certeza". Sem internet ou com erro, a resposta também é "Não deu para ter certeza".

## Estrutura

```
apps/mobile/      App Expo (Android) + módulo Kotlin (triagem de ligações, leitura do WhatsApp, bloqueio)
apps/api/         NestJS + Prisma (Postgres) + Mastra + WhatsApp (WAHA)
packages/regras/  Máscara e regras em TypeScript puro, usadas pelo app e pela API
deploy/           Docker Compose de produção (Postgres + API + Caddy com HTTPS)
```

## Rodar localmente

Requisitos: Node 22+, pnpm 10 e Docker.

```bash
pnpm install
docker compose up -d db                  # Postgres em localhost:5432
cp apps/api/.env.example apps/api/.env   # preencha as chaves
pnpm --filter @sapos/regras build
pnpm --filter api exec prisma migrate deploy
pnpm --filter api db:seed
pnpm --filter api start:dev              # API em http://localhost:3000
```

Testes:

```bash
pnpm --filter @sapos/regras test
pnpm --filter mobile test
pnpm --filter api test && pnpm --filter api test:e2e   # e2e precisa do Postgres
```

### Rotas da API

| Rota | O que faz |
|---|---|
| `POST /verificacoes` `{ texto }` | Verifica uma mensagem (até 4000 caracteres, 10 por minuto por IP) |
| `GET /numeros-denunciados?desde=<versão>` | Base de números denunciados (sintética) |
| `POST /whatsapp/webhook` | Recebe mensagens do WhatsApp (WAHA, assinadas com HMAC) e responde com o veredito |

### Variáveis da API

`DATABASE_URL`, `ANTHROPIC_API_KEY`, `WAHA_URL` (endereço do WAHA), `WAHA_API_KEY`, `WAHA_HMAC_KEY` (a mesma chave com que o WAHA assina o webhook), `WAHA_SESSAO` (padrão `default`) e `HASH_SALT`. O Compose também pede `WAHA_PAINEL_USUARIO` e `WAHA_PAINEL_SENHA` (login do painel do WAHA). Gere as chaves com `openssl rand -hex 32`. As chaves ficam só no `.env` do servidor, nunca no APK nem no git.

## Proteção do WhatsApp (no celular do idoso)

1. **Ler a tela:** um serviço de acessibilidade (`LeitorWhatsappService`) escuta só o `com.whatsapp`, e só enquanto ele está na tela. Ele pega as mensagens **recebidas** da conversa aberta; as enviadas pelo idoso e o que ele está digitando ficam de fora. Cada mensagem é analisada uma vez só.
2. **O dicionário é o portão:** mensagem sem nenhum sinal (dinheiro, Pix, link, código, "troquei de número", banco ou INSS…) não sai do celular e não gera nada. O dicionário (`packages/regras/src/sinais.ts`) foi ampliado com uma coletânea dos golpes mais comuns no Brasil (Febraban, Aliança Nacional de Combate a Fraudes Bancárias Digitais/MJ, Serasa): falsa central e compra suspeita, valores a receber, CPF irregular, Receita, Detran e FGTS, falsa taxa de encomenda, falso emprego e renda extra, pedido de foto íntima, Pix "por engano", ameaças e prazos, prêmios. Cada termo tem teste dos dois lados, o golpe e a frase de família parecida (`coletanea.test.ts`).
3. **Regras no celular, sobre as últimas 5 mensagens recebidas:** pegam o golpe dividido em várias mensagens ("troquei de número" e depois "faz um Pix"). Combinação forte é golpe na hora, sem internet.
4. **IA só na dúvida:** vão para a API apenas as mensagens que têm sinal, mascaradas. No máximo uma chamada a cada 10 s.
5. **Alerta:**
   - golpe gera a notificação "Pare. É golpe.", no máximo uma por conversa a cada 10 minutos; o toque abre as instruções e o botão "Ligar para o Pedro";
   - "sem certeza" e "parece seguro" não mostram nada.
6. **Bloqueio (golpe das regras ou da IA, que entende gírias e jeitos de falar fora do dicionário):**
   - o WhatsApp fecha e a tela inicial mostra o quadro "WhatsApp, Facebook e SMS estão pausados.", com "Ligar para o Pedro" e 190, 192 e 193;
   - abrir o WhatsApp, o Facebook, o Messenger ou o SMS volta para a tela inicial;
   - telefone, câmera e fotos continuam livres;
   - o bloqueio continua depois de reiniciar o celular.
7. **Liberação pelo responsável:**
   - o código de 6 dígitos do **Google Authenticator** muda a cada 30 s (TOTP, RFC 6238) e é conferido no celular, sem internet;
   - anotar o código não adianta, e o idoso não tem como passá-lo ao golpista;
   - 5 erros travam por 5 minutos;
   - depois de liberar, a conversa que causou o bloqueio fica **5 minutos sem bloquear de novo** (o aviso continua), para o idoso poder abrir e conferir com a família.

### Como ligar

Na primeira execução do app (ou em **"Falta ativar a proteção"** na tela inicial):

1. **Ativar proteção do WhatsApp:** abre **Configurações → Acessibilidade → Apps instalados**. Ligue **"App família: proteção do WhatsApp"**.
2. **Cadastrar o responsável:** antes, o responsável precisa **instalar o Google Authenticator no celular dele** (grátis, na Play Store ou na App Store). Só ele libera o bloqueio, e sempre pelo código desse app. O App família mostra uma chave de 32 letras.
   - No celular do responsável, abra o Google Authenticator, toque em **+ → Inserir chave de configuração**, use a conta "App família", digite a chave e deixe o tipo **baseada em tempo**.
   - Digite no celular do idoso o primeiro código para confirmar. Depois disso, a chave não aparece mais.
   - Sem responsável cadastrado, o app só avisa e não bloqueia, porque ninguém conseguiria liberar.

Para liberar: no pé da tela inicial, **"Responsável: liberar"** e o código do momento no Google Authenticator.

### Limitações conhecidas

- **Desligar a acessibilidade** nas Configurações contorna o bloqueio. Impedir isso exigiria que o app fosse "dono do dispositivo", o que só se configura com o celular zerado.
- **A tela do WhatsApp muda entre versões.** Os IDs lidos ficam em `ExtratorWhatsapp.kt` e foram conferidos no WhatsApp de 29/11/2026. Se a leitura parar, compare com um `adb shell uiautomator dump` novo.
- **Mensagem que não chega a aparecer na tela não é analisada.** Isso inclui a que fica sem ser aberta e a que chega com o WhatsApp fechado.
- **Economia de bateria:** a One UI (Samsung) pode desligar o serviço. Tire o App família da otimização de bateria.
- **Só Android.** O iPhone não deixa um app ler a tela de outro.

## Testar pelo WhatsApp (WAHA)

O [WAHA](https://waha.devlike.pro) liga um número de WhatsApp de verdade à API, lendo um QR code. Ele **não é oficial** e o WhatsApp pode bloquear o número: use um **chip de teste**, nunca o número pessoal de alguém.

1. Suba o WAHA. Nesta máquina, com a API rodando na porta 3000 e `WAHA_URL=http://localhost:3100` no `apps/api/.env`: `docker compose -f docker-compose.waha.yml --env-file apps/api/.env up -d`. Na VPS ele já sobe com o Compose de produção.
2. Abra o painel em `http://localhost:3100/dashboard` (usuário e senha de `WAHA_PAINEL_USUARIO` e `WAHA_PAINEL_SENHA`). Na VPS, antes, abra o túnel: `ssh -L 3100:127.0.0.1:3100 <vps>`.
3. Na sessão `default`, leia o QR code com o WhatsApp do chip de teste (*Aparelhos conectados → Conectar um aparelho*).
4. De outro celular, encaminhe para esse número uma mensagem suspeita, por exemplo: *"Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã."*
5. A resposta chega em poucos segundos. Grupos, status e mensagens do próprio número são ignorados.

## Publicar (VPS)

```bash
cp apps/api/.env.example deploy/.env   # chaves, DOMINIO e POSTGRES_PASSWORD
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --build
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env exec api npx prisma db seed
```

O domínio precisa apontar para a VPS (o Caddy emite o certificado HTTPS sozinho). O WAHA chama a API pela rede interna do Compose (`http://api:3000/whatsapp/webhook`) e a porta dele (3100) só existe no `127.0.0.1` da VPS: não abra essa porta no firewall. A imagem `devlikeapro/waha:gows-2026.10.1` é para x86; numa VPS ARM, troque por `gows-arm-2026.10.1`.

## App (APK)

O endereço da API entra no build: `EXPO_PUBLIC_API_URL=https://<domínio>`. Os passos de build e de teste no aparelho estão em [`docs/roteiro-teste-aparelho.md`](docs/roteiro-teste-aparelho.md).

## Dados

Todos os números, nomes, domínios e mensagens de exemplo são inventados (edital 6.9).
