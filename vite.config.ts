import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifestFilename: 'manifest.json',
      manifest: {
        name: 'Hakham',
        short_name: 'Hakham',
        description:
          'Plan bíblico cronológico de 365 días y biblioteca personal (Markdown y PDF) para leer cada día, 100% offline.',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'es',
        theme_color: '#1A1513',
        background_color: '#10100F',
        start_url: '/',
        scope: '/',
        categories: ['books', 'reference'],
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Incluye el worker de pdf.js (.mjs) para que los PDF funcionen offline.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,jpg,jpeg,ico,woff,woff2,wasm}'],
        // /api/* son funciones del servidor (Vercel): nunca al precaché.
        globIgnores: ['**/api/**'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // SPA: toda navegación cae a index.html (offline). Los archivos
        // reales (assets, .mjs del worker de pdf.js…) no se interceptan:
        // NavigationRoute solo actúa en peticiones de navegación.
        // /api/ queda explícitamente fuera del fallback SPA.
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/assets\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkOnly',
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
})
