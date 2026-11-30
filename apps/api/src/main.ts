import { existsSync } from 'node:fs';

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
// rawBody: o webhook do WAHA confere o HMAC sobre os bytes exatos do corpo.
// A API fica atrás de um proxy (Caddy): o IP real vem do X-Forwarded-For.
app.set('trust proxy', 1);
await app.listen(process.env.PORT ?? 3000);
