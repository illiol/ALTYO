// Import GPX : points (wpt), itinéraire (rte) et trace (trk), à chaque endroit où l'on choisit un fichier. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/waypoints.cjs
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const gpx = (body) => `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1">${body}</gpx>`;
const file = (n, s) => ({ name: `${n}.gpx`, mimeType: 'application/gpx+xml', buffer: Buffer.from(s) });
const wpt = (lat, lon, inner) => `<wpt lat="${lat}" lon="${lon}">${inner}</wpt>`;
const pts = (tag, lat, day) => Array.from({ length: 120 }, (_, i) => `<${tag} lat="${(lat + i * 0.0005).toFixed(6)}" lon="6.5"><ele>${1000 + i}</ele>${day ? `<time>${new Date(Date.parse(day) + i * 20000).toISOString()}</time>` : ''}</${tag}>`).join('');
const TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const PINS = gpx(wpt(44.6, 6.5, '<name>Refuge test</name><sym>Lodging</sym>') + wpt(44.61, 6.51, '<ele>1500</ele><name>001</name><sym>Flag, Blue</sym>') + wpt(44.62, 6.52, ''));

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await ctx.route(/^https:\/\//, (r) => (/geopf\.fr\/wmts/.test(r.request().url()) ? r.fulfill({ contentType: 'image/png', body: TILE, headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(500); };
  const text = () => p.locator('body').innerText();
  const pins = () => p.locator('.maplibregl-marker[title]').evaluateAll((l) => l.map((m) => m.title).sort());

  await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Points Test'); await p.locator('input[type=email]').fill('points@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);

  // Carte › Parcours
  await nav('Carte'); await p.getByRole('button', { name: 'Parcours', exact: true }).or(p.getByRole('tab', { name: 'Parcours', exact: true })).first().click(); await p.waitForTimeout(1200);
  const route = p.locator('main input[type=file]').first();
  await route.setInputFiles(file('points', PINS)); await p.waitForTimeout(900);
  report(/3 points ajoutés à la carte/.test(await text()), 'Parcours : fichier de points seuls accepté');
  report((await pins()).join() === '001,Point 3,Refuge test', `Parcours : les 3 points sont sur la carte (${await pins()})`);
  await p.locator('.maplibregl-marker[title="Refuge test"]').click(); await p.waitForTimeout(300);
  report(/Refuge test/.test(await p.locator('.maplibregl-popup').innerText()), 'toucher un point affiche son nom');
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await route.setInputFiles(file('complet', gpx(wpt(44.58, 6.5, '<name>Ravito 1</name>') + `<trk><name>Tour test</name><trkseg>${pts('trkpt', 44.56)}</trkseg></trk>`))); await p.waitForTimeout(900);
  report(/« Tour test » ajouté/.test(await text()) && /1 point ajouté à la carte/.test(await text()), 'Parcours : tracé et points gardés ensemble');
  report((await pins()).includes('Ravito 1'), 'Parcours : le ravitaillement du fichier est sur la carte');
  await route.setInputFiles(file('points', PINS)); await p.waitForTimeout(700);
  report(/3 déjà présents/.test(await text()), 'Réimport : pas de doublon');

  // « + » et Journal : le même champ de fichier, en tête d'écran
  const outing = p.locator('header input[type=file]').first();
  await outing.setInputFiles(file('route', gpx(`<rte><name>Itinéraire test</name>${pts('rtept', 44.7)}</rte>`))); await p.waitForTimeout(700);
  report(/« Itinéraire test » ajouté aux parcours à suivre/.test(await text()) && !/illisible/.test(await text()), 'Ajouter : un itinéraire (rte) devient un parcours');
  await outing.setInputFiles(file('sortie', gpx(wpt(44.81, 6.5, '<name>Source test</name>') + `<trk><name>Sortie test</name><trkseg>${pts('trkpt', 44.8, '2026-12-20T08:00:00Z')}</trkseg></trk>`))); await p.waitForTimeout(900);
  report(/1 activité importée/.test(await text()) && /1 point ajouté/.test(await text()), 'Ajouter : sortie et points du même fichier');
  await outing.setInputFiles(file('vide', gpx(''))); await p.waitForTimeout(700);
  report(/illisible/.test(await text()), 'Ajouter : un fichier vide reste refusé');

  // Moi › Montres
  await p.locator('header button[aria-label^="Moi"]').click(); await p.locator('main button', { hasText: /^Montres/ }).first().click(); await p.waitForTimeout(400);
  await p.locator('main input[type=file]').first().setInputFiles(file('montre', gpx(wpt(44.9, 6.5, '<name>Col test</name>')))); await p.waitForTimeout(700);
  report(/1 point ajouté à la carte/.test(await p.locator('main').innerText()), 'Montres : fichier de points accepté');

  // Tout est encore là après redémarrage
  await p.reload(); await p.waitForTimeout(1200); await nav('Carte'); await p.getByRole('button', { name: 'Parcours', exact: true }).or(p.getByRole('tab', { name: 'Parcours', exact: true })).first().click(); await p.waitForTimeout(1200);
  const kept = await pins();
  report(['001', 'Col test', 'Point 3', 'Ravito 1', 'Refuge test', 'Source test'].every((n) => kept.includes(n)), `après redémarrage : ${kept.length} points`);
  report(!errors.length, `aucune erreur JS ${errors.join(' | ')}`);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('❌', e.message); process.exit(1); });
