// Lot renforcement et nutrition : fiches d'exercices dessinées, « Manger et boire » dans une séance, guides, sans débordement à 360 px, thème sombre et clair.
// Après `npm run build` : npx vite preview --port 4180 & puis node tests-e2e/renfo-nutrition.cjs (SHOT=/tmp/x pour les captures)
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };
(async () => {
  const b = await chromium.launch();
  for (const theme of ['', 'calcaire']) {
    const c = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
    await c.route(/^https:\/\//, (r) => r.abort());
    const p = await c.newPage(); p.setDefaultTimeout(8000); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(600);
    if (theme) { await p.evaluate((t) => localStorage.setItem('altyo.theme', t), theme); await p.reload(); await p.waitForTimeout(600); }
    await p.getByRole('button', { name: /démo/i }).first().click(); await p.waitForTimeout(1000);
    const row = (t) => p.locator('main summary', { hasText: t }).first();
    const shot = async (n, t) => { if (!process.env.SHOT) return; await row(t).evaluate((e) => { e.scrollIntoView(); scrollBy(0, -90); }); await p.screenshot({ path: `${process.env.SHOT}-${theme || 'origine'}-${n}.png` }); };
    await p.locator('nav button', { hasText: 'Plan' }).click(); await p.locator('main .seg-tab', { hasText: 'Séances types' }).click(); await p.waitForTimeout(400);
    await row('Tous les exercices').click(); await p.waitForTimeout(300); await row('Squat bulgare').click();
    const sheet = p.getByRole('img', { name: 'Dessin du mouvement : Squat bulgare' });
    report(await sheet.isVisible() && await sheet.locator('svg').count() === 2, `${theme || 'origine'} : fiche avec deux dessins`); await shot('exercice', 'Squat bulgare');
    await row('Manger et boire : les repères').click(); await p.waitForTimeout(200); report(await p.getByText('La semaine d’une course').isVisible(), 'guide de nutrition'); await shot('guide', 'Manger et boire : les repères');
    await p.locator('main select').first().selectOption('trail'); await row('Sortie longue en sentier').click(); await p.waitForTimeout(300); await row('Manger et boire').click();
    report(await p.getByText(/1 à 2 L d’eau · 150 à 230 g de glucides/).isVisible(), 'sortie longue : quoi emporter, chiffré'); await shot('longue', 'Sortie longue en sentier');
    await p.locator('main select').first().selectOption('ppg'); await p.waitForTimeout(200); await row('Gainage profond').click(); await p.waitForTimeout(300);
    report(await p.getByText('3 × 35 s par côté').first().isVisible(), 'séance de gainage : chaque exercice avec sa dose'); await shot('seance', 'Gainage profond');
    report(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'rien ne déborde à 360 px'); report(!errors.length, errors.join(' | ') || 'aucune erreur JS');
    await c.close();
  }
  await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('❌', e.message.slice(0, 600)); process.exit(1); });
