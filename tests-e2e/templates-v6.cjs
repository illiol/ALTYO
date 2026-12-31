// Templates v6 : chaque écran dans chacun des 10 templates (sans erreur, sans débordement, fonctions clés présentes), puis le sélecteur
// (aperçu, annuler, appliquer, persistance, personnalisation). Données fictives. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/templates-v6.cjs   (THEMES=obsidienne,neve SCREENS=accueil,stats SHOT=/tmp/x FULL=1 W=360)
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const V6 = ['topographie', 'releve', 'carbone', 'fibre', 'glacierbleu', 'serac', 'obsidienne', 'calcaire', 'filon', 'neve'];
const THEMES = (process.env.THEMES || V6.join(',')).split(','), W = Number(process.env.W || 390);
// Boucle en montagne : la fréquence cardiaque suit la pente
const outing = (i, n, km, gain, sport = 'trail') => {
  const N = Math.round(km * 25), pace = 330 + (gain / km) * 2.2 - Math.max(0, 400 - n) * 0.02, date = day(-n); let t = Date.parse(`${date}T08:00:00Z`); const points = [];
  for (let k = 0; k <= N; k++) {
    const a = (k / N) * 2 * Math.PI, r = 0.0058 * km * (1 + 0.22 * Math.sin(3 * a + i) + 0.09 * Math.sin(7 * a)), up = Math.sin(a / 2) ** 2;
    points.push({ lat: +(44.56 + r * Math.sin(a) * 0.72 / 2).toFixed(6), lon: +(6.5 + r * (1 - Math.cos(a)) / 2).toFixed(6), ele: Math.round(1100 + gain * up + 14 * Math.sin(k / 6)), hr: Math.round(128 + 38 * Math.max(0, Math.cos(a / 2 + 0.2)) + 7 * Math.sin(k / 9)), time: new Date(t).toISOString() });
    t += (km / N) * pace * 1000;
  }
  const durationSec = Math.round((t - Date.parse(`${date}T08:00:00Z`)) / 1000);
  return { id: `s${i}`, userId: 'x', title: ['Boucle de la crête', 'Footing souple au bord de la rivière', 'Côtes courtes', 'Sortie longue vallonnée'][i % 4], sport, date: `${date}T08:00:00.000Z`, durationSec, distanceKm: km, elevationGainM: gain, elevationLossM: gain, maxEleM: 1100 + gain, minEleM: 1100, avgSpeedKmh: km / (durationSec / 3600), avgPaceMinPerKm: durationSec / 60 / km, avgHr: 148, maxHr: 176, trainingLoad: Math.round(durationSec / 60), source: 'fit', hash: `h${i}`, points, splits: [] };
};
const activities = []; for (let n = 1, i = 0; n < 640; n += [2, 3, 2][i % 3], i++) activities.push(outing(i, n, [16.5, 9.5, 11.2, 18.6, 8][i % 5], [1270, 120, 640, 870, 40][i % 5], i % 7 === 3 ? 'running' : 'trail'));
const TYPES = [['Footing souple', 'Z2', 70], ['Seuil 3 x 8 min r=3 min', 'Z4', 65], ['Récupération', 'Z1', 45], ['Côtes 8 x 2 min r=2 min', 'Z5', 67], ['Sortie longue', 'Z2', 130]];
const sessions = []; const wd = (new Date().getDay() + 6) % 7;
for (let w = -4; w < 20; w++) [0, 1, 2, 3, 6].forEach((d, k) => { const n = w * 7 + d - wd, [title, z, min] = TYPES[k], f = 0.7 + 0.5 * Math.abs(Math.sin(w * 0.8)) + (w % 4 === 3 ? -0.3 : 0);
  sessions.push({ id: `aaaaaaaa-0000-4000-8000-${String((w + 4) * 7 + d).padStart(12, '0')}`, userId: 'x', programId: 'prog', date: day(n), sport: 'trail', title, sessionType: 'Test', phase: w > 16 ? 'affutage' : w % 4 === 3 ? 'allegee' : 'developpement', targetDurationMin: Math.round(min * f), intensityZone: z, targetLoad: 60, description: 'Échauffement 20 min, puis le bloc, puis 12 min de retour au calme.', status: n < 0 ? 'completed' : 'planned' }); });
