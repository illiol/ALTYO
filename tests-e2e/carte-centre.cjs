// La carte au centre : parcours du jour sur l'accueil et départ guidé, sortie lue sur la carte, montées refaites, eau et refuges. Traces inventées,
// faux serveurs IGN et OpenStreetMap. Après `npm run build` : npx vite preview --port 4180 & puis node tests-e2e/carte-centre.cjs (SHOT=/tmp/x, THEME=calcaire)
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Boucle de 8,3 km : plat, montée de 1,5 km à 12 %, descente, plat. `climb` : vitesse en montée. */
const RAD = Math.PI / 180, R = 8.3 / (2 * Math.PI);
const at = (km) => { const a = (km / 8.3) * 2 * Math.PI, r = R * (1 + 0.18 * Math.sin(3 * a)); return [44.56 + (r * Math.sin(a)) / 111.195, 6.5 + (r * (1 - Math.cos(a))) / (111.195 * Math.cos(44.56 * RAD))]; };
const gpx = (n, climb, name = 'Tour du Mont-Guillaume') => {
  let ele = 1000, t = n ? Date.parse(`${day(-n)}T08:00:00Z`) : Date.now() - 70 * 6e4, km = 0, out = '';
  for (const [len, slope, kmh, hr] of [[2.6, 0, 10, 138], [1.5, 12, climb, 158], [1.5, -12, 11, 142], [2.7, 0, 10, 146]]) for (let d = 0, step = kmh / 360; d < len; d += step) {
    const [lat, lon] = at(km); out += `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${ele.toFixed(1)}</ele><time>${new Date(t).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr + Math.round(3 * Math.sin(km * 9))}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`;
    km += step; ele += step * slope * 10; t += 10000;
  }
  return { name: `${name}${n}.gpx`, mimeType: 'application/gpx+xml', buffer: Buffer.from(`<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>${name}</name><type>trail</type><trkseg>${out}</trkseg></trk></gpx>`) };
};
const node = (id, km, tags) => { const [lat, lon] = at(km); return { type: 'node', id, lat, lon, timestamp: '2025-04-12T10:00:00Z', tags }; };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const [glat, glon] = at(0);
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', geolocation: { latitude: glat, longitude: glon, accuracy: 8 }, permissions: ['geolocation'] });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  await ctx.route(/^https:\/\//, (r) => r.abort());
  await p.goto(process.env.ALTYO_URL || 'http://localhost:4180');
  // Fausse tuile IGN : fond clair et courbes de niveau
  const TILE = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#EDE8D6'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#C9B995'; for (let k = 0; k < 9; k++) { g.beginPath(); for (let x = 0; x <= 256; x += 4) g.lineTo(x, k * 32 + 10 * Math.sin((x / 256) * 2 * Math.PI)); g.stroke(); } return c.toDataURL('image/png').split(',')[1]; });
  await ctx.route(/geopf\.fr\/wmts/, (r) => r.fulfill({ contentType: 'image/png', body: Buffer.from(TILE, 'base64'), headers: { 'access-control-allow-origin': '*' } }));
  let sent = '', osm = 0;
  await ctx.route(/overpass-api\.de/, (r) => { osm++; sent = decodeURIComponent(r.request().postData() || ''); return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ elements: [node(1, 1.2, { amenity: 'drinking_water' }), node(2, 4.1, { tourism: 'wilderness_hut', name: 'Cabane du Pré' }), node(3, 5.2, { natural: 'spring' })] }) }); });
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(500); };
  const sub = async (t) => { await p.locator('main').getByRole('button', { name: t, exact: true }).or(p.locator('main').getByRole('tab', { name: t, exact: true })).first().click(); await p.waitForTimeout(400); };
  const shot = async (n, el) => { if (!process.env.SHOT) return; if (el) await el.evaluate((e) => { e.scrollIntoView(); scrollBy(0, -80); }); await p.waitForTimeout(1200); await p.screenshot({ path: `${process.env.SHOT}-${n}.png` }); };
  const fits = async (m) => report(await p.evaluate(() => document.documentElement.scrollWidth) <= 360, `${m} : rien ne dépasse à 360 px`);
  const main = p.locator('main');

  await p.waitForTimeout(600);
  if (process.env.THEME) { await p.evaluate((t) => localStorage.setItem('altyo.theme', t), process.env.THEME); await p.reload(); await p.waitForTimeout(800); }
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Carte Test'); await p.locator('input[type=email]').fill('carte@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);
  await p.locator('header button[aria-label^="Moi"]').click(); await p.waitForTimeout(400);
  await p.getByLabel('FC max (bpm)').fill('190'); await p.getByLabel('FC de repos (bpm)').fill('50'); await p.getByLabel('VMA (km/h)').fill('15'); await p.waitForTimeout(300);

  // Une séance de trail aujourd'hui : une séance type, planifiée puis avancée d'un jour
  await nav('Plan'); await sub('Séances types'); await main.locator('select').first().selectOption('trail');
  await main.locator('summary', { hasText: 'Endurance vallonnée' }).first().click(); await p.waitForTimeout(200);
  await p.clock.setFixedTime(new Date(Date.now() - 864e5)); await main.getByRole('button', { name: 'Planifier pour demain' }).first().click(); await p.waitForTimeout(400); await p.clock.setFixedTime(new Date());
  const files = p.locator('header input[type=file]');
  await nav('Aujourd'); report(await p.getByRole('region', { name: 'Parcours proposé' }).count() === 0, 'sans sortie : aucun parcours inventé');
  await p.getByRole('button', { name: 'Voir le détail' }).click(); report(/Aucun de tes parcours proches ne colle/.test(await main.innerText()), 'le détail dit pourquoi, et où en ajouter un'); await p.getByRole('button', { name: 'Masquer le détail' }).click();
  await files.setInputFiles(Array.from({ length: 11 }, (_, i) => gpx(3 + i * 4, 5.4 - i * 0.05))); await p.waitForTimeout(1500);

  await nav('Carte'); await nav('Aujourd'); await p.waitForTimeout(1500);
  const today = p.getByRole('region', { name: 'Parcours proposé' }), t = await today.innerText();
  report(/Tour du Mont-Guillaume/.test(t) && /18\d\s?m de D\+/.test(t) && /déjà fait 11 fois/.test(t), 'accueil : le tour connu, sa distance, son D+, une seule fois');
  report(await today.locator('canvas').count() === 1, 'accueil : vraie carte'); report(/IGN/.test(await today.locator('.maplibregl-ctrl-attrib').innerText()), 'la source de la carte est citée'); await shot('accueil', today); await fits('accueil');

  // Fiche de la sortie : la carte suit le doigt
  await today.getByRole('button', { name: 'Voir la sortie' }).click(); await p.waitForTimeout(1500);
  const read = p.locator('main p[aria-live="polite"]').first(), before = await read.innerText();
  await p.getByRole('button', { name: 'Pente', exact: true }).click(); await p.getByRole('button', { name: 'Cœur', exact: true }).click();
  const curves = main.locator('.cursor-crosshair'), b = await (async () => { await curves.scrollIntoViewIfNeeded(); return curves.boundingBox(); })();
  await p.mouse.click(b.x + b.width * 0.4, b.y + 20); await p.waitForTimeout(300);
  const after = await read.innerText(); report(before !== after && /km 3,[67]/.test(after) && /bpm/.test(after), `toucher la courbe montre l’endroit : ${after}`);
  await shot('sortie', main.locator('[aria-label="Tracé de la sortie"]').first()); await shot('courbes', p.getByRole('group', { name: 'Couleur de la trace' })); await fits('sortie');

  // Montées refaites
  await nav('Carte'); await sub('Mes traces'); await sub('Montées'); await p.waitForTimeout(1500);
  const hill = p.getByRole('region', { name: 'Montée choisie' }), h = await hill.innerText();
  report(/1[78]\d\s?m à 8\s?%/.test(h) && /11 passages/.test(h) && /\+ 0:\d\d/.test(h), `montée refaite : ${h.split('\n').slice(0, 2).join(', ')}`); await shot('montees'); await shot('passages', hill); await fits('montées');
  await hill.locator('li button').first().click(); await p.waitForTimeout(600); report(await p.getByRole('button', { name: 'Historique' }).count() > 0, 'un passage ouvre sa sortie');

  // Départ guidé depuis l'accueil
  await nav('Aujourd'); await p.waitForTimeout(500); await today.getByRole('button', { name: 'Démarrer avec le guidage' }).click(); await p.waitForTimeout(3000);
  const guiding = await p.locator('body').innerText(); report(/Arrêter la navigation/.test(guiding) && /Enregistrement ·|Enregistrement en/.test(guiding), 'un geste : guidage et enregistrement partent ensemble'); await shot('guidage');
  await p.getByRole('button', { name: 'Arrêter la navigation' }).click(); await p.getByRole('button', { name: 'Garder l’enregistrement' }).click(); await p.waitForTimeout(500);
  report(/Aucun parcours/.test(await main.innerText()), 'la sortie suivie n’est pas ajoutée à la liste des parcours');

  // Eau, refuges et abris
  await main.locator('select').filter({ hasText: 'Choisir…' }).selectOption({ index: 1 }); await p.waitForTimeout(500);
  const useful = p.getByRole('region', { name: 'Eau, refuges et abris' });
  report(osm === 0 && /ALTYO envoie ce tracé simplifié/.test(await useful.innerText()), 'rien n’est envoyé avant l’appui, et l’envoi est annoncé');
  await useful.getByRole('button', { name: 'Chercher sur ce parcours' }).click(); await p.waitForTimeout(800);
  const u = await useful.innerText(); report(/Eau potable\s*km 1,3/.test(u) && /Cabane du Pré, non gardée/.test(u) && /Source, eau non contrôlée/.test(u) && /12 avr. 2025/.test(u), 'points le long du tracé, avec le kilomètre et la date de la fiche');
  report(!/Carte Test|carte@test/.test(sent) && /around:300/.test(sent), 'seul le tracé part au serveur'); await shot('eau', useful); await fits('eau et refuges');
  report(await p.locator('.maplibregl-marker[title="Eau potable"]').count() === 1, 'les points sont sur la carte');
  await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(1500); await nav('Carte'); await p.waitForTimeout(800); report(osm === 1 && /Cabane du Pré/.test(await useful.innerText()), 'gardés après redémarrage, sans nouvel envoi');
  await useful.getByRole('button', { name: 'Retirer de la carte' }).click(); await p.waitForTimeout(400); report(await p.locator('.maplibregl-marker[title="Eau potable"]').count() === 0, 'retirés en un geste');

  // La sortie du jour valide la séance : la cible apparaît sur les courbes
  await files.setInputFiles([gpx(0, 5.4, 'Sortie du jour')]); await p.waitForTimeout(1500); await nav('Journal'); await main.getByText('Sortie du jour').first().click(); await p.waitForTimeout(1500);
  report(/Bande de fond : la cible de « Endurance vallonnée »\. Cette allure ou plus doucement sur/.test(await main.innerText()), 'séance prévue : la cible en vert et les kilomètres dedans'); await shot('cible', p.getByRole('group', { name: 'Couleur de la trace' }));
  report(!errors.length, errors.join(' | ') || 'aucune erreur JS');
  await browser.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('❌', e.message.slice(0, 900)); process.exit(1); });
