import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const api = env.POS_API_PROXY || 'http://localhost:8001'
  const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

  return {
    define: {
      __APP_VERSION__: JSON.stringify(version),
    },
    plugins: [
      vue(),
      tailwindcss(),
      mode === 'development' && vueDevTools(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: 'POS',
          short_name: 'POS',
          description: 'Point of sale',
          display: 'fullscreen',
          orientation: 'any',
          background_color: '#F1F5F9',
          theme_color: '#2B45C7',
          icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
        },
        workbox: {
          // The app shell and fonts work offline. API calls are never served from
          // a cache: sales live in IndexedDB and are synced (src/sync).
          globPatterns: ['**/*.{js,css,html,svg,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      // Dev only: lets a phone or tablet open the app by the computer's Bonjour
      // name (e.g. http://my-mac.local:5173), which survives Wi-Fi IP changes.
      allowedHosts: ['.local'],
      proxy: {
        // Dev only: the Laravel API (pos-backend, docker compose on :8001).
        '/api': { target: api, changeOrigin: true },
      },
    },
  }
})
