import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// Polices embarquées (licence OFL) : pas d'appel à Google Fonts, fonctionne hors-ligne
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-ext-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-ext-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-ext-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-ext-700.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/eb-garamond/latin-600-italic.css';
import '@fontsource/space-grotesk/latin-ext-500.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/space-grotesk/latin-ext-700.css';
// Titres des templates
import '@fontsource/hanken-grotesk/latin-700.css';
import '@fontsource/onest/latin-700.css';
import '@fontsource/bricolage-grotesque/latin-700.css';
import '@fontsource/instrument-sans/latin-700.css';
import '@fontsource/archivo/latin-700.css';
import './index.css';
import { requestPersistentStorage } from './data/storage';
import { initTheme } from './lib/theme';

initTheme();
requestPersistentStorage();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
