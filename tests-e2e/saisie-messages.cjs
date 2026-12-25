// Séance saisie à la main, trace sans altitude, messages d'erreur en français. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/saisie-messages.cjs
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Sans altitude</name><trkseg>${Array.from({ length: 400 }, (_, i) => `<trkpt lat="${(44.56 + i * 0.0001).toFixed(6)}" lon="6.5"><time>${new Date(Date.parse('2026-12-20T08:00:00Z') + i * 5000).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
const shot = async (p, n) => { if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', `${n}.png`) }); };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', acceptDownloads: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(500); };
  const text = () => p.locator('main').innerText();
  const noZero = (t) => !/[+−-]0 m\b/.test(t);

  await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Saisie Test'); await p.locator('input[type=email]').fill('saisie@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);

  // Séance saisie à la main
  await nav('Carte'); await p.locator('main').getByRole('button', { name: /ajouter/i }).first().click(); await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Ajouter une séance manuelle' }).first().click();
  await p.getByPlaceholder('Ex: Footing endurance ou Renforcement').fill('Gainage test');
  await p.locator('form button[type=submit]', { hasText: 'Enregistrer' }).click(); await p.waitForTimeout(500);
  const all = await p.locator('body').innerText();
  report(/Séance ajoutée au journal/.test(all) && !/analysée par le coach/.test(all), 'saisie : « Séance ajoutée au journal », sans annoncer une analyse');
  const openRow = async (name) => { await nav('Journal'); const back = p.getByRole('button', { name: 'Historique', exact: true }); if (await back.count()) await back.first().click(); await p.waitForTimeout(300); await p.locator('main div[role=button][aria-label]', { hasText: name }).first().click(); await p.waitForTimeout(500); };
  await openRow('Gainage test');
  let t = await text();
  report(/Dénivelé positif\s+indisponible/i.test(t) && noZero(t), 'saisie sans dénivelé : « indisponible », pas « +0 m »'); await shot(p, 1);

  // Trace sans altitude
  await p.locator('header input[type=file]').first().setInputFiles({ name: 'plat.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) }); await p.waitForTimeout(900);
  await nav('Aujourd'); t = await text(); report(noZero(t), 'accueil : pas de « +0 m »');
  await openRow('Sans altitude'); await p.locator('summary', { hasText: 'Temps de passage' }).click(); await p.waitForTimeout(200);
  t = await text(); report(/Dénivelé positif\s+indisponible/i.test(t) && noZero(t) && !/\b0 m\b/.test(t), 'trace sans altitude : fiche « indisponible », tableau par km sans « 0 m »'); await shot(p, 2);
  await nav('Aujourd'); await nav('Journal'); await p.getByRole('button', { name: 'Historique', exact: true }).first().click(); await p.waitForTimeout(400);
  t = await text(); report(/2 sorties/.test(t) && noZero(t), 'liste du Journal : pas de « +0 m » dans le total du mois');
  await nav('Carte');
  const tab = async (n) => { await p.getByRole('button', { name: n, exact: true }).or(p.getByRole('tab', { name: n, exact: true })).first().click(); await p.waitForTimeout(700); };
  for (const [g, v] of [['Parcours', 'Maquette 3D'], ['Sortie', 'Bilan'], ['Sortie', 'Replay 3D']]) {
    await tab(g); await tab(v); t = await text();
    report(noZero(t) && !/\bde 0 à 0 m\b/.test(t) && /dénivelé indisponible|pas d’altitude/i.test(t), `Carte › ${v} : « indisponible », ni dénivelé ni altitude à 0`); await shot(p, v.slice(0, 5));
  }
  report(!errors.length, `aucune erreur JS ${errors.join(' | ')}`);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('❌', e.message.slice(0, 900)); process.exit(1); });
