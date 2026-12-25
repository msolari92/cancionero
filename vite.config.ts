import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vite';

// La app se publica en https://USUARIO.github.io/cancionero/
export default defineConfig({
  base: '/cancionero/',
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectRegister: false,
      injectManifest: { globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'] },
      manifest: {
        id: '/cancionero/',
        name: 'Cancionero',
        short_name: 'Cancionero',
        description: 'Mis canciones, listas para tocar',
        lang: 'es-AR',
        start_url: '/cancionero/',
        scope: '/cancionero/',
        display: 'standalone',
        // La pantalla de arranque de Android es una sola para los dos temas: oscura, para no encandilar de noche
        background_color: '#0b1424',
        theme_color: '#0b1424',
        icons: [
          { src: 'pua-roja-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pua-roja-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pua-roja-recortable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        share_target: {
          action: '/cancionero/compartir',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: { title: 'title', text: 'text', url: 'url' },
        },
      },
    }),
  ],
});
