// Lot 1.5 — enregistrement GPS dans le navigateur (position simulée par Playwright).
// Prérequis : `npm run build && npx vite preview --port 4180 &`. Le vrai test terrain (Android, écran verrouillé) est un protocole manuel.
const { chromium } = require('playwright');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
let ok = true;
const report = (cond, msg) => { console.log(`${cond ? '✅' : '❌'} ${msg}`); ok = ok && cond; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ permissions: ['geolocation'], geolocation: { latitude: 44.9, longitude: 6.6, accuracy: 5 } });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  let lat = 44.9;
  const move = async (n) => { for (let i = 0; i < n; i++) { lat += 0.0001; await ctx.setGeolocation({ latitude: lat, longitude: 6.6, accuracy: 5 }); await p.waitForTimeout(300); } };
  const pts = async () => Number(await p.getByTestId('gps-points').innerText());
  // Bouton central « Enregistrer » de la barre du bas (depuis la refonte)
  const openGps = async () => { await p.getByRole('button', { name: 'Enregistrer une sortie GPS', exact: true }).first().click(); await p.waitForTimeout(300); };

  await p.goto(URL_APP); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
  await p.locator('input[type=text]').first().fill('GPS Test'); await p.locator('input[type=email]').fill('gps@test.local');
  await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
  await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800); // consentement RGPD (v4.11)
  await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400); // questions de premier lancement (facultatives)

  await openGps();
  await p.getByRole('button', { name: 'Démarrer', exact: true }).click(); await p.waitForTimeout(800);
  await move(30);
  const afterMove = await pts();
  report(afterMove >= 25, `démarrer : ${afterMove} points après 30 positions`);

  // Depuis la refonte, l'enregistrement s'affiche en plein écran : on utilise ses boutons
  const hud = p.getByRole('dialog', { name: 'Enregistrement en cours' });
  report(await hud.isVisible(), 'démarrer : écran d’enregistrement plein écran affiché');
  await hud.getByRole('button', { name: 'Pause', exact: true }).click(); await move(10);
  report((await pts()) === afterMove, 'pause : aucune position enregistrée');
  await hud.getByRole('button', { name: 'Reprendre', exact: true }).click(); await move(10);
  report((await pts()) > afterMove, 'reprise : enregistrement relancé');

  await hud.getByRole('button', { name: 'Revenir à la vue classique' }).click();
  await p.locator('nav button', { hasText: 'Aujourd’hui' }).click(); await move(5);
  const pill = p.getByRole('button', { name: /REC/ });
  report(await pill.isVisible(), 'changement d’onglet : enregistrement toujours actif (pastille REC)');
  await pill.click(); await p.waitForTimeout(300);

  await p.waitForTimeout(32000);
  report(/Aucune position depuis plus de 30 s/.test(await p.locator('body').innerText()), 'perte de signal signalée après 30 s sans position');
  await move(3); // déclenche la sauvegarde périodique (> 30 s depuis la dernière)
  const beforeKill = await pts();

  await p.reload(); await p.waitForTimeout(1500); // appli tuée par le système
  await openGps();
  const t = await p.locator('body').innerText();
  const restoredPts = Number((t.match(/récupéré \((\d+) points\)/) || [])[1] || 0);
  report(restoredPts >= beforeKill - 3 && restoredPts > 0, `reprise après fermeture : ${restoredPts} points récupérés sur ${beforeKill}`);

  await p.getByRole('button', { name: 'Reprendre', exact: true }).first().click(); await move(10);
  if (await hud.isVisible()) await hud.getByRole('button', { name: 'Revenir à la vue classique' }).click();
  await p.getByRole('button', { name: 'Terminer', exact: true }).click(); await p.getByRole('button', { name: 'Continuer la sortie' }).click();
  report(await p.getByRole('button', { name: 'Pause', exact: true }).isVisible(), 'un appui de trop sur « Terminer » n’arrête pas la sortie');
  await p.getByRole('button', { name: 'Terminer', exact: true }).click(); await p.getByRole('button', { name: 'Terminer et enregistrer', exact: true }).click(); await p.waitForTimeout(800);
  const journal = await p.locator('body').innerText();
  report(/Sortie enregistrée : [\d.]+ km/.test(journal) || /du \d\d\/\d\d\/\d{4}/.test(journal), 'terminer : activité ajoutée au journal');
  report(errors.length === 0, errors.length ? `erreurs JS : ${errors.join(' | ')}` : 'aucune erreur JS');
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
