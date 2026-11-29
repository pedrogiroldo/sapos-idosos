import { existsSync } from 'node:fs';

// Os testes leem as mesmas variáveis do .env local (banco de desenvolvimento).
if (existsSync('.env')) process.loadEnvFile('.env');
