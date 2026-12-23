/// <reference lib="webworker" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages: https://<user>.github.io/lotto-gak/
export default defineConfig({
  base: '/lotto-gak/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'icon-192.png',
        'icon-512.png',
        'assets/logo-dark.svg',
        'assets/logo-light.svg',
        'assets/hero-bg-dark.svg',
        'assets/hero-bg-light.svg',
      ],
      manifest: {
        name: '당첨각',
        short_name: '당첨각',
        description: '로또 6/45 번호 생성기 — 오프라인에서도 동작합니다',
        lang: 'ko',
        theme_color: '#101318',
        background_color: '#101318',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/lotto-gak/',
        scope: '/lotto-gak/',
        icons: [
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,ico,woff2,json}'],
        // 화면(HTML)은 저장본보다 서버의 것을 먼저 쓴다. 저장본을 먼저 주면 업데이트한 뒤
        // 첫 방문마다 예전 화면이 뜬다. 연결이 없거나 3초 안에 답이 없으면 저장본을 쓴다.
        directoryIndex: null,
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ request, sameOrigin }) => sameOrigin && request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'page',
              networkTimeoutSeconds: 3,
              plugins: [
                {
                  // GitHub Pages는 HTML도 10분 동안 브라우저에 남긴다. 바뀌었는지 늘 물어본다.
                  requestWillFetch: async ({ request }) => new Request(request, { cache: 'no-cache' }),
                  // 따로 저장하지 않는다. 코드와 짝이 맞는 것은 함께 받아 둔 index.html뿐이다.
                  cacheWillUpdate: async () => null,
                  cachedResponseWillBeUsed: async () =>
                    caches.match(new URL('index.html', location.href).href, { ignoreSearch: true }),
                },
              ],
            },
          },
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/gh\/orioncactus\/pretendard/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'pretendard-fonts',
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
