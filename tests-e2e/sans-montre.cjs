// Séances passées sans sortie reçue : ALTYO demande si elles ont été faites sans montre ; sinon le plan s'adapte. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/sans-montre.cjs   (SHOT=/tmp/x pour les captures)
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const main = () => p.locator('main').innerText();
  const btn = (name) => p.locator('main').getByRole('button', { name });
  const home = async () => { await p.locator('nav button', { hasText: 'Aujourd' }).click(); await p.waitForTimeout(300); };
  const shot = async (n) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${n}.png` }); };
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  // Change les données gardées sur le téléphone, comme si elles venaient d'avant
  const patch = async (change) => { await p.evaluate(async (a) => {
    const get = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
    const id = JSON.parse(localStorage.getItem('altyo_v4_current_user')).id, db = await get(indexedDB.open('altyo')), w = await get(db.transaction('workspaces').objectStore('workspaces').get(id));
    Object.assign(w, a); await get(db.transaction('workspaces', 'readwrite').objectStore('workspaces').put(w, id)); db.close();
  }, change); await p.reload(); await p.waitForTimeout(1200); };
  const session = (o) => ({ id: crypto.randomUUID(), userId: 'x', sport: 'trail', title: 'Travail en côtes courtes & longues', sessionType: 'Cotes', phase: 'developpement', targetDurationMin: 70, intensityZone: 'Z4', targetLoad: 77, description: '10x1 min30 en côte (8-12%) récupération descente trot.', status: 'planned', ...o });

  await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Camille Test'); await p.locator('input[type=email]').fill('sansmontre@test.local'); await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(500);

  // Lit les données gardées sur le téléphone
  const saved = () => p.evaluate(async () => {
    const get = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
    const id = JSON.parse(localStorage.getItem('altyo_v4_current_user')).id, db = await get(indexedDB.open('altyo')), w = await get(db.transaction('workspaces').objectStore('workspaces').get(id));
    db.close(); return { sessions: w.sessions, activities: w.activities };
  });
  if (process.env.THEME) { await p.evaluate((x) => localStorage.setItem('altyo.theme', x), process.env.THEME); }
  await patch({ activities: [], sessions: [session({ id: 'aaaaaaaa-0000-4000-8000-000000000001', date: day(-4), title: 'Footing facile', targetDurationMin: 45, intensityZone: 'Z2' }), session({ id: 'aaaaaaaa-0000-4000-8000-000000000002', date: day(-1), title: 'Endurance vallonnée' }),
    session({ id: 'aaaaaaaa-0000-4000-8000-000000000003', date: day(2), title: 'Sortie longue', targetDurationMin: 100 })] });

  let t = await main(); await shot('plusieurs');
  report(/2 séances sans sortie reçue : tu les as faites/.test(t) && await wide(), 'plusieurs séances sans sortie reçue : ALTYO demande lesquelles ont été faites');
  await btn('J’ai fait « Endurance vallonnée » sans montre').click(); await p.waitForTimeout(300);
  const box = p.getByRole('dialog', { name: 'Séance faite sans montre' });
  report(await box.locator('input[type=text]').inputValue() === 'Endurance vallonnée' && await box.locator('input[type=date]').inputValue() === day(-1) && await box.getByLabel('Durée (minutes)').inputValue() === '70', 'la saisie est déjà remplie avec la séance prévue');
  await box.getByLabel('Durée (minutes)').fill('60'); await box.getByLabel(/Effort ressenti/).fill('5'); await shot('saisie');
  await box.getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(500);
  let w = await saved(), s = w.sessions.find((x) => x.title === 'Endurance vallonnée');
  report(w.activities.length === 1 && w.activities[0].durationSec === 3600 && w.activities[0].rpe === 5 && s.status === 'completed' && s.completedActivityId === w.activities[0].id, 'faite sans montre : au journal avec sa vraie durée, et la séance du plan est validée');
  report(w.sessions.find((x) => x.title === 'Sortie longue').targetDurationMin === 100, 'le plan continue, inchangé');

  t = await main(); await shot('une');
  report(/« Footing facile » : tu l’as faite/.test(t) && !/Synchronise ta montre/.test(t), 'puis la question porte sur l’autre, sans réclamer la montre');
  await btn(/^Non, la replacer/).click(); await p.waitForTimeout(500);
  w = await saved(); s = w.sessions.find((x) => x.title === 'Footing facile');
  report(s.status === 'planned' && s.date >= day(0) && !/tu l’as faite/.test(await main()), `pas faite : replacée au prochain jour libre (${s.date})`);
  await p.reload(); await p.waitForTimeout(1200);
  report(!/tu l’as faite/.test(await main()), 'après réouverture, la question ne revient pas');

  await patch({ activities: [], sessions: [session({ date: day(-4), title: 'Footing facile' }), session({ date: day(-1), title: 'Endurance vallonnée' }), session({ date: day(2), title: 'Sortie longue', targetDurationMin: 100 })] });
  await btn('Non, alléger ma semaine').click(); await p.waitForTimeout(500); w = await saved();
  report(w.sessions.filter((x) => x.status === 'missed').length === 2 && w.sessions.find((x) => x.title === 'Sortie longue').targetDurationMin === 80, 'aucune faite : rien à rattraper, la semaine qui vient est allégée de 20 %');
  report(errors.length === 0, `aucune erreur JavaScript${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await browser.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
