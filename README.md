# sapos-idosos

App família anti-golpe (Hack Brasil 2026, trilha Cibersegurança). Instalado pelo filho ou neto no celular do idoso, junta um launcher simplificado, o aviso de ligações de números denunciados e o verificador **"Isso é golpe?"**.

O verificador responde em linguagem simples: **"Pare. É golpe."**, **"Parece seguro"** ou **"Não deu para ter certeza"**, com os motivos e o que fazer. Ele funciona na tela do app e também pelo WhatsApp: basta encaminhar a mensagem para o nosso número.

## Como o verificador decide

1. **Máscara (LGPD):** CPF, telefone, cartão e e-mail viram `***` no próprio celular, antes de qualquer envio.
2. **Regras fixas** (`packages/regras`): combinações fortes viram "golpe" na hora, sem internet. Exemplos: número novo pedindo dinheiro, link escondido pedindo Pix, alguém pedindo um código, falso banco ou INSS com link. As regras nunca dizem "seguro".
3. **IA, só na dúvida** (`apps/api`): um agente Mastra com Claude Haiku interpreta a mensagem e devolve uma resposta validada por schema. Se a IA disser "parece seguro" depois que as regras viram algo suspeito, a resposta vira "sem certeza". Sem internet ou com erro, a resposta também é "Não deu para ter certeza".

## Estrutura

```
apps/mobile/      App Expo (Android) + módulo Kotlin da triagem de ligações
apps/api/         NestJS + Prisma (Postgres) + Mastra + Twilio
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
| `POST /whatsapp/webhook` | Recebe mensagens do WhatsApp (Twilio) e responde com o veredito |

### Variáveis da API

`DATABASE_URL`, `ANTHROPIC_API_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` (por exemplo, `whatsapp:+14155238886`), `TWILIO_WEBHOOK_URL` (a URL pública exata do webhook) e `HASH_SALT`. As chaves ficam só no `.env` do servidor, nunca no APK nem no git.

## Testar pelo WhatsApp (sandbox da Twilio)

1. No WhatsApp, mande `join <código>` para o número do sandbox (o código fica no console da Twilio, em *Messaging → Try it out → Send a WhatsApp message*).
2. Encaminhe para esse número uma mensagem suspeita, por exemplo: *"Oi mãe, troquei de número. Salva esse. Consegue fazer um Pix de R$ 1.800 pra mim? É urgente, te devolvo amanhã."*
3. A resposta chega em poucos segundos.

## Publicar (VPS)

```bash
cp apps/api/.env.example deploy/.env   # chaves, DOMINIO e POSTGRES_PASSWORD
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --build
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env exec api npx prisma db seed
```

O domínio precisa apontar para a VPS (o Caddy emite o certificado HTTPS sozinho). No console da Twilio, o webhook do sandbox deve ser `https://<domínio>/whatsapp/webhook`, igual a `TWILIO_WEBHOOK_URL`.

## App (APK)

O endereço da API entra no build: `EXPO_PUBLIC_API_URL=https://<domínio>`. Os passos de build e de teste no aparelho estão em [`docs/roteiro-teste-aparelho.md`](docs/roteiro-teste-aparelho.md).

## Dados

Todos os números, nomes, domínios e mensagens de exemplo são inventados (edital 6.9).
