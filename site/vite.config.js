import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));

// O ferreiro do site é o MESMO do app: importa a lógica pura de client/src (pixel-smith.js, smith.js...) por @forge,
// sem copiar. Por isso o servidor de dev lê client/src, e SÓ ele fora de site/: o repositório tem dados reais do
// usuário (data/db.json) que nunca podem ser servidos, nem em desenvolvimento.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@forge': resolve(here, '../client/src') } },
  server: {
    host: '127.0.0.1',
    port: 5180,
    fs: {
      strict: true,
      allow: [here, resolve(here, '../client/src')],
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/db.json'],
    },
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        main: resolve(here, 'index.html'),
        termos: resolve(here, 'termos.html'),
        privacidade: resolve(here, 'privacidade.html'),
        reembolso: resolve(here, 'reembolso.html'),
      },
      // React e motion mudam pouco: em arquivos próprios, ficam em cache entre versões do site.
      output: {
        manualChunks(id) {
          if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
          if (/node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'motion';
          return undefined;
        },
      },
    },
  },
});
