import type { ReactNode } from 'react';
import { formatNumber } from '../../lib/format';

// Éléments de dessin communs aux présentations des templates v6. Les couleurs viennent du thème ; les textes font 12 px au moins.
export const ACC = 'rgb(var(--sky-500))', TXT = 'rgb(var(--slate-50))', MUT = 'rgb(var(--slate-500))', LINE = 'rgb(var(--slate-700))', BG = 'rgb(var(--slate-950))';
export const TRACE = 'rgb(var(--trace, var(--sky-500)))';
export const card = 'rounded-2xl bg-slate-900 border border-slate-800 p-4';
export const mainBtn = 'min-h-[52px] px-5 rounded-xl bg-sky-500 text-slate-950 text-base font-bold';
export const ghostBtn = 'min-h-[52px] px-5 rounded-xl border border-slate-600 text-slate-100 text-base font-semibold';

/** Courbe passant par les points, sans dépasser entre deux. */
export function smooth(p: [number, number][]): string {
  return p.reduce((d, [x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const [px, py] = p[i - 1], m = (py + y) / 2;
    return `${d}C${px} ${m} ${x} ${m} ${x} ${y}`;
  }, '');
}

export const Stat = ({ v, l }: { v: ReactNode; l: string }) => (
  <div className="min-w-0"><div className="font-display text-xl font-bold leading-tight tabular-nums">{v}</div><div className="text-xs text-slate-400">{l}</div></div>
);
export const Titre = ({ children, note }: { children: ReactNode; note?: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3"><h3 className="text-lg font-bold leading-tight">{children}</h3>{note && <span className="text-xs text-slate-400 text-right">{note}</span>}</div>
);

/** Graduations rondes : 0, pas, 2 × pas… jusqu'au-dessus du maximum. */
export function ticks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw)!;
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => +(i * step).toFixed(6));
}

const W = 360, L = 38;
function Grille({ t, h, top, unit }: { t: number[]; h: number; top: number; unit: string }) {
  return <>{t.map((v) => { const y = top + h - (v / t[t.length - 1]) * h; return <g key={v}><path d={`M${L} ${y}H${W}`} stroke={LINE} strokeWidth="1" /><text x={L - 6} y={y + 4} fontSize="12" textAnchor="end" fill={MUT}>{formatNumber(v, 1)}{unit}</text></g>; })}</>;
}

export interface Bar { label: string; v: number; plan?: number; on?: boolean }
/** Histogramme à axe gradué ; le prévu est en pointillé, la barre `on` ressort. */
export function Barres({ data, unit = '', label, mean, h = 130 }: { data: Bar[]; unit?: string; label: string; mean?: number; h?: number }) {
  const t = ticks(Math.max(...data.map((d) => Math.max(d.v, d.plan ?? 0)), mean ?? 0)), max = t[t.length - 1], w = (W - L) / data.length, top = 8;
  const y = (v: number) => (v / max) * h, every = Math.ceil(data.length / 12);
  return (
    <svg viewBox={`0 0 ${W} ${h + 32}`} className="w-full h-auto" role="img" aria-label={label}>
      <Grille t={t} h={h} top={top} unit={unit} />
      {data.map((d, i) => {
        const x = L + i * w + w * 0.18, bw = w * 0.64;
        return (
          <g key={i}>
            {!!d.plan && <rect x={x - 1.5} y={top + h - y(d.plan)} width={bw + 3} height={y(d.plan)} rx="3" fill="none" stroke={MUT} strokeDasharray="3 3" />}
            <rect x={x} y={top + h - y(d.v)} width={bw} height={y(d.v)} rx="3" fill={ACC} opacity={d.on ? 1 : 0.55} />
            {i % every === 0 && <text x={x + bw / 2} y={h + 26} fontSize="12" textAnchor="middle" fill={d.on ? TXT : MUT} fontWeight={d.on ? 700 : 400}>{d.label}</text>}
          </g>
        );
      })}
      {mean !== undefined && mean > 0 && <path d={`M${L} ${top + h - y(mean)}H${W}`} stroke={TXT} strokeWidth="1.5" strokeDasharray="5 4" />}
    </svg>
  );
}

