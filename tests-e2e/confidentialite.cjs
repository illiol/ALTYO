// Deux comptes sur le même téléphone, puis suppression d'un compte : rien ne passe de l'un à l'autre, rien ne reste. Après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/confidentialite.cjs
const { chromium } = require('playwright');
let ok = true;
const report = (c, m) => { console.log(`${c ? '✅' : '❌'} ${m}`); ok = ok && !!c; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  await ctx.route(/^https:\/\//, (r) => r.abort());
  const body = () => p.locator('body').innerText();
  const moi = async (t) => { await p.locator('header button[aria-label^="Moi"]').click(); await p.waitForTimeout(300); await p.locator('main button', { hasText: new RegExp(`^${t}$`) }).first().click(); await p.waitForTimeout(500); };
  const signup = async (name, mail) => {
    await p.getByRole('button', { name: 'Créer un compte', exact: true }).first().click();
    await p.locator('input[type=text]').first().fill(name); await p.locator('input[type=email]').fill(mail); await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
    if (name === 'Alice Test') report(/Google\s+Gemini/.test(await body()), 'consentement : l’envoi à Gemini est annoncé');
    await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
    await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(300);
  };
  const login = async (mail) => { await p.getByRole('button', { name: 'Connexion', exact: true }).first().click(); await p.locator('input[type=email]').fill(mail); await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(1000); };
  const logout = async () => { await moi('Paramètres'); await p.getByRole('button', { name: /Changer de compte/ }).click(); await p.waitForTimeout(600); };
  const coach = async () => { await p.locator('nav button', { hasText: 'Aujourd' }).click(); await p.waitForTimeout(200); const later = p.getByRole('button', { name: /^Plus tard/ }); if (await later.count()) await later.click(); await p.getByRole('button', { name: /demander au coach/i }).first().click(); await p.waitForTimeout(500); return /SECRET-ALICE/.test(await body()); };

  await p.goto(process.env.ALTYO_URL || 'http://localhost:4180'); await p.waitForTimeout(800);
  await signup('Alice Test', 'alice@test.local');
  await p.evaluate(() => {
    localStorage.setItem('altyo.coachChat.v1', JSON.stringify([{ id: 'u1', role: 'user', text: 'SECRET-ALICE : douleur au genou', at: new Date().toISOString() }]));
    localStorage.setItem('altyo.lastPosition', JSON.stringify({ lat: 44.56, lon: 6.5, t: 1, note: 'SECRET-ALICE' }));
  });
  report(await coach(), 'Alice voit sa conversation avec le coach');
  await logout(); await signup('Bob Test', 'bob@test.local');
  report(!await coach(), 'Bob, sur le même téléphone, ne la voit pas');
  await logout(); await login('alice@test.local');
  report(await coach(), 'Alice la retrouve en revenant');
  // Comptes locaux de l'écran de connexion : jamais ouverts sans mot de passe
  await logout();
  const open = async (pw) => { const f = p.getByRole('form', { name: /Compte local Alice/ }); if (!await f.count()) await p.getByRole('button', { name: 'Alice Test', exact: true }).click(); await f.locator('input').fill(pw); await f.getByRole('button', { name: 'Ouvrir' }).click(); await p.waitForTimeout(900); };
  const opened = () => p.locator('header button[aria-label^="Moi"]').count();
  await p.getByRole('button', { name: 'Alice Test', exact: true }).click(); await p.waitForTimeout(300);
  report(!await opened(), 'toucher « Alice Test » demande le mot de passe');
  await open('faux'); report(!await opened() && /Mot de passe incorrect/.test(await body()), 'mauvais mot de passe : refusé');
  await open('1234'); report(!!await opened(), 'bon mot de passe : ouvert');
  await logout(); // compte d'avant : aucun mot de passe exigé jusqu'ici, on en fait choisir un
  await p.evaluate(() => { const k = 'altyo_v4_local_profiles', a = JSON.parse(localStorage.getItem(k)); delete a['alice@test.local'].asked; localStorage.setItem(k, JSON.stringify(a)); }); await p.reload(); await p.waitForTimeout(700);
  await open('abc'); report(!await opened() && /au moins 4 caractères/.test(await body()), 'ancien compte : nouveau mot de passe trop court refusé');
  await open('nouveau1'); report(!!await opened(), 'ancien compte : ouvert après le choix d’un mot de passe');
  await logout(); await open('1234'); report(!await opened(), 'l’ancien mot de passe ne marche plus'); await open('nouveau1'); report(!!await opened(), 'le nouveau, si');
  const injected = await p.evaluate(async () => {
    window.pirate = 0;
    const s = document.createElement('script'); s.textContent = 'window.pirate++'; document.body.append(s);
    const d = document.createElement('div'); d.innerHTML = '<img src="data:," onerror="window.pirate++">'; document.body.append(d);
    await new Promise((r) => setTimeout(r, 400)); // Playwright lève l'interdiction pendant le premier instant de son appel
    let evaluated = true; try { evaluated = !!new Function('return 1')(); } catch { evaluated = false; }
    return { pirate: window.pirate, evaluated };
  });
  report(injected.pirate === 0 && !injected.evaluated, `script glissé dans la page : bloqué ${JSON.stringify(injected)}`);
  await moi('Paramètres'); await p.getByRole('button', { name: /supprimer mon compte/i }).first().click();
  const box = p.getByRole('dialog').last(); await box.locator('input').first().fill('SUPPRIMER'); await box.getByRole('button', { name: /supprimer définitivement/i }).click(); await p.waitForTimeout(1200);
  const left = await p.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('altyo'); q.onsuccess = () => r(q.result); });
    const idb = await new Promise((r) => { const q = db.transaction('workspaces').objectStore('workspaces').getAllKeys(); q.onsuccess = () => r(q.result); }); db.close();
    return { secret: /SECRET-ALICE|alice/i.test(JSON.stringify(localStorage)), idb: idb.map(String).filter((k) => /alice/.test(k)), bob: idb.some((k) => /bob/.test(k)) };
  });
  report(!left.secret && !left.idb.length, `compte d’Alice supprimé : rien ne reste d’elle ${JSON.stringify(left)}`);
  report(left.bob, 'les données de Bob sont intactes');
  await login('bob@test.local'); report(!await coach() && /Bob|Coach/.test(await body()), 'Bob se reconnecte normalement');
  report(!errors.length, `aucune erreur JS ${errors.join(' | ')}`);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('❌', e.message.slice(0, 700)); process.exit(1); });
