import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    // Nos testes, o pacote compartilhado entra pelo código-fonte (no build, pelo dist).
    alias: {
      '@sapos/regras': new URL('../../packages/regras/src/index.ts', import.meta.url).pathname,
      '@sapos/contratos': new URL('../../packages/contratos/src/index.ts', import.meta.url).pathname,
    },
  },
  test: {
    globals: true,
    root: './',
    setupFiles: ['./test/env.ts'],
    include: ['**/*.e2e-spec.ts'],
    // Os testes e2e dividem o mesmo banco: um arquivo por vez.
    fileParallelism: false,
  },
});
