// Inverser un parcours et revenir au départ (depuis le guidage, puis depuis l'enregistrement seul). Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/retour-depart.cjs     ALTYO_CAPTURES=<dossier> enregistre des images.
const { chromium } = require('playwright');
const path = require('path');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
// 3 km plein nord : 200 m de montée, 50 m de descente
const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Montée test</name><trkseg>${Array.from({ length: 136 }, (_, i) => `<trkpt lat="${(45 + i * 0.0002).toFixed(6)}" lon="6.5"><ele>${1000 + (i <= 100 ? i * 2 : 200 - (i - 100) * 50 / 35)}</ele></trkpt>`).join('')}</trkseg></trk></gpx>`;

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const at = { latitude: 45, longitude: 6.5, accuracy: 5 };
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation: at });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const text = () => p.locator('body').innerText();
  const shot = (n) => (process.env.ALTYO_CAPTURES ? p.screenshot({ path: path.join(process.env.ALTYO_CAPTURES, `${n}.png`) }) : null);
  const walk = async (n, d) => { for (let i = 0; i < n; i++) { at.latitude += d; await ctx.setGeolocation(at); await p.waitForTimeout(350); } };
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(500); };
  const progress = async () => Number(await p.locator('[role=progressbar][aria-label="Avancement sur le parcours"]').getAttribute('aria-valuenow'));
  const btn = (name) => p.getByRole('button', { name, exact: true });

  await p.goto(URL_APP); await p.waitForTimeout(800);
  await btn('Créer un compte').click();
  await p.locator('input[type=text]').first().fill('Retour Test'); await p.locator('input[type=email]').fill('retour@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await btn('Accepter et continuer').click(); await p.waitForTimeout(800);
  await btn('Passer').click(); await p.waitForTimeout(400);

  // Inverser
  await nav('Carte'); await p.locator('main input[type=file]').first().setInputFiles({ name: 'm.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) }); await p.waitForTimeout(800);
  const sheet = p.locator('section[aria-label="Fiche du parcours"]');
  const climbs = async () => { const m = (await sheet.innerText()).match(/D\+\s+(\d+) m\s+D−\s+(\d+) m/); return m ? [Number(m[1]), Number(m[2])] : []; };
  const before = await climbs();
  await btn('Inverser le sens du parcours').click(); await p.waitForTimeout(300);
  const after = await climbs();
  report(before[0] > before[1] && after[0] === before[1] && after[1] === before[0], `inverser : D+/D− ${before.join('/')} deviennent ${after.join('/')}`);
  report(/Montée test \(sens inverse\)/.test(await sheet.innerText()), 'inverser : le nom le dit'); await shot('fiche-inversee');
  await btn('Inverser le sens du parcours').click(); await p.waitForTimeout(300);
  report((await climbs()).join() === before.join() && !/sens inverse/.test(await sheet.innerText()), 'inverser une seconde fois : parcours d’origine');

  // Guidage, puis retour par le chemin fait
  await btn('Démarrer la navigation').click(); await p.waitForTimeout(800);
  report(await btn('Revenir au départ').count() === 0, 'au départ : pas de bouton « Revenir au départ »');
  await walk(12, 0.0002);
  const far = await progress(); report(far >= 6 && far <= 11, `guidage : ${far} % du parcours après 270 m`);
  await btn('Revenir au départ').click(); await p.waitForTimeout(600);
  const b0 = await progress(); report(/Retour au départ par le chemin parcouru/.test(await text()) && b0 <= 3, `retour : repart de ${b0} %, sans attendre une nouvelle position`); await shot('retour');
  await walk(6, -0.0002);
  const b1 = await progress(); report(b1 >= 40 && b1 <= 60, `retour : ${b1} % à mi-chemin`);
  report(!/Hors tracé/.test(await text()), 'retour : aucune alerte hors tracé');
  await btn('Reprendre le parcours').click(); await p.waitForTimeout(500);
  const again = await progress(); report(again >= 2 && again <= 6 && !/Retour au départ par/.test(await text()), `reprendre : parcours d’origine, à ${again} %`);
  await btn('Arrêter la navigation').click(); await btn('Terminer et enregistrer la sortie').click(); await p.waitForTimeout(800);
  report((await p.evaluate(() => document.body.innerText)).includes('Sortie enregistrée'), 'la sortie enregistrée pendant le retour est gardée');

  // Enregistrement seul, sans parcours suivi
  at.latitude = 45.05; await ctx.setGeolocation(at);
  await btn('Enregistrer une sortie GPS').first().click(); await p.waitForTimeout(400);
  await btn('Démarrer').click(); await p.waitForTimeout(800);
  report(await btn('Revenir au départ').count() === 0, 'enregistrement qui commence : pas de bouton');
  await walk(8, 0.0002); await shot('enregistrement');
  await btn('Revenir au départ').first().click(); await p.waitForTimeout(1500);
  await walk(3, -0.0002);
  const r1 = await progress(); report(r1 >= 25 && r1 <= 60 && /Enregistrement ·/.test(await text()), `depuis l’enregistrement : guidé (${r1} %), l’enregistrement continue`); await shot('retour-enregistrement');
  report(await btn('Reprendre le parcours').count() === 0, 'sans parcours suivi : pas de « Reprendre le parcours »');
  await btn('Arrêter la navigation').click(); await btn('Garder l’enregistrement').click(); await p.waitForTimeout(500);
  await nav('Plan'); await nav('Carte'); await p.waitForTimeout(600);
  report(!/Retour au départ/.test(await text()) && /Mes parcours \(1\/10\)/.test(await text()), 'le retour ne s’ajoute pas à mes parcours et ne se relance pas tout seul');
  report(!errors.length, `aucune erreur JS ${errors.join(' | ')}`);
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
