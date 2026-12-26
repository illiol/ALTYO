// Une course se prépare à un seul endroit (Plan › Programme), un défi se cumule (Moi › Défis). Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/courses-defis.cjs
const { chromium } = require('playwright');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
// tracé inventé : 11 km, 600 m de montée puis descente
const GPX = `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Trail test</name><trkseg>${Array.from({ length: 200 }, (_, i) =>
  `<trkpt lat="${(44.56 + i * 0.0005).toFixed(6)}" lon="6.5"><ele>${1000 + Math.min(i, 100) * 6 - Math.max(0, i - 100) * 6}</ele></trkpt>`).join('')}</trkseg></trk></gpx>`;
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(400); };
  const sub = async (t) => { await p.locator('main button', { hasText: new RegExp(`^${t}$`) }).first().click(); await p.waitForTimeout(300); };
  const moi = async (t) => { await p.locator('header button[aria-label^="Moi"]').click(); await sub(t); };
  const races = p.locator('section[aria-label="Mes courses"]');
  const shot = async (n) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${n}.png`, fullPage: true }); };

  await p.goto(URL_APP); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Courses Test'); await p.locator('input[type=email]').fill('courses@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);

  // Le GPX n'est donné qu'une fois
  await nav('Plan'); await sub('Programme');
  report(await races.count() === 0, 'sans course : pas de liste vide');
  await p.locator('main form input[type=file]').setInputFiles({ name: 'course.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(GPX) }); await p.waitForTimeout(400);
  const form = p.locator('main form').first();
  report(await form.locator('input[type=text]').first().inputValue() === 'Préparation : Trail test' && await form.locator('input[placeholder=Facultatif]').first().inputValue() === '11', 'GPX : nom et distance remplis');
  await form.locator('input[type=date]').fill(inDays(70));
  await shot('formulaire');
  report(await races.count() === 0, 'rien n’est enregistré avant validation');
  await form.locator('button[type=submit]').click(); await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Valider le plan' }).click(); await p.waitForTimeout(600);
  await sub('Programme');
  report(await races.getByText('Trail test').count() > 0 && await races.locator('input[type=date]').first().inputValue() === inDays(70), 'D+ de 594 m accepté, programme validé : la course est dans « Mes courses », à la date choisie');

  // Entraînement conseillé : la séance arrive dans l'agenda
  await races.locator('summary').first().click();
  const need = races.locator('li', { hasText: 'Pourquoi' }).filter({ has: p.getByRole('button', { name: 'Accepter' }) }).last();
  await need.locator('input[type=date]').fill(inDays(3)); await need.getByRole('button', { name: 'Accepter' }).click(); await p.waitForTimeout(300);
  report(await races.getByText('Séance ajoutée au plan.').count() === 1, 'séance conseillée acceptée');
  await shot('programme');

  // Reprendre une course ne la crée pas deux fois
  await races.getByRole('button', { name: 'Préparer cette course' }).click(); await p.waitForTimeout(300);
  report(await form.locator('input[type=date]').inputValue() === inDays(70) && /Elle est dans « Mes courses »/.test(await form.innerText()), '« Préparer cette course » remplit le formulaire');
  await races.locator('input[type=date]').first().fill(inDays(40)); await p.waitForTimeout(300);
  report(/vise encore le/.test(await races.innerText()), 'date changée : ALTYO prévient que le programme vise l’ancienne');
  await shot('decalage');

  // Aujourd'hui et Défis
  await nav('Aujourd'); await p.locator('main summary', { hasText: 'Course et défis' }).click(); await p.waitForTimeout(200);
  report(/Trail test[\s\S]*J-40/.test(await p.locator('main').innerText()), 'Aujourd’hui : compte à rebours de la course');
  await shot('accueil');
  await moi('Défis');
  report(!/Trail test/.test(await p.locator('main').innerText()) && /1 course enregistrée/.test(await p.locator('main').innerText()), 'Défis : pas de course, un lien vers Programme');
  const defi = p.locator('main form').first();
  await defi.locator('input[type=text]').fill('100 km en janvier'); await defi.locator('input[type=number]').fill('100');
  await p.getByRole('button', { name: 'Créer le défi' }).click(); await p.waitForTimeout(300);
  await shot('defis');
  report(await p.evaluate(() => document.documentElement.scrollWidth) === 360, 'écran de 360 px : rien ne dépasse');

  // Refaire le programme à la nouvelle date fait disparaître l'avertissement
  await nav('Plan'); await sub('Programme');
  await races.getByRole('button', { name: 'Refaire le programme' }).click(); await p.waitForTimeout(300);
  report(await form.locator('input[type=date]').inputValue() === inDays(40), '« Refaire le programme » reprend la nouvelle date');
  await form.locator('button[type=submit]').click(); await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Le remplacer' }).click(); await p.getByRole('button', { name: 'Valider le plan' }).click(); await p.waitForTimeout(600);
  await sub('Programme');
  report(!/vise encore le/.test(await races.innerText()) && await p.getByRole('button', { name: /Supprimer le programme/ }).count() === 1, 'programme remplacé : plus d’avertissement');

  // Tout est gardé après fermeture ; suppression d'une course seule
  await p.waitForTimeout(1500); await p.reload(); await p.waitForTimeout(1200);
  await p.getByRole('button', { name: /C’est dans Plan › Programme/ }).click({ timeout: 1500 }).catch(async () => { await nav('Plan'); await sub('Programme'); });
  report(await races.locator('input[type=date]').first().inputValue() === inDays(40), 'après réouverture : course et date gardées');
  await races.getByRole('button', { name: 'Supprimer la course Trail test' }).click(); await p.waitForTimeout(400);
  report(await races.count() === 0 && await p.getByRole('button', { name: /Supprimer le programme/ }).count() === 1, 'course supprimée, programme gardé');
  await moi('Défis');
  report(/100 km en janvier/.test(await p.locator('main').innerText()), 'le défi reste');
  report(errors.length === 0, `aucune erreur JavaScript${errors.length ? ' : ' + errors.join(' | ') : ''}`);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('❌', e.message); process.exit(1); });
