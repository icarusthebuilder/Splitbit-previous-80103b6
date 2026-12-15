import { defineConfig } from 'vitest/config'

// One test run for the whole repo. Tests never need an API key: they use recorded fixtures.
export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/app/test/**/*.test.ts'],
    environment: 'node',
  },
})
