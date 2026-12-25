import { useRef, type PointerEvent } from 'react';
import { slopeBandColor } from '../lib/mapLayers';
import { formatNumber } from '../lib/format';

interface Props {
  profile: { km: number; ele: number }[]; cursorKm?: number; height?: number; label?: string;
  /** Doigt ou souris posé sur le graphique : distance (km) sous le doigt. Le trait suit sans repasser par React. */
  onScrub?: (km: number) => void;
  /** Colore le tracé selon la pente (mêmes couleurs que les tranches de pente de la carte). */
  slopeColors?: boolean;
}

/** Profil d'altitude d'un parcours ; `cursorKm` marque votre position. */
export function ElevationProfile({ profile, cursorKm, height = 72, label = 'Profil d’altitude du parcours', onScrub, slopeColors }: Props) {
  const scrub = useRef<SVGLineElement>(null);
  if (profile.length < 2) return null;
  if (profile.every((p) => p.ele === 0)) return <p className="text-sm text-slate-400">Pas d’altitude dans cette trace.</p>;
  const W = 400, H = height;
  const maxKm = profile[profile.length - 1].km || 1;
  const eles = profile.map((p) => p.ele), lo = Math.min(...eles), hi = Math.max(...eles), span = Math.max(1, hi - lo);
  const x = (km: number) => (km / maxKm) * W;
  const y = (e: number) => H - 6 - ((e - lo) / span) * (H - 14);
  const pts = profile.map((p) => `${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join(' ');
  const cx = cursorKm !== undefined ? x(Math.min(maxKm, Math.max(0, cursorKm))) : null;
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const km = Math.min(maxKm, Math.max(0, ((e.clientX - r.left) / Math.max(1, r.width)) * maxKm));
    scrub.current?.setAttribute('x1', String(x(km)));
    scrub.current?.setAttribute('x2', String(x(km)));
    scrub.current?.setAttribute('visibility', 'visible');
    onScrub?.(km);
  };
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full rounded-lg bg-slate-950/60" style={{ height, ...(onScrub ? { touchAction: 'none', cursor: 'crosshair' } : {}) }} {...(onScrub ? { onPointerDown: (e: PointerEvent<SVGSVGElement>) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }, onPointerMove: (e: PointerEvent<SVGSVGElement>) => { if (e.buttons || e.pointerType === 'mouse') move(e); } } : {})} role="img" aria-label={`${label} : de ${Math.round(lo)} à ${Math.round(hi)} m sur ${formatNumber(maxKm, 1, 1)} km`}>
        <polygon points={`0,${H} ${pts} ${W},${H}`} fill="rgb(var(--sky-500) / 0.18)" />
        {slopeColors
          ? profile.slice(1).map((p, i) => {
              const a = profile[i], b = profile[Math.min(profile.length - 1, i + 2)], d = (b.km - a.km) * 1000; // pente lissée sur deux segments
              return <line key={i} x1={x(a.km)} y1={y(a.ele)} x2={x(p.km)} y2={y(p.ele)} stroke={slopeBandColor(d > 0 ? ((b.ele - a.ele) / d) * 100 : 0)} strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />;
            })
          : <polyline points={pts} fill="none" stroke="rgb(var(--sky-400))" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
        {onScrub && <line ref={scrub} y1="0" y2={H} stroke="#f472b6" strokeWidth="2" vectorEffect="non-scaling-stroke" visibility="hidden" />}
        {cx !== null && <>
          <rect x="0" y="0" width={cx} height={H} fill="rgba(148,163,184,0.12)" />
          <line x1={cx} y1="0" x2={cx} y2={H} stroke="#f472b6" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </>}
      </svg>
      <figcaption className="flex justify-between text-xs text-slate-300 mt-0.5"><span>{Math.round(lo)} m</span><span>{Math.round(hi)} m</span></figcaption>
    </figure>
  );
}
