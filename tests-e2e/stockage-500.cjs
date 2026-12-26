// Lot 1.4 — critère : 500 activités avec traces, aucune perte après rechargement ; migration localStorage → IndexedDB.
// Prérequis : `npm run build && npx vite preview --port 4180 &`
const { chromium } = require('playwright');
const fs = require('fs'); const os = require('os'); const path = require('path');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
const N = 500, PTS = 1000;

function backup() {
  const activities = [];
  for (let k = 0; k < N; k++) {
    const start = Date.UTC(2025, 0, 1) + k * 86400000 / 2;
    const points = Array.from({ length: PTS }, (_, i) => ({ lat: 44.5 + i * 3e-5, lon: 6 + k * 1e-3, ele: 900 + (i % 50), time: new Date(start + i * 5000).toISOString() }));
    activities.push({ id: `act_t${k}`, userId: 'x', title: `Charge ${k}`, sport: 'running', date: new Date(start).toISOString().slice(0, 10),
      durationSec: PTS * 5, distanceKm: 3.3, elevationGainM: 100, elevationLossM: 100, maxEleM: 949, minEleM: 900, avgSpeedKmh: 2.4,
      trainingLoad: 60, source: 'gpx', hash: `h${k}`, points, splits: [] });
  }
  const f = path.join(os.tmpdir(), 'altyo-500.json');
  fs.writeFileSync(f, JSON.stringify({ activities, sessions: [], programs: [], goals: [], wellness: [] }));
  return f;
}

// Lit l'espace stocké (IndexedDB si présent, sinon localStorage) et renvoie [nbActivités, nbPointsTotal, où]
const readStored = () => new Promise((resolve) => {
  const id = JSON.parse(localStorage.getItem('altyo_v4_current_user')).id;
  const fromLs = () => { const raw = localStorage.getItem('altyo_v4_workspace_' + id); const w = raw ? JSON.parse(raw) : { activities: [] };
    resolve([w.activities.length, w.activities.reduce((s, a) => s + a.points.length, 0), raw ? 'localStorage' : 'rien']); };
  if (!indexedDB.databases) return fromLs();
  indexedDB.databases().then((dbs) => {
    if (!dbs.some((d) => d.name === 'altyo')) return fromLs();
    const r = indexedDB.open('altyo'); r.onsuccess = () => { const g = r.result.transaction('workspaces').objectStore('workspaces').get(id);
      const t = g.source.getAll(IDBKeyRange.bound([id], [id, []])); // les traces, rangées à part (lot 5)
      g.transaction.oncomplete = () => { const w = g.result; r.result.close(); if (!w) return fromLs(); resolve([w.activities.length, [...w.activities, ...t.result].reduce((s, a) => s + a.points.length, 0), 'IndexedDB']); }; };
  });
});

(async () => {
  const file = backup(); let ok = true;
  const browser = await chromium.launch();
  const p = await (await browser.newContext()).newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(URL_APP); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Charge 500'); await p.locator('input[type=email]').fill('c500@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800); // consentement RGPD (v4.11)
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400); // questions de premier lancement (facultatives)

  // 1) 500 activités via la restauration de sauvegarde, puis rechargement
  // Profil : dans l'en-tête depuis la refonte
  await p.getByRole('button', { name: /^Moi/ }).first().click(); await p.getByRole('button', { name: 'Paramètres', exact: true }).click();
  const t0 = Date.now();
  await p.locator('input[type=file][accept=".json"]').setInputFiles(file); await p.waitForTimeout(6000);
  await p.reload(); await p.waitForTimeout(4000);
  const [n, pts, where] = await p.evaluate(readStored);
  const r1 = n === N && pts === N * PTS;
  console.log(`${r1 ? '✅' : '❌'} 500 activités × ${PTS} points après rechargement : ${n} activités, ${pts} points (${where}) en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await p.locator('nav button', { hasText: 'Journal' }).click(); await p.waitForTimeout(1500);
  const visible = await p.getByText('Charge 499').count();
  console.log(`${visible ? '✅' : '❌'} activité la plus récente visible dans le journal`);
  ok = ok && r1 && visible > 0;

  const t1 = Date.now();
  await p.getByRole('button', { name: 'Progrès', exact: true }).click(); await p.getByText('Records de tous les temps').waitFor();
  const dt = Date.now() - t1;
  console.log(`${dt < 3000 ? '✅' : '❌'} Records & Bilan sur 500 activités affiché en ${dt} ms`);
  ok = ok && dt < 3000;

  // 2) Migration : on remet l'espace dans localStorage (format V4.6) et on efface IndexedDB
  const small = await p.evaluate(async () => {
    const id = JSON.parse(localStorage.getItem('altyo_v4_current_user')).id;
    const ws = { profile: JSON.parse(localStorage.getItem('altyo_v4_current_user')), activities: [], sessions: [], programs: [], goals: [{ id: 'g1', title: 'Objectif migré', userId: id, category: 'volume', targetValue: 10, currentValue: 0, unit: 'km', deadline: '', completed: false }], recommendations: [], wellness: [] };
    await new Promise((res) => { const d = indexedDB.deleteDatabase('altyo'); d.onsuccess = d.onerror = d.onblocked = res; });
    localStorage.setItem('altyo_v4_workspace_' + id, JSON.stringify(ws)); return id;
  });
  if (where === 'IndexedDB') {
    await p.reload(); await p.waitForTimeout(2000);
    const after = await p.evaluate(async (id) => ({ ls: localStorage.getItem('altyo_v4_workspace_' + id) !== null,
      idb: await new Promise((res) => { const r = indexedDB.open('altyo'); r.onsuccess = () => { const g = r.result.transaction('workspaces').objectStore('workspaces').get(id); g.onsuccess = () => res(g.result?.goals?.[0]?.title || null); }; }) }), small);
    const r2 = after.idb === 'Objectif migré' && !after.ls;
    console.log(`${r2 ? '✅' : '❌'} migration localStorage → IndexedDB (dans IDB : ${after.idb}, reste en localStorage : ${after.ls})`);
    ok = ok && r2;
  } else console.log('❌ migration non testée : la version ne stocke pas en IndexedDB');

  console.log(errors.length ? `❌ erreurs JS : ${[...new Set(errors)].join(' | ').slice(0, 300)}` : '✅ aucune erreur JS');
  await browser.close(); fs.unlinkSync(file);
  process.exit(ok && !errors.length ? 0 : 1);
})();
