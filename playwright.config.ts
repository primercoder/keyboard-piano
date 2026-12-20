import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 2,
  timeout: 20000,
  use: {
    baseURL: 'http://127.0.0.1:5174',
    viewport: { width: 1360, height: 860 },
    channel: process.env.CHROME || existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined,
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5174 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:5174',
  },
})
