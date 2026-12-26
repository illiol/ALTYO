// Programme adapté à la course et trace fiable (signal faible, pauses). Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/programme-trace.cjs   (SHOT=/tmp/x pour les captures)
const { chromium } = require('playwright');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

(async () => {
  const browser = await chromium.launch();
  const at = { latitude: 44.9, longitude: 6.6, accuracy: 45 };
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation: at });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const nav = async (t) => { await p.locator('nav button', { hasText: t }).first().click(); await p.waitForTimeout(400); };
  const sub = async (t) => { await p.locator('main button', { hasText: new RegExp(`^${t}$`) }).first().click(); await p.waitForTimeout(300); };
  const shot = async (n, fullPage = false) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${n}.png`, fullPage }); };

  await p.goto(URL_APP); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('Trace Test'); await p.locator('input[type=email]').fill('trace@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);

  // Programme : date refusée, puis course trop ambitieuse signalée
  await nav('Plan'); await sub('Programme');
  const form = p.locator('main form').first(), preview = p.getByRole('region', { name: 'Aperçu du programme' });
  await form.locator('select').first().selectOption('trail');
  await form.locator('input[type=date]').fill(inDays(1)); await form.locator('button[type=submit]').click(); await p.waitForTimeout(300);
  report(/au moins 3 jours/.test(await form.innerText()) && await preview.count() === 0, 'course demain : refus expliqué, aucun programme');
  await form.locator('input[type=date]').fill(inDays(35));
  await form.locator('input[placeholder=Facultatif]').nth(0).fill('100'); await form.locator('input[placeholder=Facultatif]').nth(1).fill('6000');
  await form.locator('button[type=submit]').click(); await p.waitForTimeout(500);
  report(/Il reste 5 semaines/.test(await preview.innerText()) && /Vise une distance plus courte/.test(await preview.innerText()), '100 km dans 5 semaines : délai et volume signalés avant de valider');
  report(/Sortie longue en sentier/.test(await preview.innerText()), 'trail : une vraie sortie longue');
  report(await preview.getByText('Avant de t’engager sur cette course').evaluate((el) => { const y = el.getBoundingClientRect().top; return y > 60 && y < 700; }), 'l’avertissement est à l’écran sans défiler');
  await shot('avertissement');
  await p.getByRole('button', { name: 'Modifier les réglages' }).click(); await p.waitForTimeout(300);
  await form.locator('input[type=date]').fill(inDays(84)); await form.locator('input[placeholder=Facultatif]').nth(0).fill('42'); await form.locator('input[placeholder=Facultatif]').nth(1).fill('1800');
  await form.locator('button[type=submit]').click(); await p.waitForTimeout(500);
  report(!/point\(?s?\)? à regarder/.test(await preview.innerText()), 'programme neuf : aucune alerte de volume sur son propre plan');
  await preview.locator('h3').nth(1).evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 90)); await shot('programme');
  await p.getByRole('button', { name: 'Valider le plan' }).click(); await p.waitForTimeout(500);

  // Enregistrement : positions à ± 45 m pendant plus de 30 s
  await p.getByRole('button', { name: 'Enregistrer une sortie GPS', exact: true }).first().click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Démarrer', exact: true }).click();
  const started = Date.now(), hud = p.getByRole('dialog', { name: 'Enregistrement en cours' });
  while (Date.now() - started < 36000) { at.latitude += 0.00008; await ctx.setGeolocation(at); await p.waitForTimeout(1000); }
  report(/Signal GPS trop faible depuis plus de 30 s/.test(await hud.innerText()), 'positions imprécises : l’écran le dit');
  await shot('signal');
  await hud.getByRole('button', { name: 'Pause', exact: true }).click(); await p.waitForTimeout(15000);
  await hud.getByRole('button', { name: 'Reprendre', exact: true }).click();
  for (let i = 0; i < 6; i++) { at.latitude += 0.00008; at.accuracy = 5; await ctx.setGeolocation(at); await p.waitForTimeout(1000); }
  report(!/Signal GPS trop faible/.test(await hud.innerText()), 'signal revenu : l’avertissement disparaît');
  await hud.getByRole('button', { name: 'Revenir à la vue classique' }).click();
  const points = Number(await p.getByTestId('gps-points').innerText()), [m, s] = (await p.getByTestId('gps-time').innerText()).split(':').map(Number);
  report(points >= 7, `trace gardée malgré le signal faible : ${points} points`);
  await p.getByRole('button', { name: 'Terminer', exact: true }).click(); await p.getByRole('button', { name: 'Terminer et enregistrer', exact: true }).click(); await p.waitForTimeout(800);
  const saved = await p.evaluate(async () => {
    const out = [];
    for (const { name } of await indexedDB.databases()) await new Promise((res) => { const r = indexedDB.open(name); r.onsuccess = () => { const db = r.result, st = [...db.objectStoreNames]; if (!st.length) return res(); const tx = db.transaction(st); st.forEach((n) => { tx.objectStore(n).getAll().onsuccess = (e) => out.push(...e.target.result); }); tx.oncomplete = () => { db.close(); res(); }; }; });
    const text = JSON.stringify(out) + JSON.stringify({ ...localStorage });
    return { sec: Number((/"source\\*":\\*"gps/.test(text) && text.match(/durationSec\\*":(\d+)/) || [])[1]), pause: /pausedMs\\*":1[4-6]\d{3}/.test(text), acc: /acc\\*":45/.test(text) };
  });
  report(saved.sec > 0 && saved.sec <= m * 60 + s + 2, `pause de 15 s non comptée : ${saved.sec} s enregistrées, ${m * 60 + s} s à l’écran`);
  report(saved.pause && saved.acc, 'pause et positions approximatives marquées dans la trace');
  report(errors.length === 0, errors.length ? `erreurs JS : ${errors.join(' | ')}` : 'aucune erreur JS');
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
