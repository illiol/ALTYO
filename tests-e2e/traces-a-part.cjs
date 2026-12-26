// Lot 5 (A2) : traces rangées à part. Passage depuis l'ancien format sans perte, un clic ne réécrit plus l'historique, une panne en plein
// passage ne perd rien, une sortie ou un compte supprimé emporte ses traces. Données fictives. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/traces-a-part.cjs   (MESURE=1 : seulement la taille écrite par clic)
const { chromium } = require('playwright');
const crypto = require('crypto'), fs = require('fs');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const N = 600, PTS = 1000;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'fr-FR', acceptDownloads: true, bypassCSP: true });
  await ctx.route(/^https:\/\//, (r) => r.abort());
  // Compte ce que l'appli écrit dans la base, et peut simuler un téléphone plein au N-ième enregistrement
  await ctx.addInitScript(() => {
    window.ecrits = []; const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, k) {
      const panne = Number(sessionStorage.getItem('panneApres') || 0);
      if (panne && window.ecrits.length >= panne) { const r = put.call(this, v, k); this.transaction.abort(); return r; }
      if (!window.sansMesure) window.ecrits.push({ cle: Array.isArray(k) ? 'trace' : 'compte', octets: JSON.stringify(v).length });
      return put.call(this, v, k);
    };
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  const db = (fn, arg) => p.evaluate(async ([src, a]) => {
    const get = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
    const base = await get(indexedDB.open('altyo')); window.sansMesure = true;
    try { return await eval(src)(base, get, a); } finally { base.close(); window.sansMesure = false; }
  }, [fn.toString(), arg]);
  const compte = async (nom) => {
    await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(800);
    await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
    await p.locator('input[type=text]').first().fill(nom); await p.locator('input[type=email]').fill(`${nom.toLowerCase()}@test.local`); await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
    await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
    await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(500);
    return p.evaluate(() => JSON.parse(localStorage.getItem('altyo_v4_current_user')).id);
  };
  // Remet la base dans l'ancien format : tout dans une seule fiche, aucune trace à part
  const ancien = (id, n) => db(async (base, get, { id, n, PTS }) => {
    const activities = Array.from({ length: n }, (_, k) => {
      const t = Date.now() - (k + 1) * 43200000;
      return { id: `act_f${k}`, userId: id, title: `Fictive ${k}`, sport: 'running', date: new Date(t).toISOString(), durationSec: PTS * 5, distanceKm: 3.3, elevationGainM: 100, elevationLossM: 100, maxEleM: 949, minEleM: 900, avgSpeedKmh: 2.4, trainingLoad: 60, source: 'gpx', hash: `h${k}`, splits: [],
        points: Array.from({ length: PTS }, (_, i) => ({ lat: 44.5 + i * 3e-5, lon: 6 + k * 1e-3, ele: 900 + (i % 50), hr: 120 + (i % 40), time: new Date(t + i * 5000).toISOString() })) };
    });
    const s = base.transaction('workspaces', 'readwrite').objectStore('workspaces'), w = await get(s.get(id));
    await get(s.delete(IDBKeyRange.bound([id], [id, []]))); await get(s.put({ ...w, activities }, id));
  }, { id, n, PTS });
  const etat = (id) => db(async (base, get, id) => {
    const s = base.transaction('workspaces').objectStore('workspaces'), w = await get(s.get(id));
    return { sorties: w.activities.length, dedans: w.activities.filter((a) => a.points.length).length, traces: await get(s.count(IDBKeyRange.bound([id], [id, []]))) };
  }, id);
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).click(); await p.waitForTimeout(400); };
  // Ce que l'appli lit vraiment : sa sauvegarde complète
  const empreinte = async () => {
    await p.getByRole('button', { name: /^Moi/ }).first().click(); await p.getByRole('button', { name: 'Paramètres', exact: true }).click(); await p.waitForTimeout(400);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Exporter ma sauvegarde' }).click()]);
    const w = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    const traces = w.activities.map((a) => [a.id, a.points]).sort((a, b) => a[0].localeCompare(b[0]));
    return { n: w.activities.length, pts: traces.reduce((s, t) => s + t[1].length, 0), sha: crypto.createHash('sha1').update(JSON.stringify(traces)).digest('hex').slice(0, 12) };
  };
  const clic = async () => { // « Moyen » : une seule touche, une seule donnée changée
    await nav('Aujourd'); await p.waitForTimeout(1500); await p.evaluate(() => { window.ecrits = []; });
    await p.locator('main').getByRole('button', { name: 'Moyen', exact: true }).click(); await p.waitForTimeout(2500);
    return p.evaluate(() => ({ octets: window.ecrits.reduce((s, e) => s + e.octets, 0), traces: window.ecrits.filter((e) => e.cle === 'trace').length, fois: window.ecrits.length }));
  };

  const alice = await compte('Alice'); await ancien(alice, N);
  await p.reload(); await p.waitForTimeout(6000);
  const e = await clic();
  console.log(`   un clic, ${N} sorties : ${(e.octets / 1e6).toFixed(2)} Mo écrits en ${e.fois} fois, dont ${e.traces} trace(s)`);
  if (process.env.MESURE) { await browser.close(); return; }
  report(e.octets < 1e6 && !e.traces, 'un clic n’écrit plus aucune trace');
  let s = await etat(alice); report(s.sorties === N && s.dedans === 0 && s.traces === N, `ancien format repris : ${JSON.stringify(s)}`);
  const un = await empreinte(); report(un.n === N && un.pts === N * PTS, `sauvegarde complète : ${un.n} sorties, ${un.pts} points`);
  await p.reload(); await p.waitForTimeout(4000);
  const deux = await empreinte(); report(deux.sha === un.sha, `après fermeture et réouverture, traces identiques au point près (${deux.sha})`);

  // Téléphone plein au milieu du passage : tout ou rien
  await ancien(alice, 40); await p.evaluate(() => sessionStorage.setItem('panneApres', '15'));
  await p.reload(); await p.waitForTimeout(2500); s = await etat(alice);
  report(s.sorties === 40 && s.dedans === 40 && s.traces === 0, `panne en plein passage : l’ancien format est intact ${JSON.stringify(s)}`);
  await p.evaluate(() => { sessionStorage.removeItem('panneApres'); }); await p.reload(); await p.waitForTimeout(2500); s = await etat(alice);
  const trois = await empreinte(); report(s.traces === 40 && s.dedans === 0 && trois.pts === 40 * PTS, `à l’ouverture suivante, le passage se termine ${JSON.stringify(s)}`);

  // Une sortie supprimée emporte sa trace
  await nav('Journal'); await p.getByText('Fictive 0', { exact: true }).first().click(); await p.waitForTimeout(600);
  await p.locator('main').getByRole('button', { name: /Supprimer/ }).first().click(); await p.waitForTimeout(1200); s = await etat(alice);
  report(s.sorties === 39 && s.traces === 39, `sortie supprimée, trace effacée ${JSON.stringify(s)}`);

  // Deux comptes sur le téléphone : supprimer l'un ne touche pas l'autre
  await p.evaluate(() => localStorage.removeItem('altyo_v4_current_user'));
  const bob = await compte('Bob'); await ancien(bob, 5); await p.reload(); await p.waitForTimeout(2000);
  report((await etat(bob)).traces === 5, 'deuxième compte : ses 5 traces à part');
  await p.getByRole('button', { name: /^Moi/ }).first().click(); await p.getByRole('button', { name: 'Paramètres', exact: true }).click();
  await p.getByRole('button', { name: /supprimer mon compte/i }).first().click(); const box = p.getByRole('dialog').last();
  await box.locator('input').first().fill('SUPPRIMER'); await box.getByRole('button', { name: /supprimer définitivement/i }).click(); await p.waitForTimeout(1500);
  const keys = await db(async (base, get) => (await get(base.transaction('workspaces').objectStore('workspaces').getAllKeys())).map(String));
  report(!keys.some((k) => /bob/i.test(k)) && keys.filter((k) => /alice/i.test(k)).length === 40, 'compte supprimé : aucune trace de Bob, tout Alice est là');
  report(!errors.length, errors.length ? `erreurs JS : ${errors.join(' | ')}` : 'aucune erreur JS');
  await browser.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('❌', e.message.slice(0, 900)); process.exit(1); });
