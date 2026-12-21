// Filigrane topographique décoratif : relief SYNTHÉTIQUE (bruit fBm) + courbes de niveau (marching squares).
// Ce n'est pas une carte : aucune altitude n'est affichée et rien ne doit le présenter comme un relief réel.
// Porté depuis l'atelier « filigranes d'auteur » ; module pur, exécuté dans topo.worker.ts.

export type TopoStyle = 'origine' | 'fin' | 'balisage' | 'grave' | 'hachures';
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

/** Hachures façon carte d'état-major : traits courts dans le sens de la pente, plus longs et plus serrés là où c'est raide. */
export function hachures(seed: number, roughness: number) {
  const n = 120, m = 68, e = 0.004, out: string[] = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const nx = (i + 0.5 + (hash2(i, j, 3) - 0.5) * 0.6) / n, ny = (j + 0.5 + (hash2(i, j, 7) - 0.5) * 0.6) / m;
    const gx = (elevation(nx + e, ny, seed, roughness) - elevation(nx - e, ny, seed, roughness)) / (2 * e);
    const gy = (elevation(nx, ny + e, seed, roughness) - elevation(nx, ny - e, seed, roughness)) / (2 * e), g = Math.hypot(gx, gy);
    if (g < 1.1 || hash2(i, j, 11) > Math.min(1, (g - 1.1) / 2.2)) continue;
    const L = Math.min(7, 1.5 + g * 1.1), ux = (gx / g) * L / 2, uy = (gy / g) * L / 2, x = nx * W, y = ny * H;
    out.push(`M${(x - ux).toFixed(1)},${(y - uy).toFixed(1)}L${(x + ux).toFixed(1)},${(y + uy).toFixed(1)}`);
  }
  return out.join('');
}

/** Dessin par thème. Aucune cote d'altitude : relief inventé. « origine » = styles A + B choisis par Loïc. */
export function topoSvg(pr: TopoParams): string {
  const { minor, major } = contours(pr.seed, pr.levels, pr.roughness), op = pr.opacity;
  const path = (d: string, c: string, w: number, o: number, extra = '') => `<path d="${d}" stroke="${c}" stroke-width="${w}" opacity="${Math.min(0.95, o).toFixed(2)}"${extra}/>`;
  const body = {
    origine: () => path(minor, pr.stroke, 0.6, op * 0.75) + path(major, pr.stroke2, 2.2, op * 0.9) + path(major, pr.stroke, 0.9, op * 1.6),
    fin: () => path(minor, pr.stroke, 0.6, op * 0.8) + path(major, pr.stroke2, 1.3, op * 1.4),
    balisage: () => path(minor, pr.stroke, 0.5, op * 0.7) + path(major, pr.stroke2, 1.6, op * 1.6),
    grave: () => path(minor, pr.stroke, 0.6, op * 0.6) + path(major, pr.stroke2, 1.3, op * 1.5, ' transform="translate(2,2)"') + path(major, pr.stroke, 1, op * 1.3),
    hachures: () => path(hachures(pr.seed, pr.roughness), pr.stroke, 0.7, op * 1.3) + path(major, pr.stroke2, 0.8, op),
  }[pr.style]();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><g fill="none" stroke-linecap="round">${body}</g></svg>`;
}

/** Clé de cache imposée par le cahier des charges : (secteur, thème, opacité, équidistance, érosion). */
export const topoKey = (sector: string, theme: string, pr: TopoParams) => [sector, theme, pr.opacity, pr.levels, pr.roughness].join('|');
