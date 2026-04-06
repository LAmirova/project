import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

// ❗ домен API-туннеля (та же зона, что и у фронта)
const API_PUBLIC_ORIGIN = 'https://prokat-api.ru.tuna.am';

const DEV_PORT = 5175;
const PREVIEW_PORT = 4173;

export default defineConfig(({ command }) => {
  const isDev = command === 'serve';

  return {
    base: '/', // фронт в корне домена

    resolve: {
      alias: { '@': path.resolve(__dirname, 'src') },
    },

    // ───────── dev (npm run dev) ─────────
    server: {
      host: true,
      port: DEV_PORT,
      strictPort: true,
      // ВОТ ЭТО ГЛАВНОЕ: разрешаем туннельный домен
      allowedHosts: ['prokat-app.ru.tuna.am', 'tuna.am'],
      proxy: {
        '/api': { target: 'http://localhost:8010', changeOrigin: true, ws: true },
        '/uploads': { target: 'http://localhost:8010', changeOrigin: true },
      },
    },

    // ──────── preview (npm run preview) ────────
    preview: {
      host: true,
      port: PREVIEW_PORT,
      strictPort: true,
      allowedHosts: ['prokat-app.ru.tuna.am', 'tuna.am'],
    },

    plugins: [
      react(),
      VitePWA({
        devOptions: { enabled: false },
        filename: 'sw.js',
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.svg',
          'robots.txt',
          'apple-touch-icon.png',
          'pwa-192.png',
          'pwa-512.png',
          'pwa-maskable-512.png',
        ],
        manifest: {
          name: 'ArendaCity',
          short_name: 'ArendaCity',
          description: 'Аренда вещей рядом с вами',
          lang: 'ru',
          start_url: '/?source=pwa',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#ffffff',
          theme_color: '#2563eb',
          icons: [
            { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: '/pwa-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            { name: 'Мои объявления', short_name: 'Объявления', url: '/my/items' },
            { name: 'Сообщения', short_name: 'Сообщения', url: '/messages' },
            { name: 'Сделки', short_name: 'Сделки', url: '/deals' },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /\/(?:uploads|images|img|static)\/.*\.(?:png|jpe?g|gif|webp|svg)$/i,
            /^\/uploads\//,
            new RegExp(`^${API_PUBLIC_ORIGIN.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}/uploads/`),
          ],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: new RegExp(
                `^${API_PUBLIC_ORIGIN.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}/api/.*$`,
              ),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'api-cache',
                networkTimeoutSeconds: 5,
                expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: new RegExp(
                `^${API_PUBLIC_ORIGIN.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}/uploads/.*$`,
              ),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'uploads',
                expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 14 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ request, url }) =>
                request.destination === 'image' && url.origin === self.location.origin,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'images-local',
                expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 7 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
    ],
  };
});