if (!sessions.some((s) => s.date === day(0))) sessions.push({ ...sessions[0], id: 'aaaaaaaa-0000-4000-8000-999999999999', date: day(0), status: 'planned' });
const next = sessions.find((s) => s.date > day(0) && s.status === 'planned');
// Parcours à suivre, qui part de la position simulée (45 N, 6 E)
const G = Array.from({ length: 121 }, (_, i) => ({ km: +(i * 0.1).toFixed(1), ele: Math.round(1100 + 700 * Math.sin((i / 120) * Math.PI) ** 2 + 60 * Math.sin(i / 4)) }));
const guides = [{ id: 'g1', name: 'Boucle de la crête', addedAt: day(0), distanceKm: 12, gainM: 900, lossM: 900, profile: G, line: G.map((g) => [+(6 + 0.004 * Math.sin(g.km)).toFixed(6), +(45 + g.km / 111.2).toFixed(6)]) }];
const DATA = { guides, activities, sessions, programs: [{ id: 'prog', userId: 'x', title: 'Trail 42 km', sport: 'trail', goalDescription: '', goalDate: day(19 * 7), daysPerWeek: 5, weeklyHours: 6, constraints: '', createdAt: day(-40) }],
  goals: [{ id: 'g', userId: 'x', title: 'Trail 42 km', type: 'race', metric: 'distance', targetValue: 42, currentValue: 0, unit: 'km', deadline: day(19 * 7), status: 'active', race: { name: 'Trail 42 km', distanceKm: 42, elevationGainM: 2400, keyPoints: [] } }],
  wellness: Array.from({ length: 28 }, (_, i) => ({ date: day(-i), hrvMs: Math.round(60 + 5 * Math.sin(i) - (i === 6 ? 14 : 0)), restingHr: Math.round(47 + 1.6 * Math.cos(i * 1.3) + (i === 6 ? 7 : 0)), ...(i === 1 ? { fatigueScore: 4, soreness: 3 } : {}) })),
  recommendations: [{ id: 'r1', userId: 'x', createdAt: new Date().toISOString(), style: 'analytique', summary: 'Raccourcir la prochaine séance de 25 min', rationale: 'Ta charge a monté trois semaines de suite.', proposedAction: { type: 'reduce_volume', label: '−25 min', targetSessionId: next.id, deltaDurationMin: -25 }, status: 'pending' }] };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR', geolocation: { latitude: 45, longitude: 6 }, permissions: ['geolocation'] });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const main = () => p.locator('main').innerText();
  const nav = async (t) => { await p.locator('[data-bottom-nav] button', { hasText: t }).click(); await p.waitForTimeout(200); };
  const sub = async (t) => { await p.locator('main .seg-tab', { hasText: t }).first().click(); await p.waitForTimeout(250); };
  // « Mes traces » se calcule en arrière-plan : on attend le résultat, pas une durée
  const shown = (re) => p.waitForFunction((x) => new RegExp(x).test(document.querySelector('main').innerText), re);
  const moi = async (t) => { await p.getByRole('button', { name: /^Moi/ }).first().click(); await p.waitForTimeout(200); await sub(t); };
  const coach = async () => { await nav('Aujourd'); await p.getByRole('button', { name: /Demander au coach/ }).click(); await p.waitForTimeout(250); };

  await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Camille Test'); await p.locator('input[type=email]').fill('v6@test.local'); await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(500);
  const patch = (change) => p.evaluate(async (a) => {
    const get = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
    const id = JSON.parse(localStorage.getItem('altyo_v4_current_user')).id, db = await get(indexedDB.open('altyo')), w = await get(db.transaction('workspaces').objectStore('workspaces').get(id));
    const { profile, ...rest } = a; Object.assign(w, rest); Object.assign(w.profile, profile); await get(db.transaction('workspaces', 'readwrite').objectStore('workspaces').put(w, id)); db.close();
  }, change);
  await patch({ ...DATA, profile: { maxHr: 184, restingHr: 47, vmaKmh: 14.7, thresholdHr: 168, weeklyHoursTarget: 7, weeklyHoursSet: true, birthYear: 1990 } });

  // Chaque écran et ce qu'il doit toujours montrer, quel que soit le template
  const SCREENS = {
    accueil: [() => nav('Aujourd'), /Démarrer la séance|Enregistrer une sortie/, /Voir le détail/, /Ta semaine/, /Conditions du jour/, /Demander au coach/],
    agenda: [async () => { await nav('Plan'); await sub('Agenda'); }, /Semaine du/, /Agenda \(\.ics\)/, /Nouveau programme/, /Calendrier/i],
    seance: [async () => { await p.locator('section[aria-label="Ma semaine"] button', { hasText: /./ }).nth(1).click(); await p.waitForTimeout(250); await p.locator('section[aria-label="Ma semaine"] [role=region]').scrollIntoViewIfNeeded(); }, /8 min/, /zone|Z4/],
    programme: [async () => { await nav('Plan'); await sub('Programme'); }, /Tu es ici|semaines/, /Mes courses/, /Mes programmes/],
    seances: [async () => { await sub('Séances types'); }, /min/],
    historique: [async () => { await nav('Journal'); await sub('Historique'); }, /Boucle de la crête/, /3D/, /Exporter mes sorties/],
    fiche: [async () => { await p.getByRole('button', { name: /^Boucle de la crête/ }).first().click(); await p.waitForTimeout(350); }, /Replay 3D/, /Zone 5/, /Statistiques de la montre/, /Supprimer cette sortie/],
    progres: [async () => { await nav('Journal'); await sub('Progrès'); }, /Tous mes progrès/, /semaine|Records/i],
    stats: [async () => { await sub('Statistiques'); }, /Toutes les statistiques/],
    carte: [async () => { await nav('Carte'); await p.waitForTimeout(900); }, /Guider/, /Maquette 3D/],
    traces: [async () => { await sub('Mes traces'); await shown('Tes parcours préférés'); }, /Chaleur/, /Tes parcours préférés/, /\d+ fois/, /Importer un fichier GPX/],
    temps: [async () => { await sub('Temps'); await shown('Où est passé ton temps|dans la zone affichée'); }, /Voir mes sorties au fil des dates/, /Où est passé ton temps|dans la zone affichée/, /Importer un fichier GPX/],
    guidage: [async () => { await sub('Parcours'); await p.waitForTimeout(700); await p.evaluate(() => localStorage.setItem('altyo.nav.record', '0')); if (await p.getByLabel(/Enregistrer ma sortie/).isChecked()) await p.getByLabel(/Enregistrer ma sortie/).uncheck(); await p.getByRole('button', { name: /Démarrer la navigation|Me guider|Naviguer/ }).click(); await p.waitForTimeout(900); }, /D\+ restant/, /En montée|Côte dans/, /Arrêter la navigation/],
    finGuidage: [async () => { await p.getByRole('button', { name: 'Arrêter la navigation' }).click(); await p.waitForTimeout(300); }, /Guider/],
    coach: [coach, /Ce que je regarde/, /Appliquer/, /Style de coaching actif/, /Accepter/],
    bienetre: [async () => { await sub('Bien-être'); }, /Notes et sensations/, /Enregistrer mon état du jour/],
    profil: [() => moi('Profil'), /Camille/, /Mes repères/, /Zone 5/],
    montres: [() => sub('Montres'), /Garmin/, /Strava/],
    defis: [() => sub('Défis'), /./],
    reglages: [() => sub('Paramètres'), /Sauvegarde/, /Apparence/, /Coach IA/, /Diagnostic/],
    gps: [async () => { await p.getByRole('button', { name: 'Enregistrer une sortie GPS' }).click(); await p.waitForTimeout(250); await p.locator('main').getByRole('button', { name: 'Démarrer', exact: true }).click(); await p.waitForTimeout(500); await p.getByRole('button', { name: 'Revenir à la vue classique' }).click(); await p.waitForTimeout(200); }, /Temps en mouvement/, /Allure moyenne/, /Pause/, /Terminer/]
  };
  const want = process.env.SCREENS?.split(',');
  for (const t of THEMES) {
    await p.evaluate((v) => { localStorage.setItem('altyo.theme', v); localStorage.setItem('altyo.blocs', '{}'); }, t); await patch({ profile: { theme: t, blocks: {} } });
    await p.reload(); await p.locator('[data-bottom-nav]').waitFor(); await p.waitForTimeout(500);
    const bad = [], before = errors.length;
    for (const [name, [go, ...must]] of Object.entries(SCREENS)) {
      try {
        await go(); const txt = await main(), wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        for (const re of must) if (!re.test(txt)) bad.push(`${name} : ${re} absent`);
        if (name === 'guidage' && /releve|carbone|fibre/.test(t) !== /Pente des 3 prochains kilomètres/.test(txt)) bad.push('guidage : mauvaise présentation de la pente');
        if (wide > 0) bad.push(`${name} : déborde de ${wide} px`);
        if (process.env.SHOT && (!want || want.includes(name))) await p.screenshot({ path: `${process.env.SHOT}/${t}-${name}.jpg`, type: 'jpeg', quality: 75, fullPage: !!process.env.FULL && !/carte|traces/.test(name) });
      } catch (e) { bad.push(`${name} : ${String(e.message).split('\n')[0].slice(0, 120)}`); }
    }
    await p.getByRole('button', { name: 'Supprimer', exact: true }).click().catch(() => bad.push('enregistrement non supprimé'));
    if (errors.length > before) bad.push(`erreurs : ${errors.slice(before).join(' | ').slice(0, 300)}`);
    report(!bad.length, `${t} : ${Object.keys(SCREENS).length} écrans${bad.length ? ` ; ${bad.join(' ; ')}` : ''}`);
  }
  if (process.env.SHOT) { await browser.close(); process.exit(ok ? 0 : 1); }

  // ---------- Sélecteur ----------
  const theme = () => p.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem('altyo.theme'), localStorage.getItem('altyo.blocs')]);
  await patch({ profile: { theme: 'tech', blocks: {} } }); await p.evaluate(() => localStorage.setItem('altyo.theme', 'tech')); await p.reload(); await p.waitForTimeout(1000);
  report(!(await p.locator('header').innerHTML()).includes('viewBox="0 0 175 150"') && /Bonjour/.test(await main()), 'thème Origine : logo et accueil d’avant la v6');
  await moi('Paramètres'); await p.getByText('Choisir un template').click(); await p.waitForTimeout(200);
  report(await p.getByRole('radio').count() === 22, '10 templates, 5 habillages et 7 choix de couleurs proposés');
  await p.getByRole('radio', { name: 'Obsidienne' }).click(); await p.waitForTimeout(200); let v = await theme();
  report(v[0] === 'obsidienne' && v[1] === 'tech', 'aperçu : affiché, pas enregistré');
  await nav('Journal'); await sub('Statistiques'); report(/comparé à/.test(await main()) && await p.getByRole('button', { name: 'Appliquer', exact: true }).count() === 1, 'aperçu : on parcourt les écrans, la barre reste');
  await p.reload(); await p.waitForTimeout(1000); report((await theme())[0] === 'tech', 'appli fermée pendant l’aperçu : l’ancienne apparence revient');
  await moi('Paramètres'); await p.getByText('Choisir un template').click(); await p.getByRole('radio', { name: 'Névé' }).click(); await p.waitForTimeout(150);
  await p.getByRole('button', { name: 'Annuler', exact: true }).click(); await p.waitForTimeout(150); report((await theme())[0] === 'tech', 'Annuler : retour à l’apparence enregistrée');
  await p.getByRole('radio', { name: 'Obsidienne' }).click(); await p.getByText('Personnaliser écran par écran').click();
  await p.getByLabel('Progrès').selectOption('records'); await p.getByLabel('Statistiques', { exact: true }).selectOption('bilan'); await p.waitForTimeout(150);
  await p.getByRole('button', { name: 'Appliquer', exact: true }).click(); await p.waitForTimeout(600); v = await theme();
  report(v[1] === 'obsidienne' && v[2] === '{"progres":"records","stats":"bilan"}', 'Obsidienne avec « Records » et « Bilan » : enregistré');
  await p.reload(); await p.waitForTimeout(1200); await nav('Journal'); await sub('Progrès'); const a = await main(); await sub('Statistiques'); const b = await main();
  report((await theme())[0] === 'obsidienne' && /Records personnels/.test(a) && /Bilan/.test(b) && !/comparé à/.test(b), 'toujours là après redémarrage');
  await p.evaluate(() => { localStorage.removeItem('altyo.theme'); localStorage.removeItem('altyo.blocs'); }); await p.reload(); await p.waitForTimeout(1200); v = await theme();
  report(v[0] === 'obsidienne' && /records/.test(v[2] ?? ''), 'autre téléphone : template et présentations reviennent avec le profil');
  await nav('Journal'); await sub('Progrès'); await p.getByRole('button', { name: 'Tous mes progrès' }).click(); await p.waitForTimeout(300);
  report(/La même montée/.test(await main()) && /Partager le bilan/.test(await main()), 'écran d’origine complet accessible depuis la nouvelle présentation');
  await moi('Paramètres'); await p.getByText('Personnaliser écran par écran').click(); await p.getByRole('button', { name: /Revenir aux présentations/ }).click(); await p.getByRole('button', { name: 'Appliquer', exact: true }).click(); await p.waitForTimeout(300);
  report((await theme())[2] === '{}', 'retour aux présentations du template');
  // Bien-être : un curseur jamais touché n'est pas enregistré
  await coach(); await sub('Bien-être'); await p.getByLabel(/^Stress/).press('ArrowRight'); await p.waitForTimeout(150); await p.getByRole('button', { name: 'Enregistrer mon état du jour' }).click(); await p.waitForTimeout(700);
  const w = await p.evaluate(async () => { const get = (r) => new Promise((y) => { r.onsuccess = () => y(r.result); }); const id = JSON.parse(localStorage.getItem('altyo_v4_current_user')).id, db = await get(indexedDB.open('altyo')); return (await get(db.transaction('workspaces').objectStore('workspaces').get(id))).wellness.find((x) => x.stressLevel); });
  report(w && w.stressLevel >= 1 && w.sleepQuality === undefined && w.fatigueScore === undefined, 'curseurs : seul le ressenti touché est enregistré');
  report(!errors.length, `aucune erreur JavaScript${errors.length ? ` : ${errors.slice(0, 3).join(' | ')}` : ''}`);
  await browser.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('❌', e.message); process.exit(1); });
