import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build`        → PWA installable (dist/)
// `npm run build:single` → une seule page HTML autonome pour l'aperçu (dist-single/)
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    // Chemins relatifs : fonctionne à la racine d'un domaine comme dans un sous-dossier GitHub Pages
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      single
        ? viteSingleFile()
        : VitePWA({
            registerType: 'autoUpdate',
            workbox: { globPatterns: ['**/*.{js,css,html,svg,png,json}'] },
            includeAssets: ['icon.svg', 'apple-touch-icon.png'],
            manifestFilename: 'manifest.json',
            manifest: {
              scope: './',
              name: 'PatrimoinePro',
              short_name: 'PatrimoinePro',
              description: 'Suivi patrimonial mobile-first',
              lang: 'fr',
              display: 'standalone',
              orientation: 'portrait',
              start_url: './',
              background_color: '#0b1722',
              theme_color: '#0b1722',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
          }),
    ],
    publicDir: single ? false : 'public',
    build: { outDir: single ? 'dist-single' : 'dist', chunkSizeWarningLimit: 1000 },
  }
})
