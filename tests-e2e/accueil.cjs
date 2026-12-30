// Accueil : la séance du jour d'abord, version facile, séance à replacer, ressenti en une touche, compte neuf. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/accueil.cjs   (SHOT=/tmp/x pour les captures)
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
  await p.locator('input[type=text]').first().fill('Camille Test'); await p.locator('input[type=email]').fill('accueil@test.local'); await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(500);

  let t = await main();
  report(/Que prépares-tu \?/.test(t) && !/\b0 (km|m|séance)/.test(t), 'compte neuf : une question, aucun compteur à zéro'); await shot('neuf');
  await btn(/Reprendre en douceur/).click(); await p.waitForTimeout(400);
  report(await p.locator('main form input[type=text]').first().inputValue() === 'Reprise en douceur', 'un choix ouvre le programme déjà réglé');
  await home(); await btn(/Plus tard/).click(); await p.waitForTimeout(300);
  report(/Aucune séance prévue/.test(await main()), '« Plus tard » montre l’accueil normal'); await shot('vide');

  await patch({ sessions: [session({ id: 'aaaaaaaa-0000-4000-8000-000000000001', date: day(0) }), session({ id: 'aaaaaaaa-0000-4000-8000-000000000002', date: day(-2), title: 'Endurance vallonnée' }), session({ id: 'aaaaaaaa-0000-4000-8000-000000000003', date: day(-1), status: 'completed' })] });
  t = await main(); await shot('ecart');
  report(/« Endurance vallonnée » : tu l’as faite \?/.test(t) && !/manquée/.test(t), 'séance sans sortie reçue : ALTYO demande si elle a été faite');
  await btn('Oui, sans montre').click(); await p.waitForTimeout(300); await shot('sans-montre');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await btn(/^Non, la replacer demain/).click(); await p.waitForTimeout(400);
  report(!/tu l’as faite/.test(await main()) && /Séance replacée : demain/.test(await p.locator('body').innerText()), '« Non » la replace au prochain jour libre');
  await p.waitForTimeout(3600); await shot('jour');
  const start = await btn(/^Démarrer/).boundingBox(); const feel = await btn('Fatigué').boundingBox();
  report(start.height >= 56 && start.y + start.height < 690 && feel.y + feel.height < 690, `« Démarrer » et le ressenti tiennent sur le premier écran (${Math.round(feel.y + feel.height)} px)`);
  report(await p.evaluate(() => document.documentElement.scrollHeight / innerHeight) < 1.8, 'accueil de moins de deux écrans');
  await btn('30 min faciles').click(); await p.waitForTimeout(400); t = await main();
  report(/30 minutes faciles/.test(t) && /30 min · Trail · facile/.test(t), 'version facile en une touche'); await shot('facile');
  await btn('Reprendre la séance prévue').click(); await p.waitForTimeout(400);
  report(/70 min · Trail · intense/.test(await main()), 'et retour à la séance prévue');
  await btn('Fatigué').click(); await p.waitForTimeout(400); t = await main();
  report(!/Comment tu te sens/.test(t) && /sans intensité/.test(t) && await btn(/^Démarrer/).count() === 0, 'fatigué : le conseil de prudence passe devant, le bouton ne pousse plus'); await shot('fatigue');
  for (const l of ['Ta semaine', 'Ta forme', 'Conditions du jour', 'Dernière sortie', 'Course et défis']) { await p.locator('main summary', { hasText: l }).click(); await p.waitForTimeout(150); }
  t = await main();
  report(['Depuis lundi', 'État de forme', 'Position inconnue', 'Importer une sortie', 'Aucune course'].every((x) => t.includes(x)) && await wide(), 'les cinq lignes s’ouvrent, rien ne déborde');
  await p.locator('main summary', { hasText: 'Conditions du jour' }).click(); await btn(/bulletin avalanche du jour/).click(); await p.waitForTimeout(300);
  report(await p.locator('#conditions').evaluate((d) => d.open && d.getBoundingClientRect().top < 300), 'la consigne montagne ouvre les conditions'); await shot('ouvert');
  await btn('Voir le détail').click(); await btn(/Valider la séance/).click(); await btn('Valider sans donner d’avis').click(); await p.waitForTimeout(400);
  report(/C’est fait pour aujourd’hui/.test(await main()), 'séance validée depuis le détail');
  report(!errors.length, `aucune erreur JS ${errors.join(' | ')}`);
  await browser.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('❌', e.message.slice(0, 700)); process.exit(1); });
