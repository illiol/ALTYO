// Test de non-régression ALTYO (tableau §2.1 de l'audit), à lancer après `npm run build` :
//   npx vite preview --port 4180 &   puis   node tests-e2e/non-regression.cjs
// Nécessite Playwright (préinstallé dans l'environnement de dev Claude ; sinon `npm i -D playwright`).
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs'); const os = require('os');
const URL_APP = process.env.ALTYO_URL || 'http://localhost:4180';
const results = [];
let backupPath = null;
const check = async (id, name, fn) => {
  try { await fn(); results.push([id, name, '✅']); }
  catch (e) {
    results.push([id, name, '❌ ' + String(e.message || e).split('\n')[0].slice(0, 140)]);
    await page?.screenshot({ path: path.join(os.tmpdir(), `altyo-nr-echec-${id}.png`) }).catch(() => {}); // écran au moment de l'échec
  }
};
let page = null;
const assert = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, acceptDownloads: true });
  const p = await ctx.newPage(); page = p;
  const jsErrors = []; p.on('pageerror', e => jsErrors.push(e.message));
  p.on('dialog', d => d.accept());
  const tileHosts = new Set();
  ctx.on('request', r => { const h = new URL(r.url()).hostname; if (h !== 'localhost') tileHosts.add(h); });
  p.setDefaultTimeout(8000); // un élément absent échoue vite au lieu de bloquer 30 s chaque étape suivante
  // Lot 1 : barre du bas Aujourd'hui · Plan · Enregistrer · Journal · Carte ; Moi (profil) en haut ; le coach depuis Aujourd'hui.
  // Les anciens noms restent utilisables dans les contrôles ci-dessous.
  const NAV = { Accueil: 'Aujourd’hui', Activités: 'Journal' };
  const tab = async (name) => {
    if (name === 'Profil') return p.getByRole('button', { name: /^Moi/ }).first().click();
    if (name === 'Coach') { await p.locator('nav button', { hasText: 'Aujourd’hui' }).first().click(); return p.getByRole('button', { name: /Demander au coach/ }).first().click(); }
    return p.locator('nav button', { hasText: NAV[name] ?? name }).first().click();
  };
  const sub = name => p.getByRole('button', { name, exact: true }).first().click();
  const text = () => p.locator('body').innerText();

  await p.goto(URL_APP); await p.waitForTimeout(1000);

  // ---------- Mode Démo ----------
  await check(1, 'Mode Démo isolé', async () => {
    await p.getByText(/Explorer le Mode Démo/).click(); await p.waitForTimeout(800);
    assert((await text()).includes('Mode Démo'), 'badge Mode Démo absent');
  });
  await check(5, 'Cockpit Accueil (séance, forme, ACWR)', async () => {
    await p.locator('main summary', { hasText: 'Ta forme' }).click(); await p.getByRole('button', { name: 'Voir le détail' }).click(); await p.waitForTimeout(200); // repliés sur l'accueil
    const t = await text();
    for (const s of ['État de forme', 'Trop tôt pour juger', 'Valider la séance']) assert(t.includes(s), `« ${s} » absent`); // démo : moins de 28 jours, donc aucun chiffre de forme
  });
  await check(4, 'Navigation 4 onglets + Coach et Profil (en-tête) + 12 sous-vues sans erreur JS', async () => {
    const before = jsErrors.length;
    const tabs = { 'Plan': ['Agenda', 'Programme', 'Séances types'], 'Activités': ['Historique', 'Progrès', 'Statistiques'], 'Carte': [], 'Coach': ['Coach IA', 'Bien-être'], 'Profil': ['Profil', 'Montres', 'Défis', 'Paramètres'], 'Accueil': [] };
    for (const [t, subs] of Object.entries(tabs)) { await tab(t); await p.waitForTimeout(300); for (const s of subs) { await sub(s); await p.waitForTimeout(250); } }
    assert(jsErrors.length === before, 'erreurs JS : ' + jsErrors.slice(before).join(' | '));
  });
  await check(31, 'Clavier : les 5 entrées et Moi atteignables au Tab, ouvertes à Entrée ; chaque bouton nommé', async () => {
    const unnamed = await p.evaluate(() => [...document.querySelectorAll('nav button, header button')]
      .filter((b) => !(b.getAttribute('aria-label') || b.textContent || '').trim()).length);
    assert(unnamed === 0, `${unnamed} bouton(s) sans nom accessible`);
    const reach = async (re) => {
      await p.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
      for (let i = 0; i < 250; i++) {
        await p.keyboard.press('Tab');
        const name = await p.evaluate(() => { const a = document.activeElement; return a ? (a.getAttribute('aria-label') || a.textContent || '').trim() : ''; });
        if (re.test(name)) { await p.keyboard.press('Enter'); await p.waitForTimeout(250); return true; }
      }
      return false;
    };
    for (const [re, label] of [[/^Journal$/, 'Journal'], [/^Plan$/, 'Plan'], [/^Carte$/, 'Carte'], [/^Aujourd’hui$/, 'Aujourd’hui']]) {
      assert(await reach(re), `${label} inatteignable au clavier`);
      const cur = await p.locator('nav button[aria-current="page"]').first().innerText();
      assert(cur.includes(label), `Entrée sur ${label} n’a pas ouvert l’onglet (actif : ${cur})`);
    }
    assert(await reach(/^Moi/), 'Moi inatteignable au clavier');
    assert(await p.getByRole('group', { name: 'Moi', exact: true }).count() === 1, 'Entrée sur Moi n’a pas ouvert le profil');
    await tab('Accueil');
  });
  await check(32, 'Recherche globale : une sortie trouvée par son nom ouvre sa fiche', async () => {
    await tab('Accueil');
    await p.getByRole('button', { name: /^Rechercher/ }).click();
    await p.getByRole('textbox', { name: /Rechercher/ }).fill('boucle'); await p.waitForTimeout(200);
    await p.getByRole('dialog', { name: 'Rechercher' }).getByRole('button', { name: /Boucle Crêtes/ }).click(); await p.waitForTimeout(500);
    assert(await p.locator('nav button[aria-current="page"]', { hasText: 'Journal' }).count() === 1, 'le Journal n’est pas ouvert');
    assert((await text()).includes('Boucle Crêtes'), 'fiche de la sortie absente');
    await tab('Accueil');
  });
  await check(10, 'Agenda : valider une séance', async () => {
    await tab('Accueil'); await p.getByRole('button', { name: 'Voir le détail' }).click();
    await p.getByRole('button', { name: /Valider la séance/ }).first().click(); await p.waitForTimeout(200);
    await p.getByRole('button', { name: 'Trop dure' }).first().click(); await p.waitForTimeout(300);
    assert(/Noté\.|Proposition du coach/.test(await text()), 'avis non pris en compte');
  });
  await check(8, 'Générateur de plan multi-semaines', async () => {
    const planned = async () => Number(/Séances planifiées \((\d+)\)/.exec(await text())?.[1]);
    await tab('Plan'); await sub('Agenda');
    const before = await planned();
    await sub('Programme');
    await p.locator('form button[type=submit]').first().click(); await p.waitForTimeout(600);
    await p.getByRole('button', { name: 'Valider le plan' }).click(); await p.waitForTimeout(400);
    await sub('Agenda'); await p.waitForTimeout(300);
    const after = await planned();
    assert(after > before && await p.locator('section[aria-label="À venir"] li').count() > 0, `séances planifiées : ${before} puis ${after}`);
  });
  await check(9, 'Séances types → ajout au lendemain', async () => {
    await sub('Séances types'); await p.waitForTimeout(300);
    await p.locator('main details summary').nth(1).click(); await p.waitForTimeout(300); // la première séance, après les calculs de VMA
    const btns = p.getByRole('button', { name: /demain|Ajouter/i });
    assert(await btns.count() > 0, 'aucun bouton d’ajout'); await btns.first().click();
  });
  await check(11, 'Coach adaptatif à règles + styles', async () => {
    await tab('Coach'); await sub('Coach IA');
    assert((await p.locator('select').filter({ hasText: /Analytique|Bienveillant/ }).count()) > 0, 'sélecteur de style absent');
  });
  await check(13, 'Charge & stats en mots simples', async () => {
    await tab('Activités'); await sub('Statistiques'); await p.waitForTimeout(300);
    assert(/Forme de fond|Trop tôt pour juger/i.test(await text()), 'indicateurs absents');
  });
  await check(32, 'Petit écran et texte du téléphone agrandi (130 %) : onglets entiers, aucune page plus large que l’écran', async () => {
    const m = await (await browser.newContext({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true, locale: 'fr-FR' })).newPage();
    await m.goto(URL_APP); await m.getByText(/Explorer le Mode Démo/).click(); await m.waitForTimeout(800);
    await m.addStyleTag({ content: 'html{-webkit-text-size-adjust:130%!important;text-size-adjust:130%!important}' });
    const go = async (open, where) => {
      await m.locator(open).first().dispatchEvent('click'); await m.waitForTimeout(300);
      for (let i = 0; i < Math.max(1, await m.locator('main [role=group]').first().locator('.seg-tab').count().catch(() => 1)); i++) {
        const t = m.locator('main [role=group]').first().locator('.seg-tab').nth(i); if (await t.count()) { await t.dispatchEvent('click'); await m.waitForTimeout(250); }
        // 320 en dur : sur mobile, une page trop large agrandit aussi innerWidth
        const bad = await m.evaluate(() => [document.documentElement.scrollWidth > 321 && 'page trop large', ...[...document.querySelectorAll('.seg-tab, [data-bottom-nav] button')].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > 321).map((b) => b.innerText)].filter(Boolean));
        assert(!bad.length, `${where}, onglet ${i + 1} : ${bad.join(', ')}`);
      }
    };
    await go('nav button:nth-of-type(1)', 'Aujourd’hui'); await go('nav button:has-text("Plan")', 'Plan'); await go('nav button:has-text("Journal")', 'Journal'); await go('header button[aria-label^="Moi"]', 'Moi');
    await m.context().close();
  });
  await check(14, 'Bien-être : enregistrer l’état du jour', async () => {
    await tab('Coach'); await sub('Bien-être'); await p.locator('fieldset', { hasText: 'Stress' }).getByRole('button', { name: '2', exact: true }).click(); await p.getByRole('button', { name: /Enregistrer mon état du jour/ }).click(); await p.waitForTimeout(300);
  });
  await check(15, 'Défis : créer un défi', async () => {
    await tab('Profil'); await sub('Défis');
    const title = p.locator('input[type=text]').first(); await title.fill('Défi test NR');
    await p.getByRole('button', { name: /Créer le défi/ }).click(); await p.waitForTimeout(300);
    assert((await text()).includes('Défi test NR'), 'défi non affiché');
  });
  await check(16, 'Sauvegarde JSON (export)', async () => {
    await sub('Paramètres');
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.getByRole('button', { name: /Export/i }).first().click()]);
    assert(/^altyo-backup-.*\.json$/.test(dl.suggestedFilename()), 'nom de fichier incorrect : ' + dl.suggestedFilename());
    backupPath = await dl.path();
  });
  await check(19, 'Montres : état réel des connexions, aide d’export par marque', async () => {
    await sub('Montres');
    const t = await text(); for (const s of ['Strava', 'Garmin', 'Health Connect']) assert(t.includes(s), `${s} absent`);
    assert(!/^Connecté$/m.test(t), 'une connexion est annoncée sans avoir été faite');
    await p.getByLabel('D’où vient-il ?').selectOption({ label: 'Polar' }); assert((await text()).includes('Dans Polar Flow'), 'aide Polar absente');
  });
  await check('19b', 'Guide « montre → Strava » (réception automatique)', async () => {
    await p.getByText('Recevoir automatiquement les séances de ta montre').click();
    assert((await text()).includes('applications ou comptes partenaires'), 'guide non déplié');
  });
  await check('19c', 'Carte Strava sans clé : message clair + import de fichier', async () => {
    const t = await text();
    assert(t.includes('Connexion Strava indisponible'), 'message absent');
    assert(await p.getByRole('button', { name: 'Choisir des fichiers', exact: true }).count() === 1, 'bouton d’import absent');
  });
  await check(17, 'Carte 2D/3D : tuiles demandées (rendu non bloqué)', async () => {
    tileHosts.clear(); await tab('Activités'); await sub('Historique');
    await p.getByRole('button', { name: /^Replay 3D/ }).first().click(); await p.waitForTimeout(4000);
    assert(tileHosts.size > 0, 'aucune tuile demandée (rendu bloqué)');
  });
  await check('17b', 'Replay : vitesses ×50 et ×200', async () => {
    await p.getByRole('button', { name: '×200', exact: true }).click();
    await p.getByRole('button', { name: '×50', exact: true }).click();
    assert((await p.getByRole('button', { name: '×50', exact: true }).getAttribute('aria-pressed')) === 'true', '×50 non sélectionné');
  });
  await check(18, 'Fonds de carte (6 choix en France)', async () => {
    await p.getByRole('button', { name: /^Couches/ }).first().click(); await p.waitForTimeout(300);
    const group = p.getByRole('group', { name: 'Fond de carte' });
    for (const l of ['Plan', 'Photo', 'Plan clair', 'Plan classique', 'État-major 1820-66', 'Photos 1950-65']) assert(await group.getByRole('button', { name: l, exact: true }).count() === 1, `${l} absent`);
  });

  await check(20, 'Records & Bilan (prévu vs réalisé, records)', async () => {
    await p.keyboard.press('Escape');
    await tab('Activités'); await sub('Progrès'); await sub('8 semaines'); await p.waitForTimeout(400);
    const t = await text();
    for (const s of ['Prévu et réalisé', 'Records de tous les temps']) assert(t.includes(s), `« ${s} » absent`);
    assert(await p.getByRole('button', { name: /^Semaine du/ }).count() === 8, '8 semaines attendues');
    await p.screenshot({ path: path.join(require('os').tmpdir(), 'altyo-records.png'), fullPage: true });
  });

  // ---------- Compte local (persistance, imports) ----------
  await check(2, 'Compte local hors-ligne : création', async () => {
    await tab('Profil'); await sub('Paramètres');
    await p.getByRole('button', { name: /Déconnexion|Se déconnecter/ }).first().click(); await p.waitForTimeout(500);
    await p.getByRole('button', { name: 'Créer un compte', exact: true }).click();
    await p.locator('input[type=text]').first().fill('Testeur NR');
    await p.locator('input[type=email]').fill('nr@test.local');
    await p.locator('input[type=password]').fill('1234');
    await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
    assert((await text()).includes('Tes données, ton accord'), 'écran de consentement absent');
    await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
    assert(!(await text()).includes('Mode Démo'), 'toujours en mode démo');
    // Premier lancement : questions facultatives (âge, heures par semaine), à passer
    assert((await text()).includes('Faisons connaissance'), 'écran « Faisons connaissance » absent');
    await p.getByRole('button', { name: 'Passer', exact: true }).click(); await p.waitForTimeout(400);
    assert(await p.locator('nav').count() > 0, 'appli non ouverte après « Passer »');
  });
  await check('2b', 'RGPD : refus → retour connexion ; mauvais mot de passe refusé ; accord demandé une seule fois', async () => {
    await tab('Profil'); await sub('Paramètres');
    await p.getByRole('button', { name: /Déconnexion|Se déconnecter/ }).first().click(); await p.waitForTimeout(500);
    await p.locator('input[type=email]').fill('nr@test.local'); await p.locator('input[type=password]').fill('0000');
    await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
    assert((await text()).includes('Mot de passe incorrect'), 'mauvais mot de passe accepté');
    await p.locator('input[type=password]').fill('1234'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
    assert(!(await text()).includes('Tes données, ton accord'), 'accord redemandé alors qu’il est déjà donné');
    assert(await p.locator('nav').count() > 0, 'appli non ouverte après connexion');
    const stored = await p.evaluate(() => localStorage.getItem('altyo_v4_local_profiles'));
    assert(!stored.includes('"1234"'), 'mot de passe stocké en clair');
    await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('altyo_consent_')).forEach((k) => localStorage.removeItem(k)));
    await p.reload(); await p.waitForTimeout(1000);
    assert((await text()).includes('Tes données, ton accord'), 'pas d’écran d’accord sans consentement enregistré');
    assert(await p.getByRole('button', { name: 'Accepter et continuer' }).isDisabled(), 'accord possible sans cocher');
    await p.getByRole('button', { name: 'Refuser', exact: true }).click(); await p.waitForTimeout(600);
    assert((await text()).includes('Créer un compte'), 'refus : pas de retour à l’écran de connexion');
    await p.locator('input[type=email]').fill('nr@test.local'); await p.locator('input[type=password]').fill('1234');
    await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
    await p.locator('input[type=checkbox]').check(); await p.getByRole('button', { name: 'Accepter et continuer' }).click(); await p.waitForTimeout(800);
    assert((await text()).includes('Sortie non-régression') || (await p.locator('nav').count()) > 0, 'appli non ouverte après accord');
  });
  await check('2c', 'Politique de confidentialité publiée (page web autonome)', async () => {
    const r = await p.request.get(URL_APP + '/confidentialite.html');
    assert(r.status() === 200, 'HTTP ' + r.status());
    const html = await r.text();
    for (const s of ['Politique de confidentialité d', 'Supprimer mon compte et mes données', 'CNIL']) assert(html.includes(s), `« ${s} » absent`);
  });
  await check(6, 'Import GPX (splits, D+, empreinte)', async () => {
    await p.locator('input[type=file][accept*="gpx"]').first().setInputFiles(path.join(__dirname, 'fixtures/sortie-test.gpx')); await p.waitForTimeout(800);
    await tab('Activités'); await sub('Historique'); await p.waitForTimeout(300);
    assert((await text()).includes('Sortie non-régression'), 'activité importée absente');
  });
  await check('6b', 'Import GPX : doublon refusé', async () => {
    await p.locator('input[type=file][accept*="gpx"]').first().setInputFiles(path.join(__dirname, 'fixtures/sortie-test.gpx')); await p.waitForTimeout(800);
    const n = (await text()).split('Sortie non-régression').length - 1;
    assert(n <= 2, `activité affichée ${n} fois`); // titre + éventuel tableau des splits
  });
  await check('6c', 'Import FIT + données de la montre (kcal, effet d’entraînement)', async () => {
    await p.locator('input[type=file][accept*="gpx"]').first().setInputFiles(path.join(__dirname, 'fixtures/sortie-test.fit')); await p.waitForTimeout(1500);
    assert(!(await text()).includes('illisible'), 'fichier FIT signalé illisible');
    await tab('Activités'); await sub('Historique'); await p.waitForTimeout(300);
    assert((await text()).includes('sortie-test'), 'activité FIT absente du journal');
    // Depuis la refonte, les données de la montre sont dans la fiche de l'activité, plus dans la liste
    await p.locator('[role=button]', { hasText: 'sortie-test' }).first().click(); await p.waitForTimeout(300);
    await p.locator('summary', { hasText: 'Statistiques de la montre' }).click(); // repliées depuis le 25/12/2026
    const t = await text();
    assert(t.includes('321 kcal') && /Effet d’entraînement aérobie\s+3,4/.test(t), 'données de la montre non affichées dans la fiche');
  });
  await check('6d', 'Import de l’export complet (.zip imbriqué) : séance ajoutée, doublon reconnu', async () => {
    const { zipSync } = require('fflate'); const { makeFit } = await import('./fixtures/make-fit.mjs');
    const inner = zipSync({ 'compte_101.fit': makeFit({ start: new Date('2025-06-01T07:00:00Z') }), 'compte_102.gpx': fs.readFileSync(path.join(__dirname, 'fixtures/sortie-test.gpx')) });
    const zip = path.join(os.tmpdir(), 'altyo-export-test.zip');
    fs.writeFileSync(zip, zipSync({ 'DI_CONNECT/DI-Connect-Uploaded-Files/UploadedFiles_0-_Part1.zip': [inner, { level: 0 }] }));
    await tab('Profil'); await sub('Montres');
    await p.locator('input[type=file][accept*="zip"]').first().setInputFiles(zip); await p.waitForTimeout(1500);
    assert((await text()).includes('Export importé : 1 séance ajoutée, 1 déjà présente'), 'bilan d’import absent ou faux');
    await tab('Activités'); await sub('Historique'); await p.waitForTimeout(300);
    assert((await text()).includes('Trail & Ultra-trail du 01/06/2025'), 'séance de l’export absente du journal');
  });
  await check(7, 'Saisie manuelle d’activité', async () => {
    await tab('Carte'); await p.getByRole('button', { name: /^Ajouter :/ }).click();
    await p.getByRole('button', { name: 'Ajouter une séance manuelle' }).click(); await p.waitForTimeout(300);
    await p.getByPlaceholder(/Footing endurance/).fill('Manuelle NR');
    await p.getByRole('button', { name: 'Enregistrer', exact: true }).click(); await p.waitForTimeout(400);
    await tab('Activités'); await sub('Historique'); await p.waitForTimeout(300);
    assert((await text()).includes('Manuelle NR'), 'activité manuelle absente');
  });
  await check(3, 'Persistance locale après rechargement', async () => {
    await p.reload(); await p.waitForTimeout(1200);
    await tab('Activités'); await p.waitForTimeout(300);
    const t = await text(); assert(t.includes('Sortie non-régression') && t.includes('Manuelle NR'), 'données perdues au rechargement');
  });
  await check('16b', 'Sauvegarde JSON (restauration)', async () => {
    assert(backupPath, 'pas de sauvegarde exportée');
    await tab('Profil'); await sub('Paramètres');
    await p.locator('input[type=file][accept=".json"]').setInputFiles(backupPath); await p.waitForTimeout(600);
    assert((await text()).includes('Sauvegarde restaurée'), 'message de restauration absent');
    await tab('Activités'); await sub('Historique'); await p.waitForTimeout(300);
    assert(!(await text()).includes('Manuelle NR'), 'activités locales non remplacées par la sauvegarde');
  });
  await check(22, 'RGPD : suppression du compte et de toutes ses données', async () => {
    await tab('Profil'); await sub('Paramètres');
    await p.getByRole('button', { name: /Supprimer mon compte et mes données/ }).click(); await p.waitForTimeout(300);
    const go = p.getByRole('button', { name: 'Supprimer définitivement' });
    assert(await go.isDisabled(), 'suppression possible sans confirmation');
    await p.getByRole('dialog').locator('input[type=text]').fill('SUPPRIMER'); await go.click(); await p.waitForTimeout(1500);
    assert((await text()).includes('Créer un compte'), 'pas de retour à l’écran de connexion');
    const left = await p.evaluate(() => new Promise((res) => {
      const ls = Object.keys(localStorage).filter((k) => k.includes('nr_test_local') || (k === 'altyo_v4_local_profiles' && localStorage.getItem(k).includes('nr@test.local')));
      const r = indexedDB.open('altyo'); r.onsuccess = () => { const g = r.result.transaction('workspaces').objectStore('workspaces').getAllKeys(); g.onsuccess = () => res([...ls, ...g.result.filter((k) => String(k).includes('nr_test_local'))]); };
    }));
    assert(left.length === 0, 'données restantes : ' + left.join(', '));
    await p.locator('input[type=email]').fill('nr@test.local'); await p.locator('input[type=password]').fill('1234');
    await p.locator('form button[type=submit]').click(); await p.waitForTimeout(800);
    assert((await text()).includes('Aucun profil local trouvé'), 'le compte supprimé permet encore de se connecter');
  });
  await check(12, 'Aucune erreur JS sur tout le parcours', async () => assert(jsErrors.length === 0, jsErrors.join(' | ')));

  await browser.close();
  results.sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]) || String(a[0]).localeCompare(String(b[0])));
  console.log('\n| # | Fonction | Résultat |\n|---|---|---|');
  for (const [id, n, r] of results) console.log(`| ${id} | ${n} | ${r} |`);
  const ko = results.filter(r => !r[2].startsWith('✅')).length;
  console.log(`\n${results.length - ko}/${results.length} réussis`);
  process.exit(ko ? 1 : 0);
})();
