// Filigrane topographique décoratif : relief SYNTHÉTIQUE (bruit fBm) + courbes de niveau (marching squares).
// Ce n'est pas une carte : aucune altitude n'est affichée et rien ne doit le présenter comme un relief réel.
// Porté depuis l'atelier « filigranes d'auteur » ; module pur, exécuté dans topo.worker.ts.

export type TopoStyle = 'origine';
export interface TopoParams { style: TopoStyle; seed: number; opacity: number; levels: number; roughness: number; stroke: string; stroke2: string }

const W = 640, H = 360, COLS = 46, ROWS = 28;

function hash2(x: number, y: number, seed: number) { const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123; return s - Math.floor(s); }
function noise(x: number, y: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, seed: number, oct = 4) {
  let val = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { val += amp * (noise(x * f, y * f, seed + i * 13.7) * 2 - 1); f *= 2.04; amp *= 0.5; }
  return val;
}
function elevation(nx: number, ny: number, seed: number, r: number) {
  const wx = nx + r * 0.22 * fbm(nx * 2.4, ny * 2.4, seed + 5, 3), wy = ny + r * 0.22 * fbm(nx * 2.4 + 4.1, ny * 2.4 - 2.3, seed + 9, 3);
  const massif = Math.exp(-(((wx - 0.62) ** 2) / 0.14 + ((wy - 0.36) ** 2) / 0.11)) * 0.85 + 0.52 * Math.exp(-(((wx - 0.34) ** 2) / 0.09 + ((wy - 0.55) ** 2) / 0.14));
  return massif + fbm(nx * 4.2, ny * 4.2, seed, 4) * (0.28 + r * 0.42) + (1 - Math.abs(fbm(nx * 6.5, ny * 6.5, seed + 19, 3))) * r * 0.18;
}

/** Courbes de niveau : chemins SVG des courbes fines et maîtresses (une sur cinq). */
export function contours(seed: number, levels: number, roughness: number) {
  const dx = W / (COLS - 1), dy = H / (ROWS - 1), g: number[][] = [];
  let lo = Infinity, hi = -Infinity;
  for (let r = 0; r < ROWS; r++) { g.push([]); for (let c = 0; c < COLS; c++) { const v = elevation(c / (COLS - 1), r / (ROWS - 1), seed, roughness); g[r].push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); } }
  const t = (a: number, b: number, l: number) => (Math.abs(b - a) < 1e-6 ? 0.5 : Math.max(0, Math.min(1, (l - a) / (b - a))));
  const p = (q: number[]) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`;
  const minor: string[] = [], major: string[] = [];
  for (let i = 1; i < levels; i++) {
    const l = lo + ((hi - lo) * i) / levels, out = i % 5 === 0 ? major : minor;
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) {
      const v0 = g[r][c], v1 = g[r][c + 1], v2 = g[r + 1][c + 1], v3 = g[r + 1][c];
      const st = (v0 >= l ? 8 : 0) | (v1 >= l ? 4 : 0) | (v2 >= l ? 2 : 0) | (v3 >= l ? 1 : 0);
      if (st === 0 || st === 15) continue;
      const x = c * dx, y = r * dy;
      const T = [x + t(v0, v1, l) * dx, y], R = [x + dx, y + t(v1, v2, l) * dy], B = [x + t(v3, v2, l) * dx, y + dy], L = [x, y + t(v0, v3, l) * dy];
      const seg = (a: number[], b: number[]) => out.push(`M${p(a)}L${p(b)}`);
      switch (st) {
        case 1: case 14: seg(L, B); break; case 2: case 13: seg(B, R); break; case 3: case 12: seg(L, R); break;
        case 4: case 11: seg(T, R); break; case 6: case 9: seg(T, B); break; case 7: case 8: seg(L, T); break;
        case 5: seg(L, T); seg(B, R); break; case 10: seg(L, B); seg(T, R); break;
      }
    }
  }
  return { minor: minor.join(''), major: major.join('') };
}

/** « Origine » = styles A + B choisis par Loïc : traits fins (B) et courbes maîtresses doublées (A), sans cote d'altitude. */
export function topoSvg(pr: TopoParams): string {
  const { minor, major } = contours(pr.seed, pr.levels, pr.roughness), op = pr.opacity;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><g fill="none" stroke-linecap="round">`
    + `<path d="${minor}" stroke="${pr.stroke}" stroke-width="0.6" opacity="${(op * 0.75).toFixed(2)}"/>`
    + `<path d="${major}" stroke="${pr.stroke2}" stroke-width="2.2" opacity="${(op * 0.9).toFixed(2)}"/>`
    + `<path d="${major}" stroke="${pr.stroke}" stroke-width="0.9" opacity="${Math.min(0.95, op * 1.6).toFixed(2)}"/></g></svg>`;
}

/** Clé de cache imposée par le cahier des charges : (secteur, thème, opacité, équidistance, érosion). */
export const topoKey = (sector: string, theme: string, pr: TopoParams) => [sector, theme, pr.opacity, pr.levels, pr.roughness].join('|');
