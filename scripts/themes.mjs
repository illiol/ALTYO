// Génère les blocs CSS des thèmes à partir de src/themes/*.json (un fichier par thème).
// Usage : node scripts/themes.mjs  → réécrit la section « GÉNÉRÉ » de src/themes.css.
// Le contrôle de contraste (AA texte, 3:1 accent) est fait par src/tests/contraste.test.ts sur le CSS produit.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
const v = (c) => c.join(' ');
/** Luminance relative : au-dessus de 0,18, un texte noir se lit mieux qu'un texte blanc. */
const lum = (c) => c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)).reduce((t, x, i) => t + x * [0.2126, 0.7152, 0.0722][i], 0);
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

/** Rampe d'une teinte : 500 = la couleur, vers le texte en dessous (lisible), vers le fond au-dessus. */
function ramp(name, base, text, bg) {
  const towardText = { 50: 0.85, 100: 0.7, 200: 0.5, 300: 0.3, 400: 0.15 }, towardBg = { 700: 0.35, 800: 0.55, 900: 0.7, 950: 0.85 };
  return STEPS.map((s) => `  --${name}-${s}: ${v(s === 500 ? base : s === 600 ? mix(base, text, 0.1) : s < 500 ? mix(base, text, towardText[s]) : mix(base, bg, towardBg[s]))};`);
}

export function themeCss(id, t) {
  const bg = hex(t.bg), sf = hex(t.surface), tx = hex(t.text), mu = hex(t.muted), ac = hex(t.accent), wa = hex(t.warn);
  const slate = { 50: tx, 100: mix(mu, tx, 0.9), 200: mix(mu, tx, 0.75), 300: mix(mu, tx, 0.55), 400: mix(mu, tx, 0.3), 500: mu,
    600: mix(sf, tx, 0.35), 700: mix(sf, tx, 0.2), 800: mix(sf, tx, 0.1), 900: sf, 950: bg };
  const lines = [`:root[data-theme="${id}"] {`, ...STEPS.map((s) => `  --slate-${s}: ${v(slate[s])};`),
    ...ramp('sky', ac, tx, bg), ...ramp('emerald', ac, tx, bg), ...ramp('amber', wa, tx, bg),
    `  --altyo-accent: ${v(ac)};`, `  --altyo-ok: ${t.light ? '6 95 70' : '16 185 129'};`, `  --altyo-warn: ${v(wa)};`, `  --altyo-danger: ${t.light ? '225 29 72' : '244 63 94'};`,
    ...(t.display ? [`  --altyo-display: ${t.display};`] : []), ...(t.body ? [`  --altyo-body: ${t.body};`] : []),
    ...(t.fond ? [`  --fond: ${v(hex(t.fond))};`] : []), ...(t.trace ? [`  --trace: ${v(hex(t.trace))};`] : []),
    ...(t.chaleur ? [0, 1, 2, 3].map((i) => `  --c${i + 1}: rgb(${mix(...t.chaleur.map(hex), i / 3).join(',')});`) : []),
    ...(t.zones ?? []).flatMap((z, i) => [`  --z${i + 1}: ${z};`, `  --zt${i + 1}: ${lum(hex(z)) > 0.18 ? '#0B0F14' : '#FFFFFF'};`]), '}'];
  if (t.light) lines.push(`:root[data-theme="${id}"] { color-scheme: light; }`);
  if (t.radius) lines.push(`:root[data-theme="${id}"] :is(.rounded-3xl, .rounded-2xl, .rounded-xl) { border-radius: ${t.radius}; }`);
  if (t.italicTitles) lines.push(`:root[data-theme="${id}"] h1, :root[data-theme="${id}"] h2 { font-style: italic; }`);
  for (const r of t.rules ?? []) lines.push(`:root[data-theme="${id}"] ${r}`);
  return lines.join('\n');
}

if (process.argv[1]?.endsWith('themes.mjs')) {
  const dir = 'src/themes', css = 'src/themes.css', START = '/* === GÉNÉRÉ par scripts/themes.mjs : ne pas modifier à la main === */';
  const blocks = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => themeCss(f.slice(0, -5), JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))));
  const cur = readFileSync(css, 'utf8'), keep = cur.includes(START) ? cur.slice(0, cur.indexOf(START)) : cur + '\n';
  writeFileSync(css, `${keep}${START}\n${blocks.join('\n\n')}\n`);
  console.log(`${blocks.length} thèmes générés dans ${css}`);
}
