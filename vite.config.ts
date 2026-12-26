import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { version } from './package.json';

// Seuls les scripts livrés avec l'appli s'exécutent : ni script dans la page, ni script venu d'ailleurs. Ajouté à la compilation seulement,
// le serveur de développement a besoin des siens. `style-src` : MapLibre et les thèmes posent des styles dans la page.
// shortcut: `connect-src` et `img-src` acceptent tout site en https (fonds de carte, Supabase, météo) ; à lister un par un si l'appli est ouverte au public.
const CSP = "default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; " +
  "connect-src 'self' data: blob: https: wss:; font-src 'self' data:; media-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

export default defineConfig({
  plugins: [react(), { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] }],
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
