// Défauts bloquants du diagnostic du 25/12/2026 : ne doivent pas revenir. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/bloquants.cjs
const { chromium } = require('playwright');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const LONG = '2026-12-19_reco_col_de_la_coche_par_la_crete_trail_long';
const gpx = (name, day) => `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${name}</name><trkseg>${Array.from({ length: 200 }, (_, i) =>
  `<trkpt lat="${(44.56 + i * 0.0005).toFixed(6)}" lon="6.5"><ele>${1000 + i}</ele>${day ? `<time>${new Date(Date.parse(day) + i * 20000).toISOString()}</time>` : ''}</trkpt>`).join('')}</trkseg></trk></gpx>`;
const file = (n, s) => ({ name: `${n}.gpx`, mimeType: 'application/gpx+xml', buffer: Buffer.from(s) });
const TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  let net = true;
  await ctx.route(/^https:\/\//, (r) => (net && /geopf\.fr\/wmts/.test(r.request().url()) ? r.fulfill({ contentType: 'image/png', body: TILE, headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(500); };
  const moi = async (t) => { await p.locator('header button[aria-label^="Moi"]').click(); await p.locator('main button', { hasText: new RegExp(`^${t}$`) }).first().click(); await p.waitForTimeout(300); };
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth);
  const text = () => p.locator('body').innerText();

  await p.goto(URL_APP); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Bloquants Test'); await p.locator('input[type=email]').fill('bloquants@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);

  // Objectif créé aujourd'hui, puis sorties de 2024
  await moi('Objectifs');
  const form = p.locator('form:has(input[type=date])').first();
  await form.locator('input[type=text]').first().fill(LONG); await form.locator('select').first().selectOption('trail'); await form.locator('input[type=number]').first().fill('20');
  await p.getByRole('button', { name: 'Créer l’objectif' }).click(); await p.waitForTimeout(400);
  report((await wide()) === 360, `nom long, Objectifs : page de ${await wide()} px`);
  await moi('Montres');
  await p.locator('main input[type=file]').last().setInputFiles([file('a', gpx('Vieille sortie', '2024-03-11T08:00:00Z')), file('b', gpx('Autre vieille sortie', '2024-04-11T08:00:00Z')), file('c', gpx('Sans heures', null))]);
  await p.waitForTimeout(2000);
  // le fichier sans heures n'a pas de date : ALTYO la demande, sans rien proposer
  const ask = p.locator('[role=dialog]', { hasText: 'Quel jour as-tu fait cette sortie' });
  report(await ask.count() === 1 && await ask.locator('input[type=date]').inputValue() === '', 'fichier sans date : ALTYO demande le jour');
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await ask.locator('input[type=date]').fill(await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }));
  await ask.getByRole('button', { name: 'Ajouter à mon journal' }).click(); await p.waitForTimeout(500);
  report(await ask.count() === 0 && /« Sans heures » ajoutée au/.test(await text()), 'fichier sans date : ajouté au jour donné');
  await moi('Objectifs');
  // seule la sortie datée d'aujourd'hui compte (11,06 km)
  report(/11,1 \/ 20 km/.test(await text()), 'sorties de 2024 : l’objectif du jour ne bouge pas');

  // Fichier sans heures
  await nav('Journal'); await p.locator('main div[role=button][aria-label]').first().click(); await p.waitForTimeout(500);
  const sheet = await text();
  report(/Durée\s+indisponible/.test(sheet) && !/Allure moyenne|5:30/.test(sheet), 'fichier sans heures : durée indisponible, aucune allure');
  report(/Charge indisponible/.test(sheet), 'fichier sans heures : charge indisponible');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  report(await p.getByLabel('Rechercher une sortie').isVisible(), 'Retour / Échap depuis une fiche : le Journal');

  // Nom long partout, barre du bas accessible
  await nav('Carte'); await p.waitForTimeout(600);
  await p.locator('main input[type=file]').first().setInputFiles(file('p', gpx(LONG, null))); await p.waitForTimeout(700);
  const w = [['Carte', await wide()]];
  await p.getByRole('button', { name: /^Ajouter :/ }).click(); await p.getByRole('button', { name: 'Ajouter une séance manuelle' }).click();
  await p.locator('div.fixed form input[type=text]').fill(LONG); await p.locator('div.fixed form button[type=submit]').click(); await p.waitForTimeout(500);
  for (const t of ['Aujourd’hui', 'Journal']) { await nav(t); w.push([t, await wide()]); }
  await p.locator('main div[role=button][aria-label]').first().click(); await p.waitForTimeout(400); w.push(['Fiche', await wide()]);
  report(w.every(([, x]) => x === 360), `nom long sans espace : ${w.map((x) => x.join(' ')).join(', ')} px`);

  // Carte hors ligne : tuiles des deux côtés du tracé, à chaque zoom
  await nav('Carte'); await p.waitForTimeout(600);
  await p.getByRole('button', { name: /Enregistrer « Plan IGN » pour ce parcours/ }).click();
  await p.getByText(/tuiles enregistrées/).first().waitFor({ timeout: 60000 });
  const missing = await p.evaluate(async () => {
    const id = JSON.parse(localStorage.getItem('altyo.offline.v1'))[0].id;
    const have = new Set((await (await caches.open(`altyo-tiles-${id}`)).keys()).map((r) => { const q = new URL(r.url).searchParams; return `${q.get('TILEMATRIX')}/${q.get('TILECOL')}/${q.get('TILEROW')}`; }));
    const out = [];
    for (let z = 11; z <= 16; z++) for (const lon of [6.4955, 6.5045]) {
      const n = 2 ** z, rad = (44.6 * Math.PI) / 180;
      const k = `${z}/${Math.floor(((lon + 180) / 360) * n)}/${Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n)}`;
      if (!have.has(k)) out.push(k);
    }
    return out;
  });
  report(missing.length === 0, `carte hors ligne : 350 m à l’est et à l’ouest du tracé, zooms 11 à 16${missing.length ? `, manque ${missing.join(' ')}` : ''}`);
  net = false; await nav('Journal'); await nav('Carte'); await p.waitForTimeout(2000);
  report(!/indisponible \(réseau/.test(await text()), 'réseau coupé : pas de message « fond indisponible » sur une carte enregistrée');

  // Fenêtres
  const closes = async (name, open, sel) => { await open(); await p.waitForTimeout(300); const a = await p.locator(sel).count(); await p.keyboard.press('Escape'); await p.waitForTimeout(300); report(a > 0 && (await p.locator(sel).count()) === 0, `Retour / Échap ferme : ${name}`); };
  await closes('Recherche', () => p.locator('header button[aria-label^="Rechercher"]').click(), '[role=dialog][aria-label="Rechercher"]');
  await closes('Couches', () => p.getByRole('button', { name: /^Couches/ }).first().click(), '[role=dialog]');
  await closes('Ajouter', () => p.getByRole('button', { name: /^Ajouter :/ }).click(), '[role=dialog][aria-label="Ajouter"]');
  await closes('Séance manuelle', async () => { await p.getByRole('button', { name: /^Ajouter :/ }).click(); await p.getByRole('button', { name: 'Ajouter une séance manuelle' }).click(); }, 'div.fixed form');
  await moi('Paramètres');
  await closes('Confidentialité', () => p.getByRole('button', { name: 'Politique de confidentialité' }).click(), 'div.fixed.inset-0');
  await closes('Suppression du compte', () => p.getByRole('button', { name: /Supprimer mon compte/ }).click(), '[role=dialog]');
  report(!errors.length, `aucune erreur JS ${errors.join(' | ')}`);
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
