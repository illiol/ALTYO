// Retours du 25/12/2026 sur le téléphone : replay fluide, plan qui suit les sorties, réglages retrouvés, statistiques de la sortie, flèche sous la carte.
// Après `npm run build` : npx vite preview --port 4180 &   puis   node tests-e2e/retours-telephone.cjs
const { chromium } = require('playwright');
const zlib = require('zlib');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };

// tuile de relief inventée (terrarium) : une bosse de 300 m
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(crc(b), 4 + b.length); return o; };
const raw = Buffer.concat(Array.from({ length: 256 }, (_, y) => Buffer.from([0, ...Array.from({ length: 256 }, (_, x) => { const h = Math.round(1200 + 300 * Math.sin(x / 40.7) * Math.cos(y / 40.7)) + 32768; return [h >> 8, h & 255, 0]; }).flat()])));
const head = Buffer.alloc(13); head.writeUInt32BE(256, 0); head.writeUInt32BE(256, 4); head[8] = 8; head[9] = 2;
const TILE = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);

const day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// sortie inventée d'hier : 50 min, FC, la moitié à plat
const GPX = `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Sortie de la montre</name><trkseg>${Array.from({ length: 3000 }, (_, i) => { const a = (i / 3000) * 2 * Math.PI;
  return `<trkpt lat="${(44.5 + 0.009 * Math.sin(a)).toFixed(6)}" lon="${(6.45 + 0.0135 * Math.cos(a)).toFixed(6)}"><ele>${(1200 + Math.max(0, i - 1500) * 0.2).toFixed(1)}</ele><time>${new Date(Date.parse(`${day(-1)}T09:00:00Z`) + i * 1000).toISOString()}</time><extensions><hr>${130 + (i % 40)}</hr></extensions></trkpt>`; }).join('')}</trkseg></trk></gpx>`;

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  const open = async (name) => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
    await ctx.route(/^https:\/\//, (r) => (/elevation-tiles|wmts/.test(r.request().url()) ? r.fulfill({ contentType: 'image/png', body: TILE, headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
    await p.goto(URL_APP); await p.waitForTimeout(800);
    await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
    await p.locator('input[type=text]').first().fill(name); await p.locator('input[type=email]').fill(`${name}@test.local`);
    await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
    await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
    return p;
  };
  const p = await open('Retours');
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(400); };
  const sub = async (t) => { await p.locator('main button', { hasText: new RegExp(`^${t}$`) }).first().click(); await p.waitForTimeout(300); };
  const moi = async (t) => { await p.locator('header button[aria-label^="Moi"]').click(); await sub(t); };
  const main = () => p.locator('main').innerText();
  const shot = async (n) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${n}.png` }); };

  await p.locator('input[inputmode=numeric]').fill('1985'); await p.getByRole('button', { name: 'Enregistrer', exact: true }).click(); await p.waitForTimeout(500);
  await moi('Paramètres');
  await p.locator('summary', { hasText: 'Diagnostic' }).click();
  report(!/Serveur en ligne/.test(await main()) && /Compte/.test(await main()), 'Diagnostic : plus de ligne « Serveur en ligne »');

  // Une séance prévue hier, faite d'après la montre
  await p.waitForTimeout(500);
  await p.evaluate(async (date) => {
    const id = JSON.parse(localStorage.getItem('altyo_v4_current_user')).id, g = (t) => new Promise((r, j) => { t.onsuccess = () => r(t.result); t.onerror = () => j(t.error); });
    const db = await g(indexedDB.open('altyo')), w = await g(db.transaction('workspaces').objectStore('workspaces').get(id));
    w.sessions = [{ id: 'aaaaaaaa-0000-4000-8000-000000000001', userId: id, date, sport: 'running', title: 'Footing prévu', sessionType: 'EF', phase: 'developpement', targetDurationMin: 45, intensityZone: 'Z2', targetLoad: 40, description: 'Facile', status: 'planned' }];
    await g(db.transaction('workspaces', 'readwrite').objectStore('workspaces').put(w, id)); db.close();
  }, day(-1));
  await p.reload(); await p.waitForTimeout(1200);
  await nav('Plan');
  report(/est sans sortie reçue/.test(await main()), 'avant l’import : la séance d’hier est sans sortie reçue');
  await moi('Montres');
  await p.locator('main input[type=file]').last().setInputFiles({ name: 'montre.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(GPX) }); await p.waitForTimeout(1500);
  report(/Séance du plan validée : «.Footing prévu.»/.test(await p.locator('body').innerText()), 'sortie importée : la séance du plan est validée toute seule');
  await nav('Plan');
  report(!/sans sortie reçue/.test(await main()), 'le plan ne la compte plus comme manquée');

  // Fiche de la sortie
  await nav('Journal'); await p.locator('main div[role=button][aria-label]').first().click(); await p.waitForTimeout(500);
  const sheet = await main();
  report(/Vitesse moyenne\s+[\d,]+ km\/h/.test(sheet) && /Vitesse à plat\s+[\d,]+ km\/h/.test(sheet) && /FC moyenne\s+1\d\d bpm/.test(sheet), 'fiche : vitesse moyenne, vitesse à plat, FC moyenne');
  const stats = p.locator('details', { hasText: 'Statistiques de la montre' });
  report(!(await stats.evaluate((d) => d.open)), 'statistiques de la montre : repliées');
  await stats.locator('summary').click();
  report(/FC maximale/.test(await stats.innerText()) && /Temps en mouvement/.test(await stats.innerText()), 'dépliées : le détail est là');
  if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-fiche.png`, fullPage: true });

  // Replay ×200 : cet ordinateur dessine sans carte graphique, donc lentement ; le relief doit tenir quand même
  await nav('Carte'); await sub('Sortie'); await sub('Replay 3D'); await p.waitForTimeout(3500);
  const cue = p.getByRole('button', { name: 'Voir la suite, sous la carte' });
  report(await cue.isVisible(), 'flèche visible : il y a une suite sous la carte');
  await shot('carte');
  const pick = await p.getByLabel('Choisir une sortie').boundingBox(), mode = await p.getByRole('group', { name: 'Mode d’affichage de la carte' }).boundingBox();
  report(pick.x + pick.width <= mode.x, 'choix de la sortie : ne passe plus sous 2D / 3D');
  await cue.click(); await p.waitForTimeout(900);
  report((await p.evaluate(() => scrollY)) > 200 && await cue.count() === 0, 'toucher la flèche descend la page ; elle disparaît');
  await p.getByRole('button', { name: '×200', exact: true }).click(); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Lancer le replay' }).click(); await p.waitForTimeout(9000);
  report(!/trop lente/.test(await main()) && await p.getByRole('button', { name: 'Relief 3D' }).getAttribute('aria-pressed') === 'true', 'replay ×200 : relief 3D gardé, aucun message');
  await shot('replay');
  await p.waitForTimeout(9000);
  await p.getByRole('button', { name: 'Lancer le replay' }).waitFor({ timeout: 8000 });
  report(/50:00|49:59/.test(await main()), 'replay : va jusqu’à la fin de la sortie');

  // Sortie supprimée : la séance redevient prévue
  await moi('Paramètres');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Export/i }).first().click()]);
  const backup = await dl.path();
  await nav('Journal'); // la fiche est restée ouverte
  await p.getByRole('button', { name: 'Supprimer cette sortie' }).click(); await p.waitForTimeout(400); await nav('Plan');
  report(/est sans sortie reçue/.test(await main()), 'sortie supprimée : la séance redevient à faire');

  // Appli réinstallée : la sauvegarde rend aussi les réglages
  const q = await open('Nouveau');
  await q.locator('input[type=file]').first().setInputFiles(backup); await q.waitForTimeout(1000);
  await q.locator('header button[aria-label^="Moi"]').click(); await q.locator('main button', { hasText: /^Profil$/ }).first().click(); await q.waitForTimeout(300);
  report((await q.locator('main').innerHTML()).includes('1985') || (await q.locator('main input').evaluateAll((l) => l.some((x) => x.value === '1985'))), 'réinstallation avec une sauvegarde : année de naissance retrouvée, question non reposée');
  report(errors.length === 0, `aucune erreur JavaScript${errors.length ? ' : ' + errors.join(' | ') : ''}`);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('❌', e.message); process.exit(1); });