export interface Serie { v: number[]; color: string; dash?: boolean; fill?: boolean }
/** Courbes sur une même échelle. `min` : bas de l'échelle, quand partir de zéro écraserait la courbe. */
export function Courbes({ series, labels, unit = '', label, h = 110, min = 0, fmt }: { series: Serie[]; labels: string[]; unit?: string; label: string; h?: number; min?: number; fmt?: (v: number) => string }) {
  const n = Math.max(...series.map((s) => s.v.length)), hi = Math.max(...series.flatMap((s) => s.v)), t = ticks(Math.max(hi - min, 1e-6)), max = t[t.length - 1], top = 8;
  const x = (i: number) => L + 6 + (n > 1 ? (i / (n - 1)) * (W - L - 14) : 0), y = (v: number) => top + h - ((v - min) / max) * h;
  return (
    <svg viewBox={`0 0 ${W} ${h + 32}`} className="w-full h-auto" role="img" aria-label={label}>
      {t.map((v) => <g key={v}><path d={`M${L} ${y(v + min)}H${W}`} stroke={LINE} /><text x={L - 6} y={y(v + min) + 4} fontSize="12" textAnchor="end" fill={MUT}>{fmt ? fmt(v + min) : formatNumber(v + min, 1)}{unit}</text></g>)}
      {series.map((s, k) => {
        const d = s.v.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
        return <g key={k}>{s.fill && s.v.length > 1 && <path d={`${d}V${top + h}H${x(0)}Z`} fill={s.color} opacity="0.18" />}<path d={d} fill="none" stroke={s.color} strokeWidth="2.2" strokeLinejoin="round" strokeDasharray={s.dash ? '5 4' : undefined} />{!s.dash && s.v.length > 0 && <circle cx={x(s.v.length - 1)} cy={y(s.v[s.v.length - 1])} r="4" fill={s.color} stroke={BG} strokeWidth="2" />}</g>;
      })}
      {labels.map((l, i) => l && <text key={i} x={x(i)} y={h + 26} fontSize="12" textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} fill={MUT}>{l}</text>)}
    </svg>
  );
}

export function Tableau({ head, rows, foot }: { head: string[]; rows: ReactNode[][]; foot?: ReactNode[] }) {
  const al = (i: number) => (i ? 'text-right' : 'text-left');
  return (
    <table className="w-full text-sm tabular-nums">
      <thead><tr>{head.map((h, i) => <th key={i} scope="col" className={`py-2 text-xs font-normal text-slate-400 ${al(i)}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, k) => <tr key={k} className="border-t border-slate-800">{r.map((c, i) => <td key={i} className={`py-2.5 ${al(i)} ${i === 1 ? 'font-semibold' : ''}`}>{c}</td>)}</tr>)}</tbody>
      {foot && <tfoot><tr className="border-t border-slate-600 font-semibold">{foot.map((c, i) => <td key={i} className={`py-2.5 ${al(i)}`}>{c}</td>)}</tr></tfoot>}
    </table>
  );
}

export const Legende = ({ items }: { items: { color: string; text: string; dash?: boolean }[] }) => (
  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">{items.map((i) => <li key={i.text} className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block w-3.5 h-0 border-t-[3px]" style={{ borderColor: i.color, borderStyle: i.dash ? 'dashed' : 'solid' }} />{i.text}</li>)}</ul>
);

/** Barre horizontale 0 à 100 %. */
export const Jauge = ({ pct, color = ACC }: { pct: number; color?: string }) => (
  <span aria-hidden="true" className="block h-2 rounded-full bg-slate-700 overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} /></span>
);

/** Le reste de l'écran d'origine, à portée de main : aucune fonction ne disparaît avec une nouvelle présentation. */
export function Reste({ titre, open, onToggle, children }: { titre: string; open: boolean; onToggle: (open: boolean) => void; children: () => ReactNode }) {
  return (
    <div className="space-y-4">
      <button type="button" aria-expanded={open} onClick={() => onToggle(!open)} className="w-full min-h-[52px] rounded-xl border border-slate-700 text-sm font-semibold text-slate-200">{open ? 'Masquer' : titre}</button>
      {open && children()}
    </div>
  );
}
