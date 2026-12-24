// Une panne de la base du téléphone ne doit jamais effacer ni cacher des données. Données fictives seulement.
// Prérequis : `npm run build && npx vite preview --port 4180 &`
const { chromium } = require('playwright');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
const ID = 'local_panne', KEY = 'altyo_v4_workspace_' + ID;

// Pannes simulées, réglées par sessionStorage : `ouverture` = nombre d'ouvertures refusées, `ecriture` / `reste` = écritures refusées
const panne = () => {
  const n = (k) => Number(sessionStorage.getItem(k) || 0);
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (...a) {
    if (n('ouverture') > 0) { sessionStorage.setItem('ouverture', String(n('ouverture') - 1)); throw new DOMException('panne simulée', 'UnknownError'); }
    return open.apply(this, a);
  };
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...a) { if (n('ecriture')) throw new DOMException('panne simulée', 'QuotaExceededError'); return put.apply(this, a); };
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { if (this === localStorage && n('reste') && v.length > 2000) throw new DOMException('plein', 'QuotaExceededError'); return set.call(this, k, v); };
};
const act = (k) => ({ id: `a${k}`, userId: ID, title: `Fictive ${k}`, sport: 'trail', date: `2026-11-0${k}`, durationSec: 3600, distanceKm: 10, elevationGainM: 300,
  elevationLossM: 300, maxEleM: 900, minEleM: 600, avgSpeedKmh: 10, trainingLoad: 60, source: 'gps', hash: `h${k}`, points: [], splits: [] });

(async () => {
  let ok = true; const dit = (c, t) => { ok = ok && !!c; console.log(`${c ? '✅' : '❌'} ${t}`); };
  const browser = await chromium.launch();
  const session = async () => {
    const p = await (await browser.newContext({ locale: 'fr-FR' })).newPage();
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.addInitScript(panne); await p.goto(URL_APP); await p.waitForTimeout(500);
    await p.evaluate(({ ID, KEY, acts }) => {
      const profile = { id: ID, email: 'panne@test.local', fullName: 'Panne Fictive', primarySport: 'trail', isDemo: false };
      localStorage.setItem('altyo_v4_current_user', JSON.stringify(profile));
      localStorage.setItem(`altyo_consent_${ID}`, JSON.stringify({ version: 99, date: '2026-12-01' }));
      localStorage.setItem(KEY, JSON.stringify({ profile, activities: acts, sessions: [], programs: [], goals: [], recommendations: [], wellness: [] }));
    }, { ID, KEY, acts: [act(1), act(2), act(3)] });
    await p.reload(); await p.waitForTimeout(1500); // migration vers IndexedDB
    const passer = p.getByRole('button', { name: 'Passer', exact: true }); if (await passer.count()) await passer.click();
    return p;
  };
  const enBase = (p) => p.evaluate((ID) => new Promise((r) => { const q = indexedDB.open('altyo'); q.onsuccess = () => { const g = q.result.transaction('workspaces').objectStore('workspaces').get(ID); g.onsuccess = () => { q.result.close(); r(g.result?.activities.length ?? 0); }; }; }), ID);
  const regle = (p, o) => p.evaluate((o) => { for (const [k, v] of Object.entries(o)) sessionStorage.setItem(k, String(v)); }, o);

  let p = await session();
  dit(await enBase(p) === 3, 'départ : 3 sorties dans la base');

  await regle(p, { ouverture: 1 }); await p.reload(); await p.waitForTimeout(1500);
  dit(await enBase(p) === 3, 'une ouverture ratée : les 3 sorties sont toujours là');

  p = await session(); await regle(p, { ouverture: 50 }); await p.reload(); await p.waitForTimeout(1500);
  dit(await p.getByRole('alert').filter({ hasText: 'Rien n’a été effacé' }).count(), 'panne durable : message clair au lieu d’un compte vide');
  await regle(p, { ouverture: 0 }); await p.getByRole('button', { name: 'Réessayer' }).click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(1500);
  dit(await enBase(p) === 3 && await p.getByRole('navigation').count(), 'panne durable puis « Réessayer » : les 3 sorties reviennent');

  p = await session(); await regle(p, { ecriture: 1 });
  const ajoute = async (nom) => {
    await p.locator('nav button', { hasText: 'Journal' }).click(); await p.waitForTimeout(400);
    const f = `<?xml version="1.0"?><gpx version="1.1" creator="t"><trk><name>${nom}</name><trkseg>${Array.from({ length: 60 }, (_, i) => `<trkpt lat="${44.5 + i * 2e-4}" lon="6.1"><ele>${900 + i}</ele><time>${new Date(Date.UTC(2026, 10, 20, 8, 0, i * 20)).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
    await p.locator('input[type=file][accept*="gpx"]').first().setInputFiles({ name: `${nom}.gpx`, mimeType: 'application/gpx+xml', buffer: Buffer.from(f) }); await p.waitForTimeout(1500);
  };
  await ajoute('secours'); await regle(p, { ecriture: 0 }); await p.reload(); await p.waitForTimeout(1500);
  dit(await enBase(p) === 4, 'écriture refusée puis redémarrage : la sortie ajoutée est retrouvée');

  await regle(p, { ecriture: 1, reste: 1 }); await p.reload(); await p.waitForTimeout(1500);
  dit(await p.getByRole('alert').filter({ hasText: 'pas pu être enregistrées' }).count(), 'plus aucune place : l’utilisateur est prévenu');
  dit(!p.errors.length, `aucune erreur JS ${p.errors.slice(0, 2).join(' | ')}`);
  await browser.close(); process.exit(ok ? 0 : 1);
})();
