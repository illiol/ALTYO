// Supprimer une sortie, une séance, un programme, un parcours, une carte hors ligne, un point, une note du coach ; remplacer ou garder un plan. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/suppressions.cjs
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const gpx = (body) => `<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1">${body}</gpx>`;
const file = (n, s) => ({ name: `${n}.gpx`, mimeType: 'application/gpx+xml', buffer: Buffer.from(s) });
const trk = (name, type, day) => `<trk><name>${name}</name>${type ? `<type>${type}</type>` : ''}<trkseg>${Array.from({ length: 120 }, (_, i) => `<trkpt lat="${(44.56 + i * 0.0005).toFixed(6)}" lon="6.5"><ele>${1000 + i}</ele>${day ? `<time>${new Date(Date.parse(day) + i * 20000).toISOString()}</time>` : ''}</trkpt>`).join('')}</trkseg></trk>`;
const RUN = file('course', gpx(trk('Course test', 'running', '2026-12-20T08:00:00Z')));

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  let answer = true, asked = [];
  p.on('dialog', (d) => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(500); };
  const text = () => p.locator('main').innerText();
  const tab = async (t) => { await p.getByRole('button', { name: t, exact: true }).or(p.getByRole('tab', { name: t, exact: true })).first().click(); await p.waitForTimeout(400); };
  /** Refuse d'abord (rien ne doit bouger), puis accepte. */
  const remove = async (name, button, there, words) => {
    asked = []; answer = false; await button().click(); await p.waitForTimeout(300);
    const kept = await there(), asks = asked.length === 1 && words.test(asked[0]);
    answer = true; if (kept) { await button().click(); await p.waitForTimeout(500); }
    report(asks && kept && !(await there()), `${name} : demande, « Annuler » garde, « OK » supprime (${asked[0]})`);
  };

  await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Suppression Test'); await p.locator('input[type=email]').fill('suppr@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);

  // Sortie
  const upload = async () => { await p.locator('header input[type=file]').first().setInputFiles(RUN); await p.waitForTimeout(900); };
  await upload(); await nav('Journal');
  const row = () => p.locator('main div[role=button][aria-label]').first();
  await row().click(); await p.waitForTimeout(400);
  report(/Course à pied/.test(await text()), 'sport du fichier : course à pied, alors que le sport principal est un autre');
  if (process.env.SHOT) await p.locator('main').getByRole('button', { name: 'Supprimer cette sortie' }).scrollIntoViewIfNeeded();
  await remove('sortie', () => p.getByRole('button', { name: 'Supprimer cette sortie' }), async () => /Course test/.test(await text()), /Supprimer « Course test » du 20 déc/);
  await p.reload(); await p.waitForTimeout(1200); await nav('Journal');
  report(!/Course test/.test(await text()), 'sortie supprimée : toujours absente après redémarrage');
  await upload(); await p.waitForTimeout(300); await nav('Journal');
  report(/Course test/.test(await text()), 'sortie supprimée : revient si on réimporte son fichier');

  // Programmes
  const planned = async () => Number(/Séances planifiées \((\d+)\)/.exec(await text())?.[1] ?? 0);
  const create = async (choice) => {
    await nav('Plan'); await tab('Programme'); await p.locator('form button[type=submit]').first().click(); await p.waitForTimeout(600);
    const go = p.getByRole('button', { name: 'Valider le plan' });
    if (choice) {
      report(await go.isDisabled(), `nouveau programme : ALTYO demande quoi faire de l’ancien avant de valider`);
      await p.getByRole('button', { name: choice, exact: true }).click();
      if (process.env.SHOT && choice === 'Le remplacer') { await go.scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.SHOT }); }
    }
    await go.click(); await p.waitForTimeout(500); await tab('Agenda');
    return planned();
  };
  const one = await create();
  const two = await create('Le remplacer');
  report(one > 5 && two === one, `remplacer : ${one} séances, puis ${two}`);
  const both = await create('Garder les deux');
  report(both === 2 * one, `garder les deux : ${both} séances`);
  const first = p.locator('section[aria-label="À venir"] li button').first(); await first.click(); await p.waitForTimeout(400);
  const n = await planned();
  await remove('séance prévue', () => p.getByRole('button', { name: 'Supprimer cette séance' }).first(), async () => (await planned()) === n, /Supprimer la séance/);
  await tab('Programme');
  const list = p.locator('section[aria-label="Mes programmes"] li');
  report(await list.count() === 2, `liste des programmes : ${await list.count()}`);
  if (process.env.SHOT) { await list.first().scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.SHOT.replace('.png', '2.png') }); }
  await remove('programme', () => list.first().getByRole('button'), async () => (await list.count()) === 2, /Supprimer le programme .* séances à venir/);
  await remove('dernier programme', () => list.first().getByRole('button'), async () => (await list.count()) === 1, /Supprimer le programme/);
  await tab('Agenda');
  report((await planned()) === 0, 'programmes supprimés : l’agenda est vide');
  await p.reload(); await p.waitForTimeout(1200); await nav('Plan');
  report((await planned()) === 0, 'agenda toujours vide après redémarrage');

  // Parcours, point
  await nav('Carte'); await tab('Parcours'); await p.waitForTimeout(900);
  await p.locator('main input[type=file]').first().setInputFiles(file('tour', gpx('<wpt lat="44.58" lon="6.5"><name>Ravito test</name></wpt>' + trk('Tour test', '')))); await p.waitForTimeout(900);
  // Cartes hors ligne : deux zones enregistrées à la main, aucune tuile n'est téléchargée.
  const route = () => p.getByRole('button', { name: 'Supprimer le parcours Tour test' });
  const seed = async () => {
    await p.evaluate(async () => {
      const u = JSON.parse(localStorage.getItem('altyo_v4_current_user')).id;
      const get = (t, r) => { t.onsuccess = () => r(t.result); };
      const db = await new Promise((r) => get(indexedDB.open('altyo'), r));
      const raw = await new Promise((r) => get(db.transaction('workspaces').objectStore('workspaces').get(u), r)); db.close();
      const id = (typeof raw === 'string' ? JSON.parse(raw) : raw).guides.find((g) => g.name === 'Tour test').id;
      localStorage.setItem('altyo.offline.v1', JSON.stringify(['Plan test', 'Satellite test'].map((layer) => ({ id: layer, guideId: id, guideName: 'Tour test', layer, tiles: 1, bytes: 1e6, zmax: 14, date: '2026-12-20' }))));
    });
    await p.reload(); await p.waitForTimeout(1200); await nav('Carte'); await tab('Parcours'); await p.waitForTimeout(700);
  };
  await seed(); await p.locator('summary', { hasText: 'Cartes hors ligne' }).click();
  const inList = () => p.getByRole('button', { name: 'Supprimer la carte Plan test de Tour test' });
  await remove('carte hors ligne (liste)', inList, async () => (await inList().count()) > 0, /Supprimer la carte hors ligne « Plan test » de « Tour test »/);
  const inRoute = () => p.getByRole('button', { name: 'Supprimer la zone Satellite test' });
  if (!await inRoute().count()) { await p.locator('main').getByText('Tour test').first().click(); await p.waitForTimeout(500); }
  await remove('carte hors ligne (parcours)', inRoute, async () => (await inRoute().count()) > 0, /Supprimer la carte hors ligne « Satellite test » de ce parcours/);
  await remove('parcours', route, async () => (await route().count()) > 0, /Supprimer le parcours « Tour test »/);
  await tab('Maquette 3D'); await p.waitForTimeout(1000);
  const poi = p.locator('li', { hasText: 'Ravito test' });
  await remove('point', () => poi.getByRole('button', { name: 'Supprimer' }), async () => (await poi.count()) > 0, /Supprimer le point « Ravito test »/);
  await nav('Aujourd'); await p.getByRole('button', { name: /coach/i }).first().click(); await p.waitForTimeout(500);
  await p.locator('details', { has: p.getByLabel('Nouvel élément', { exact: true }) }).locator('summary').first().click();
  await p.getByLabel('Nouvel élément', { exact: true }).fill('Pas de séance le jeudi'); await p.getByRole('button', { name: 'Ajouter', exact: true }).click(); await p.waitForTimeout(400);
  const note = p.locator('li').filter({ has: p.getByLabel('Texte de l’élément') });
  await remove('note du coach', () => note.first().getByRole('button').last(), async () => (await note.count()) > 0, /Supprimer « Pas de séance le jeudi » de la mémoire du coach/);
  report(!errors.length, `aucune erreur JS ${errors.join(' | ')}`);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('❌', e.message.slice(0, 900)); process.exit(1); });
