import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { version } from './package.json';

export default defineConfig({
  plugins: [react()],
  base: './',
  // Affichée dans Paramètres ; hors de GitHub, pas de numéro de compilation
  define: { __VERSION__: JSON.stringify([version, process.env.GITHUB_RUN_NUMBER && `compilation ${process.env.GITHUB_RUN_NUMBER}`, process.env.GITHUB_REF_NAME].filter(Boolean).join(' · ')) },
  build: {
    outDir: 'dist',
    sourcemap: false
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts']
  }
});
