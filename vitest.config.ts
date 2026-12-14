import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default defineConfig((env) =>
  mergeConfig(viteConfig(env), {
    test: {
      environment: 'jsdom',
      include: ['src/**/__tests__/**/*.test.ts'],
      setupFiles: ['src/test/setup.ts'],
      root: fileURLToPath(new URL('./', import.meta.url)),
    },
  }),
)
