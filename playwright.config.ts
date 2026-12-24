import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 12_000,
  expect: { timeout: 4000 },
  fullyParallel: true,
  workers: 4
})
