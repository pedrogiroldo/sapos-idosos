# Imagem da API. Construa a partir da raiz do repositório:
#   docker build -f apps/api/Dockerfile -t sapos-api .
FROM node:22-slim AS base
# O motor de migrações do Prisma precisa do OpenSSL, que a imagem slim não traz.
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/regras/package.json packages/regras/
COPY packages/contratos/package.json packages/contratos/
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
# O lockfile cita o app mobile; o package.json dele basta para o pnpm, que instala só a API.
COPY apps/mobile/package.json apps/mobile/
RUN pnpm install --frozen-lockfile --filter api...
COPY packages/regras packages/regras
# Contratos do modo responsável: a API só usa os tipos, que o build lê do código-fonte.
COPY packages/contratos packages/contratos
COPY apps/api apps/api
RUN pnpm --filter @sapos/regras build && pnpm --filter api build

FROM base
ENV NODE_ENV=production
COPY --from=build /app /app
WORKDIR /app/apps/api
EXPOSE 3000
# Aplica as migrações pendentes e sobe a API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
