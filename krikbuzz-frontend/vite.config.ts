import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      devOptions: {
        enabled: false,
      },
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'KRIKBUZZ LIVE',
        short_name: 'Krikbuzz',
        description: 'Live cricket match centre with over strip, predictions, and commentary.',
        theme_color: '#07100C',
        background_color: '#07100C',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,woff}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/ws/, /^\/oauth2\//],
        runtimeCaching: [
          {
            // NEVER cache auth responses, tokens, push keys, or personal favourite vote endpoints
            urlPattern: /\/api\/(auth|push)\/|\/api\/matches\/[^/?#]+\/favourite(?:[?#]|$)/,
            method: 'GET',
            handler: 'NetworkOnly',
          },
          {
            // Read-only hub list, match meta, summary, lineups, scorecard, and public favourites
            urlPattern: /\/api\/matches(?:\/[^/?#]+(\/(summary|lineups|scorecard|favourites))?)?(?:[?#]|$)/,
            method: 'GET',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'krikbuzz-match-meta',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
