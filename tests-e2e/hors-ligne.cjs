// Carte enregistrée, puis réseau coupé : fond et relief relus sur l'appareil dans Guider, Maquette 3D, Replay 3D et Mes traces. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/hors-ligne.cjs
// Faux serveurs : IGN = tuiles roses, relief = pente régulière. ALTYO_CAPTURES=<dossier> enregistre des images.
const { chromium } = require('playwright');
const path = require('path');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
const OUT = process.env.ALTYO_CAPTURES;
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const trk = (name, day) => `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${name}</name><trkseg>${Array.from({ length: 200 }, (_, i) =>
  `<trkpt lat="${(44.56 + i * 0.0002).toFixed(6)}" lon="6.5"><ele>${1000 + i}</ele>${day ? `<time>${new Date(Date.parse(day) + i * 20000).toISOString()}</time>` : ''}</trkpt>`).join('')}</trkseg></trk></gpx>`;
const file = (n, s) => ({ name: `${n}.gpx`, mimeType: 'application/gpx+xml', buffer: Buffer.from(s) });

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 } });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  const paint = (js) => p.evaluate((body) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); new Function('g', body)(g); return c.toDataURL('image/png').split(',')[1]; }, js).then((b) => Buffer.from(b, 'base64'));
  await ctx.route(/^https:\/\//, (r) => r.abort());
  await p.goto(URL_APP);
  const PINK = await paint("g.fillStyle='#ff00aa';g.fillRect(0,0,256,256)");
  // Terrarium : altitude = R*256 + V + B/256 - 32768 ; ici de 1 000 à 1 255 m d'ouest en est
  const DEM = await paint("for(let x=0;x<256;x++){const v=33768+x;g.fillStyle=`rgb(${v>>8},${v&255},0)`;g.fillRect(x,0,1,256)}");
  let net = true, dem = false; const asked = [];
  await ctx.route(/geopf\.fr\/wmts|elevation-tiles-prod/, (r) => {
    const u = r.request().url(), isDem = u.includes('elevation');
    if (!net) asked.push(u);
    return net && (!isDem || dem) ? r.fulfill({ contentType: 'image/png', body: isDem ? DEM : PINK, headers: { 'access-control-allow-origin': '*' } }) : r.abort();
  });
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(500); };
  const text = () => p.locator('body').innerText();
  const tab = async (group, view) => { for (const t of [group, view]) { await p.locator('main').getByRole('tab', { name: t, exact: true }).or(p.locator('main').getByRole('button', { name: t, exact: true })).first().click(); await p.waitForTimeout(300); } await p.waitForTimeout(3500); };
  /** Part de l'image de la carte où le rose de la tuile IGN domine. */
  const pink = async (name) => {
    const shot = await p.locator('.maplibregl-canvas').first().screenshot(OUT ? { path: path.join(OUT, `${name}.png`) } : {});
    return p.evaluate(async (b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode(); const c = document.createElement('canvas'); c.width = 60; c.height = 60; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 60, 60); const d = g.getImageData(0, 0, 60, 60).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > d[k + 1] * 1.6 && d[k + 2] > d[k + 1] * 1.2 && d[k] > 60) n++; return Math.round(n / 36); }, shot.toString('base64'));
  };

  await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Hors Ligne'); await p.locator('input[type=email]').fill('horsligne@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);
  await p.locator('header button[aria-label^="Moi"]').click(); await p.locator('main button', { hasText: /^Montres$/ }).first().click(); await p.waitForTimeout(300);
  await p.locator('main input[type=file]').last().setInputFiles(file('s', trk('Sortie test', '2026-12-20T08:00:00Z'))); await p.waitForTimeout(1500);
  await nav('Carte'); await p.locator('main input[type=file]').first().setInputFiles(file('g', trk('Boucle test'))); await p.waitForTimeout(800);

  // Enregistrée d'abord sans le relief (serveur en panne) : la zone se dit incomplète, puis se complète
  await p.getByRole('button', { name: /Enregistrer « Plan IGN » pour ce parcours/ }).click();
  await p.getByText(/tuiles enregistrées/).first().waitFor({ timeout: 60000 });
  report(/Partielle \d+ %/.test(await text()), 'zone sans relief : dite « Partielle »');
  dem = true; await p.getByRole('button', { name: /^Compléter « Plan IGN »/ }).click();
  await p.getByText(/Vérifiée/).first().waitFor({ timeout: 60000 });
  const saved = await p.evaluate(async () => { const id = JSON.parse(localStorage.getItem('altyo.offline.v1'))[0].id; return (await (await caches.open(`altyo-tiles-${id}`)).keys()).map((r) => r.url); });
  const dems = saved.filter((u) => u.includes('elevation'));
  report(dems.length > 0 && saved.length > dems.length, `zone complétée : ${saved.length - dems.length} tuiles IGN et ${dems.length} de relief`);

  net = false;
  const kept = new Set(saved), again = () => asked.filter((u) => kept.has(u)).length;
  const noAlert = async () => !/indisponible \(réseau|Relief 3D indisponible/.test(await text());
  await nav('Journal'); await nav('Carte'); await tab('Parcours', 'Guider');
  let share = await pink('guider'); report(share > 60 && await noAlert(), `Guider : fond affiché sur ${share} % de la carte`);
  await tab('Parcours', 'Maquette 3D');
  report(await noAlert() && await p.getByRole('button', { name: 'Relief 3D', exact: true }).getAttribute('aria-pressed') === 'true', 'Maquette 3D : relief gardé, sans message'); await pink('maquette');
  await tab('Sortie', 'Replay 3D');
  share = await pink('replay'); report(share > 40 && await noAlert(), `Replay 3D : fond affiché sur ${share} % de la carte, sans message`);
  await tab('Mes traces', 'Chaleur');
  share = await pink('chaleur'); report(share > 60 && await noAlert(), `Mes traces : fond affiché sur ${share} % de la carte, sans message`);
  report(again() === 0, `aucune tuile enregistrée redemandée au réseau (${again()} sur ${asked.length} demandes)`);
  // Zone supprimée : les écrans le disent
  await p.evaluate(async () => { for (const n of await caches.keys()) await caches.delete(n); localStorage.removeItem('altyo.offline.v1'); });
  await tab('Sortie', 'Replay 3D');
  report(!(await noAlert()), 'sans carte enregistrée : le message « indisponible » reste');
  report(!errors.length, `aucune erreur JS ${errors.join(' | ')}`);
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
