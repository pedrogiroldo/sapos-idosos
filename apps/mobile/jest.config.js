module.exports = {
  // Com o cache frio, o primeiro render transforma partes do React Native sob demanda e passa de 5 s.
  testTimeout: 20_000,
  projects: [
    {
      displayName: 'app',
      preset: 'jest-expo',
      // O pacote publica ESM (.mjs) para o bundler; o Jest usa a build CommonJS.
      moduleNameMapper: {
        // O pacote compartilhado entra pelo código-fonte, como no Metro (campo "react-native").
        '^@sapos/regras$': '<rootDir>/../../packages/regras/src/index.ts',
        '^@sapos/contratos$': '<rootDir>/../../packages/contratos/src/index.ts',
        '^lucide-react-native$': '<rootDir>/../../node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
      },
      testPathIgnorePatterns: ['/node_modules/', '<rootDir>/modules/[^/]+/plugin/', '<rootDir>/__tests__/familia-mocks.ts'],
    },
    {
      // Config plugins rodam no Node durante o prebuild, não no app.
      displayName: 'plugin',
      preset: 'jest-expo/node',
      testMatch: ['<rootDir>/modules/*/plugin/**/__tests__/**/*.test.ts'],
    },
  ],
};
