// Le coach apprend : repères tirés des sorties, temps de course, priorité, bilan, renforcement qui progresse. Traces inventées.
// Après `npm run build` : npx vite preview --port 4180 & puis node tests-e2e/coach-apprend.cjs (SHOT=/tmp/x pour les captures, THEME=calcaire)
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** legs : [km, pente %, km/h, FC] ; un point toutes les 10 s. */
const gpx = (name, date, legs) => {
  let lat = 44.5, ele = 1000, t = Date.parse(`${date}T08:00:00Z`), out = '';
  for (const [km, slope, kmh, hr] of legs) for (let d = 0, step = kmh / 360; d < km; d += step) {
    out += `<trkpt lat="${lat.toFixed(6)}" lon="6.5"><ele>${ele.toFixed(1)}</ele>${hr ? `<time>${new Date(t).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>` : ''}</trkpt>`;
    lat += step / 111.195; ele += step * slope * 10; t += 10000;
  }
  return { name: `${name}.gpx`, mimeType: 'application/gpx+xml', buffer: Buffer.from(`<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>${name}</name><type>trail</type><trkseg>${out}</trkseg></trk></gpx>`) };
};
const outing = (n, kmh, climb) => gpx(`Sortie ${n}`, day(-n), [[2, 0, kmh, 125], [4, 0, kmh, 141], [1.5, 12, climb, 155], [1.5, -12, 11, 140]]);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(400); };
  const sub = async (t) => { await p.locator('main button', { hasText: new RegExp(`^${t}$`) }).first().click(); await p.waitForTimeout(300); };
  const shot = async (n, el) => { if (!process.env.SHOT) return; if (el) await el.evaluate((e) => { e.scrollIntoView(); scrollBy(0, -80); }); await p.screenshot({ path: `${process.env.SHOT}-${n}.png` }); };
  const fits = async (m) => report(await p.evaluate(() => document.documentElement.scrollWidth) <= 360, `${m} : rien ne dépasse à 360 px`);
  const toCoach = async () => { await nav('Aujourd'); await p.getByRole('button', { name: /Ton point d’étape/ }).click(); await p.waitForTimeout(400); };

  await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(800);
  if (process.env.THEME) { await p.evaluate((t) => localStorage.setItem('altyo.theme', t), process.env.THEME); await p.reload(); await p.waitForTimeout(800); }
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Coach Test'); await p.locator('input[type=email]').fill('coach@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);
  await p.locator('header button[aria-label^="Moi"]').click(); await p.waitForTimeout(400);
  await p.getByLabel('FC max (bpm)').fill('190'); await p.getByLabel('FC de repos (bpm)').fill('50'); await p.getByLabel('VMA (km/h)').fill('16'); await p.waitForTimeout(300);

  // Deux sorties : pas assez pour conclure
  const files = p.locator('header input[type=file]'), main = p.locator('main');
  await files.setInputFiles([outing(3, 10, 5), outing(8, 10.2, 5.1)]); await p.waitForTimeout(1200);
  await toCoach();
  const point = p.getByRole('region', { name: 'Ton point d’étape' }), refs = point.getByRole('region', { name: 'Tes repères' });
  report(/2 sur 3 en 4 semaines/.test(await refs.innerText()) && await refs.getByRole('button', { name: 'Mettre à jour mes repères' }).count() === 0, 'deux sorties : ce qui manque est dit, aucune valeur proposée');

  // Course et programme, puis 8 semaines de sorties
  await nav('Plan'); await sub('Programme');
  await p.locator('main form input[type=file]').setInputFiles(gpx('Trail des Crêtes', day(0), [[4, 0, 10], [8, 12, 5], [8, -12, 10], [4, 0, 10]])); await p.waitForTimeout(500);
  const form = p.locator('main form').first(); await form.locator('input[type=date]').fill(day(70));
  await form.locator('button[type=submit]').click(); await p.waitForTimeout(600); await p.getByRole('button', { name: 'Valider le plan' }).click(); await p.waitForTimeout(600);
  await files.setInputFiles([outing(13, 9.8, 4.9), outing(18, 10, 5), outing(24, 10, 5), outing(33, 9.5, 4.5), outing(40, 9.4, 4.4), outing(50, 9.4, 4.4), ...[60, 66, 72, 80].map((n) => outing(n, 9.2, 4.2))]); await p.waitForTimeout(1500);
  await nav('Aujourd');
  report(/Ton point d’étape\s*\d repères à valider/.test(await main.innerText()), `accueil : une ligne avec ce qu’il y a à valider`); await shot('accueil', p.getByRole('button', { name: /Ton point d’étape/ }));
  await toCoach(); await shot('course');
  report(/\d\sh(\s\d+)? à \d\sh/.test(await point.getByRole('region', { name: 'Temps de course estimé' }).innerText()), `temps de course en fourchette : ${(await point.getByRole('region', { name: 'Temps de course estimé' }).innerText()).split('\n').find((l) => / à /.test(l))}`);
  const txt = await refs.innerText();
  report(/6:0\d \/km/.test(txt) && /(59|60|61)0 m\/h/.test(txt), 'allure facile et vitesse de montée mesurées'); await shot('reperes', refs);
  await refs.locator('summary').first().click(); report(await refs.locator('details[open] button').count() >= 3, 'les sorties qui expliquent la valeur sont ouvrables');
  const weak = point.getByRole('region', { name: 'Ta priorité' });
  report(/960\sm d’un seul tenant/.test(await weak.innerText()), 'priorité : la montée que demande la course'); await shot('priorite', weak);
  await fits('point d’étape');

  // Mettre à jour, puis retrouver les nouvelles allures dans une séance
  await refs.getByRole('button', { name: 'Mettre à jour mes repères' }).click(); await p.waitForTimeout(400);
  report(/Prochain point le/.test(await refs.innerText()) && /confirmée/.test(await refs.innerText()), 'repères à jour, prochain point dans 4 semaines');
  const swap = weak.getByRole('button', { name: 'Mettre cette séance à la place' });
  if (await swap.count()) { await swap.click(); await p.waitForTimeout(400); report(await swap.count() === 0, 'séance remplacée, une seule par semaine'); }
  else report(/prudence|Une montée longue par semaine/.test(await weak.innerText()), 'pas de séance facile à remplacer : conseil seul');
  await nav('Plan'); await sub('Séances types'); await p.locator('main select').first().selectOption('trail'); await p.locator('main summary', { hasText: 'Sortie longue en sentier' }).first().click(); await p.waitForTimeout(300);
  report(/en montée, environ (59|60|61)0 m\/h · FC 134 à 148/.test(await main.innerText()), 'séance : allure, montée et FC viennent de tes repères'); await shot('seance', p.locator('main summary', { hasText: 'Sortie longue en sentier' }).first());
  await sub('Programme'); report(/Temps estimé : \d\sh/.test(await main.innerText()), 'Mes courses : le temps estimé'); await shot('courses');

  // Renforcement : noter, puis retrouver l'objectif suivant
  await sub('Séances types'); await p.locator('main select').first().selectOption('ppg'); await p.waitForTimeout(200);
  await p.locator('main summary', { hasText: 'Gainage profond' }).first().click(); await p.waitForTimeout(200);
  report(await p.getByLabel('Charge en kg').count() === 0, 'séance type : rien à noter');
  await p.getByRole('button', { name: 'Planifier pour demain' }).first().click(); await p.waitForTimeout(500);
  await main.getByText('Gainage profond').first().click(); await p.waitForTimeout(400); const row = main.locator('details', { has: p.locator('summary', { hasText: 'Planche frontale' }) }).last(); await row.locator('summary').first().click(); await p.waitForTimeout(200);
  await row.getByLabel('Secondes par série').fill('45'); await row.getByRole('button', { name: 'Noter ce que j’ai fait' }).click(); await p.waitForTimeout(300);
  report(await row.getByRole('button', { name: 'C’est noté' }).count() === 1, 'exercice noté'); await shot('exercice', row.getByLabel('Secondes par série')); await fits('exercice');
  await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(1200); await toCoach();
  report(/confirmée/.test(await refs.innerText()), 'repères gardés après redémarrage');
  report(!errors.length, errors.join(' | ') || 'aucune erreur JS');
  await browser.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('❌', e.message.slice(0, 700)); process.exit(1); });
