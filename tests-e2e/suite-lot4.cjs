// Suite du lot 4 : « Terminer » en deux temps, onglets, fenêtres pour TalkBack, séances types courtes, statistiques en mots, même montée,
// deuxième option à vélo. Données fictives. Après `npm run build` : npx vite preview --port 4180 & puis node tests-e2e/suite-lot4.cjs (SHOT=/tmp/x)
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// 1 km de plat, 2 km à 10 %, 1 km de plat ; `min` : durée de la montée
const outing = (id, date, min, hr, sport = 'trail') => {
  let t = Date.parse(`${date}T08:00:00Z`); const points = [];
  for (let k = 0; k <= 400; k++) { const km = k / 100; t += km > 1 && km <= 3 ? (min * 60000) / 200 : 3600; points.push({ lat: 45 + km / 111.19, lon: 6, ele: 1000 + Math.max(0, Math.min(2, km - 1)) * 100, hr, time: new Date(t).toISOString() }); }
  const durationSec = Math.round((t - Date.parse(`${date}T08:00:00Z`)) / 1000);
  return { id, userId: 'x', title: `Sortie fictive ${date}`, sport, date: `${date}T08:00:00.000Z`, durationSec, distanceKm: 4, elevationGainM: 200, elevationLossM: 0, maxEleM: 1200, minEleM: 1000, avgSpeedKmh: 8, avgHr: hr, trainingLoad: 60, source: 'gpx', hash: id, points, splits: [] };
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', geolocation: { latitude: 45, longitude: 6, accuracy: 5 }, permissions: ['geolocation'] });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const main = () => p.locator('main').innerText();
  const btn = (name) => p.locator('main').getByRole('button', { name });
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).click(); await p.waitForTimeout(300); };
  const sub = async (t) => { await p.locator('main .seg-tab', { hasText: t }).click(); await p.waitForTimeout(400); };
  const shot = async (n, fullPage = false) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${n}.png`, fullPage }); };
  const patch = async (change) => { await p.evaluate(async (a) => {
    const get = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
    const id = JSON.parse(localStorage.getItem('altyo_v4_current_user')).id, db = await get(indexedDB.open('altyo')), w = await get(db.transaction('workspaces').objectStore('workspaces').get(id));
    Object.assign(w, a); await get(db.transaction('workspaces', 'readwrite').objectStore('workspaces').put(w, id)); db.close();
  }, change); await p.reload(); await p.waitForTimeout(1200); };

  await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Camille Test'); await p.locator('input[type=email]').fill('suite@test.local'); await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(500);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(500);

  // Dix jours d'historique : des mots, aucun chiffre
  await patch({ activities: [outing('r1', day(-3), 20, 144), outing('r2', day(-10), 20, 146)], sessions: [{ id: 'aaaaaaaa-0000-4000-8000-000000000001', userId: 'x', date: day(0), sport: 'trail', title: 'Travail en côtes courtes & longues', sessionType: 'Cotes', phase: 'developpement', targetDurationMin: 70, intensityZone: 'Z4', targetLoad: 90, description: 'Fictive', status: 'planned' }] });
  await nav('Journal'); await sub('Statistiques'); let t = await main();
  report(/Trop tôt pour juger/.test(t) && !/CTL|ATL|TSB|ACWR|TRIMP|Fraîcheur/.test(t), 'statistiques, 10 jours d’historique : une phrase, ni sigle ni chiffre de forme'); await shot('stats-court');
  await sub('Progrès'); report(/Refais une montée/.test(await main()), 'progrès : sans montée comparable, on dit comment en avoir une');
  await nav('Aujourd'); report(!await btn(/^Plutôt/).count(), 'pas de vélo proposé à quelqu’un qui n’en fait pas');

  // Semaine trop chargée : l'accueil et les statistiques disent la même chose, et aucune séance intense n'est proposée à vélo
  const past = [outing('d', day(-3), 20, 144), ...[14, 21, 28, 35, 42, 49, 56, 63].map((n) => outing(`m${n}`, day(-n), 21, 147)), outing('o', day(-77), 20, 150)];
  await patch({ activities: [...past, outing('v1', day(-2), 25, 140, 'road_cycling'), outing('v2', day(-1), 25, 140, 'road_cycling')] });
  const home = await main(); await shot('charge'); const bike = await btn(/^Plutôt/).count(); await nav('Journal'); await sub('Statistiques'); t = await main();
  report(/Repos, ou 40 minutes/.test(home) && !bike && !/suivre le plan/.test(t) && /lève un peu le pied|séance facile|deux séances dures/.test(t), 'semaine trop chargée : accueil et statistiques d’accord, pas de séance intense à vélo'); await nav('Aujourd');

  // Trois mois d'historique, avec du vélo
  await patch({ activities: [...past, outing('v', day(-10), 25, 140, 'road_cycling')] });
  await nav('Aujourd'); await btn('Plutôt à vélo').click(); await p.waitForTimeout(400); t = await main();
  report(/Seuil FTP continu/.test(t) && /70 min · Vélo de route · intense/.test(t), 'deuxième option : à vélo, même durée, même intensité'); await shot('velo');
  await btn('Reprendre la séance prévue').click(); await p.waitForTimeout(400); report(/Travail en côtes/.test(await main()) && /Trail/.test(await main()), 'retour à la séance prévue, dans son sport');
  await shot('accueil');
  await btn('Préciser').click(); await p.waitForTimeout(200);
  report(await p.evaluate(() => [...document.querySelectorAll('main fieldset button')].every((b) => b.scrollWidth <= b.clientWidth)), 'ressenti précis : aucun mot ne déborde à 360 px'); await p.locator('main fieldset').first().scrollIntoViewIfNeeded(); await shot('ressenti');

  await nav('Journal'); await sub('Progrès'); t = await main();
  report(/La même montée de 19\d m/.test(t) && /Même allure, 6 battements de moins/.test(t), 'progrès : même montée, 6 battements de moins'); await p.getByRole('region', { name: 'Même montée, avant et maintenant' }).scrollIntoViewIfNeeded(); await shot('montee');
  await sub('Statistiques'); t = await main();
  report(/Forme de fond/.test(t) && !/\b(CTL|ATL|TSB|ACWR)\b/.test(t), 'statistiques, 3 mois : les chiffres reviennent, sans sigle'); await shot('stats');
  const tab = await p.locator('main .seg-tab').first().boundingBox(); report(tab.height >= 44, `onglets : ${Math.round(tab.height)} px de haut`);

  await nav('Plan'); await sub('Séances types'); t = await main();
  const size = await p.evaluate(() => [Math.round(document.querySelector('main').scrollHeight / innerHeight * 10) / 10, document.querySelectorAll('main button').length]);
  report(size[0] < 2 && await p.locator('main select').inputValue() === 'trail', `séances types : ton sport d’abord, ${size[0]} écran, ${t.split(/\s+/).length} mots, ${size[1]} boutons`); await shot('seances');
  await p.locator('main details summary').nth(1).click(); await p.waitForTimeout(300); report(await btn(/Planifier pour demain/).count() === 1, 'le détail s’ouvre au toucher'); await shot('seance-ouverte');

  // Fenêtre : le reste de la page est hors de portée de TalkBack, puis tout revient
  const reach = () => p.evaluate(() => [...document.querySelectorAll('button, a, input, select')].filter((x) => !x.closest('[inert]')).length);
  await nav('Carte'); await p.waitForTimeout(1500); 
  await p.getByRole('button', { name: /^Ajouter/ }).first().click(); await p.waitForTimeout(300);
  const dlg = p.getByRole('dialog', { name: 'Ajouter' }), inside = await dlg.locator('button').count();
  report(await reach() === inside && await p.evaluate(() => document.activeElement.closest('[class*="inset-0"]') !== null), `fenêtre « Ajouter » : ${inside} boutons lisibles, le reste masqué`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); report(await p.evaluate(() => !document.querySelector('[inert]') && document.activeElement.getAttribute('aria-haspopup') === 'dialog'), 'fenêtre fermée : toute la page revient, le curseur est sur le bouton d’origine');

  // « Terminer »
  await p.getByRole('button', { name: 'Enregistrer une sortie GPS', exact: true }).first().click(); await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Démarrer', exact: true }).first().click(); await p.waitForTimeout(1500);
  for (let i = 1; i <= 8; i++) { await ctx.setGeolocation({ latitude: 45 + i * 0.0002, longitude: 6, accuracy: 5 }); await p.waitForTimeout(1100); }
  const hud = p.getByRole('dialog', { name: 'Enregistrement en cours' });
  await hud.getByRole('button', { name: 'Terminer', exact: true }).click(); await p.waitForTimeout(300); await shot('terminer');
  report(await hud.getByText(/Rien n’est arrêté/).isVisible(), '« Terminer » en plein écran : une question, rien n’est arrêté');
  await hud.getByRole('button', { name: 'Continuer la sortie' }).click(); await p.waitForTimeout(300);
  report(await hud.getByRole('button', { name: 'Pause', exact: true }).isVisible(), '« Continuer » : la sortie n’a pas été coupée');
  await hud.getByRole('button', { name: 'Terminer', exact: true }).click(); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  report(await hud.getByRole('button', { name: 'Terminer', exact: true }).isVisible(), 'Retour ferme la question, pas la sortie');
  await hud.getByRole('button', { name: 'Terminer', exact: true }).click(); await hud.getByRole('button', { name: 'Terminer et enregistrer' }).click(); await p.waitForTimeout(1000);
  report(!await hud.count() && /du \d\d\/\d\d\/\d{4}/.test(await p.locator('body').innerText()) && await p.evaluate(() => !document.querySelector('[inert]')), 'deuxième réponse : la sortie est dans le journal, la page est de nouveau utilisable');
  report(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'aucune page plus large que l’écran');
  report(!errors.length, errors.length ? `erreurs JS : ${errors.join(' | ')}` : 'aucune erreur JS');
  await browser.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('❌', e.message.slice(0, 900)); process.exit(1); });
