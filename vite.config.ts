import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// En développement, les appels /api partent vers la passerelle du backend.
const passerelle = process.env.PASSERELLE_URL ?? 'http://localhost:8080';

// Lecture des CNI : Tesseract.js est téléchargé à la première lecture depuis ce CDN (ou un miroir),
// puis gardé en cache par l'application installée pour lire hors connexion.
const cdnOcr = (process.env.VITE_OCR_CDN || 'https://cdn.jsdelivr.net/npm/').replace(/\/?$/, '/');
const motifCdnOcr = new RegExp('^' + cdnOcr.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '(tesseract\\.js|tesseract\\.js-core|@tesseract\\.js-data)');

// Sur Vercel, /api n'existe pas : sans cette adresse, l'application s'afficherait mais
// aucune connexion ne marcherait. Mieux vaut un déploiement refusé.
if (process.env.VERCEL && !/^https:\/\/[^/]+\/?$/.test(process.env.VITE_API_URL ?? '')) {
  throw new Error('VITE_API_URL est obligatoire sur Vercel : https://domaine-du-backend, sans /api.');
}

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo-csu.png'],
      manifest: {
        name: 'SEN-CSU – Suivi des cartes',
        short_name: 'Cartes CSU',
        description: 'Suivi des cartes, réclamations et enrôlements SEN-CSU',
        lang: 'fr',
        display: 'standalone',
        start_url: '/',
        background_color: '#ffffff',
        theme_color: '#0b4627',
        icons: [
          { src: '/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Les données ne sont jamais mises en cache : seul l'écran l'est. Les enrôlements
      // saisis hors connexion vivent dans IndexedDB (src/lib/horsLigne.ts).
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,png,woff2}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [{
          urlPattern: motifCdnOcr,
          handler: 'CacheFirst',
          options: { cacheName: 'ocr-cni', expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 3600 }, cacheableResponse: { statuses: [0, 200] } },
        }, {
          // modèle OCR-B de la zone codée, servi par l'application (public/ocr/)
          urlPattern: /\/ocr\/[^/]+\.traineddata$/,
          handler: 'CacheFirst',
          options: { cacheName: 'ocr-cni-modeles', expiration: { maxEntries: 5, maxAgeSeconds: 365 * 24 * 3600 }, cacheableResponse: { statuses: [200] } },
        }],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: passerelle,
        changeOrigin: true,
        // Même origine pour le navigateur : sans cet en-tête, le CORS de la passerelle ne s'applique pas.
        configure: (proxy) => proxy.on('proxyReq', (requete) => requete.removeHeader('origin')),
      },
    },
  },
});
