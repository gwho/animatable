import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/__tests__/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/__tests__/**'],
      // `text` for the terminal, `json-summary` for scripts/coverage-summary.mjs.
      reporter: ['text', 'json-summary'],
      // Still write the report when a test fails, so CI can show partial coverage.
      reportOnFailure: true,
    },
  },
});
