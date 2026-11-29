import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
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
    include: ['**/*.spec.ts'],
  },
});
