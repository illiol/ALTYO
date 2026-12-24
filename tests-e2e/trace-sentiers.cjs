// Tracé qui suit les sentiers et fond « Plan IGN HD », avec un faux serveur IGN (aucune requête réelle). Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/trace-sentiers.cjs
// ALTYO_CAPTURES=<dossier> enregistre des images.
const { chromium } = require('playwright');
const path = require('path');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
const OUT = process.env.ALTYO_CAPTURES;
const results = [];
const assert = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const jsErrors = []; p.on('pageerror', (e) => jsErrors.push(e.message));
  const asked = []; let mode = 'chemin', styles = 0;
  await ctx.route(/^https:\/\//, (r) => r.abort());
  await ctx.route('**/PLAN.IGN/standard.json', (r) => { styles++; return r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'fond', type: 'background', paint: { 'background-color': '#eef0dc' } }] } }); });
  await ctx.route('https://data.geopf.fr/navigation/itineraire*', async (r) => {
    const q = new URL(r.request().url()).searchParams; asked.push(q);
    await new Promise((ok) => setTimeout(ok, 250));
    if (mode === 'aucun') return r.fulfill({ status: 404, json: { error: { message: ' No path found ' } } });
    if (mode === 'panne') return r.fulfill({ status: 503, body: '' });
    // faux sentier en lacets entre les deux points, posé à une dizaine de mètres d'eux
    const [a, b] = [q.get('start'), q.get('end')].map((s) => s.split(',').map(Number));
    const n = 12, dx = b[0] - a[0], dy = b[1] - a[1];
    const coordinates = Array.from({ length: n + 1 }, (_, i) => { const w = i === 0 || i === n ? 0 : (i % 2 ? 0.18 : -0.18); return [a[0] + (dx * i) / n - dy * w + 0.0001, a[1] + (dy * i) / n + dx * w]; });
    return r.fulfill({ json: { geometry: { type: 'LineString', coordinates } } });
  });
  const check = async (name, fn) => { try { await fn(); results.push([name, '✅']); } catch (e) { results.push([name, '❌ ' + String(e.message || e).split('\n')[0].slice(0, 200)]); } };
  const text = () => p.locator('body').innerText();
  const panel = p.getByLabel('Planificateur de parcours');
  const shot = async (n) => { if (OUT) await p.screenshot({ path: path.join(OUT, `${n}.png`) }); };
  const box = () => p.locator('.maplibregl-canvas').first().boundingBox();
  const tap = async (fx, fy) => { await p.locator('.maplibregl-canvas').first().scrollIntoViewIfNeeded(); const b = await box(); await p.mouse.click(b.x + b.width * fx, b.y + b.height * fy); };
  const km = async () => Number((await panel.innerText()).match(/([\d,]+) km/)[1].replace(',', '.'));
  const settled = () => p.waitForFunction(() => !document.body.innerText.includes('Recherche du chemin…'));

  await p.goto(URL_APP); await p.waitForTimeout(800);
  await p.getByText(/Explorer le Mode Démo/).click(); await p.waitForTimeout(600);
  await p.locator('nav button', { hasText: 'Carte' }).first().click(); await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'Parcours', exact: true }).first().click().catch(() => {});
  await p.waitForTimeout(800);

  await check('Fond « Plan IGN HD » : style vectoriel demandé, source citée', async () => {
    await p.getByRole('button', { name: /[Cc]ouches/ }).first().click();
    await p.getByRole('button', { name: 'Plan IGN HD', exact: true }).click(); await p.waitForTimeout(1200);
    assert(styles > 0, 'style IGN non demandé');
    assert((await p.locator('.maplibregl-ctrl-attrib').first().textContent()).includes('© IGN'), 'source IGN absente');
    assert(!(await text()).includes('indisponible (réseau'), 'fond annoncé indisponible');
    await shot('1-couches');
    await p.getByRole('button', { name: 'Fermer le panneau des couches' }).click();
  });
  await check('Deux points : le tracé suit le chemin rendu, pas la ligne droite', async () => {
    await p.getByRole('button', { name: 'Planifier', exact: true }).click();
    await tap(0.3, 0.7); assert(asked.length === 0, 'requête dès le premier point');
    await tap(0.6, 0.4); await p.getByText('Recherche du chemin…').first().waitFor(); await settled();
    assert(asked.length === 1, `${asked.length} requête(s)`);
    assert(asked[0].get('profile') === 'pedestrian' && asked[0].get('optimization') === 'shortest', 'mauvais paramètres');
    const [a, b] = [asked[0].get('start'), asked[0].get('end')].map((s) => s.split(',').map(Number));
    const straight = Math.hypot((b[0] - a[0]) * 111.195 * Math.cos((a[1] * Math.PI) / 180), (b[1] - a[1]) * 111.195);
    assert((await km()) > straight * 1.5, `${await km()} km pour ${straight.toFixed(2)} km en ligne droite`);
    assert((await panel.innerText()).includes('BD TOPO'), 'source des chemins absente');
  });
  await check('Deux points posés vite : demandés l’un après l’autre, départ du point déjà posé sur le chemin', async () => {
    await tap(0.75, 0.55); await tap(0.55, 0.7); await p.waitForTimeout(100); await settled();
    assert(asked.length === 3, `${asked.length} requête(s)`);
    const [x, y] = asked[1].get('end').split(',').map(Number), [x2, y2] = asked[2].get('start').split(',').map(Number);
    assert(Math.abs(x2 - x - 0.0001) < 2e-6 && Math.abs(y2 - y) < 2e-6, 'le tronçon suivant ne part pas du chemin');
    await p.locator('.maplibregl-canvas').first().scrollIntoViewIfNeeded(); await shot('2-trace');
    await panel.scrollIntoViewIfNeeded(); await shot('3-panneau');
  });
  await check('Aucun chemin, puis panne : ligne droite annoncée', async () => {
    const before = await km();
    mode = 'aucun'; await tap(0.35, 0.8); await p.waitForTimeout(100); await settled();
    assert((await panel.innerText()).includes('Aucun chemin connu de l’IGN'), 'absence de chemin non dite');
    assert((await text()).includes('Ligne droite : pas de chemin trouvé'), 'rien n’est dit sur la carte');
    assert((await panel.innerText()).includes('1 étape rejointe en ligne droite'), 'ligne droite non dite');
    assert((await km()) > before, 'étape non ajoutée');
    await panel.scrollIntoViewIfNeeded(); await shot('4-ligne-droite');
    await panel.getByRole('button', { name: /Annuler le dernier/ }).click();
    mode = 'panne'; await tap(0.35, 0.8); await p.waitForTimeout(100); await settled();
    assert((await panel.innerText()).includes('n’a pas répondu'), 'panne non dite');
    await panel.getByRole('button', { name: /Annuler le dernier/ }).click(); mode = 'chemin';
    assert(Math.abs((await km()) - before) < 0.01, 'annuler ne rend pas la distance précédente');
  });
  await check('Case décochée : aucune requête à l’IGN', async () => {
    const n = asked.length;
    await panel.getByLabel('Suivre les sentiers et les routes').uncheck();
    await tap(0.4, 0.75); await p.waitForTimeout(400);
    assert(asked.length === n, 'requête envoyée malgré la case décochée');
    await panel.getByRole('button', { name: /Annuler le dernier/ }).click();
    await panel.getByLabel('Suivre les sentiers et les routes').check();
  });
  await check('Enregistré pour le guidage avec la même distance', async () => {
    const d = await km();
    await panel.getByLabel('Nom du parcours').fill('Boucle test sentiers');
    await panel.getByRole('button', { name: /Enregistrer pour me guider/ }).click(); await p.waitForTimeout(600);
    const g = p.getByRole('button', { name: /Boucle test sentiers/ }).first();
    const got = Number((await g.innerText()).match(/([\d,]+) km/)[1].replace(',', '.'));
    assert(Math.abs(got - d) < 0.06, `${got} km enregistrés pour ${d} km tracés`);
  });
  await check('Replay 3D : le même fond, avec le relief et le tracé', async () => {
    await p.getByRole('button', { name: 'Sortie', exact: true }).first().click(); await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Replay 3D', exact: true }).first().click(); await p.waitForTimeout(2500);
    assert((await p.locator('.maplibregl-ctrl-attrib').first().textContent()).includes('© IGN'), 'source IGN absente');
    assert(!(await text()).includes('« Plan IGN HD » indisponible'), 'fond annoncé indisponible');
    await shot('5-replay');
  });
  await check('Aucune erreur JS', async () => assert(!jsErrors.length, jsErrors.join(' | ')));
  await browser.close();
  for (const r of results) console.log(r.join(' : '));
  const ko = results.filter((r) => !r[1].startsWith('✅')).length;
  console.log(`${results.length - ko}/${results.length} réussis`);
  process.exit(ko ? 1 : 0);
})();
