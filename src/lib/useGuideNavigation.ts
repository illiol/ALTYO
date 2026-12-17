import { useEffect, useMemo, useRef, useState } from 'react';
import type { GuideRoute } from './guide';
import { bearingDeg, buildRouteIndex, distM, isOffRoute, locateOnRoute, type RouteFix, type RouteIndex } from './guideNav';
import { watchLocation } from './locationSource';
import type { Fix } from './gpsRecorder';

export interface NavFix extends RouteFix { lat: number; lon: number; accuracy: number | null; heading: number | null; off: boolean; alt?: number | null; time?: number }

const HEADING_MIN_M = 8;      // cap calculé seulement après un vrai déplacement : à l'arrêt le GPS « tourne » sur place
const BUZZ_EVERY_MS = 10000;  // tant que vous êtes hors tracé, la vibration se répète

/**
 * Suit la position sur un parcours : avancement, écart au tracé, cap de marche, vibration hors tracé.
 * La position n'est ni enregistrée ni envoyée. Appeler avec `guide = null` ne suit rien.
 */
export function useGuideNavigation(guide: GuideRoute | null, notice: { title: string; message: string }, onFix?: (f: NavFix) => void) {
  const idx = useMemo<RouteIndex | null>(() => (guide ? buildRouteIndex(guide.line) : null), [guide]);
  const [fix, setFix] = useState<NavFix | null>(null);
  const [error, setError] = useState('');
  const onFixRef = useRef(onFix);
  onFixRef.current = onFix;
  const state = useRef<{ along?: number; anchor?: { lat: number; lon: number }; heading: number | null }>({ heading: null });

  useEffect(() => {
    if (!idx) return;
    state.current = { heading: null };
    setFix(null);
    let stop: (() => void) | undefined, cancelled = false;
    watchLocation(
      (f: Fix) => {
        const r = locateOnRoute(idx, f.lat, f.lon, state.current.along);
        if (!r) return;
        const st = state.current;
        st.along = r.alongM;
        if (!st.anchor) st.anchor = { lat: f.lat, lon: f.lon };
        else if (distM(st.anchor.lat, st.anchor.lon, f.lat, f.lon) >= HEADING_MIN_M) {
          st.heading = bearingDeg(st.anchor.lat, st.anchor.lon, f.lat, f.lon);
          st.anchor = { lat: f.lat, lon: f.lon };
        }
        const nf: NavFix = { ...r, lat: f.lat, lon: f.lon, alt: f.alt, time: f.time, accuracy: f.accuracy ?? null, heading: st.heading, off: isOffRoute(r.offRouteM, f.accuracy) };
        setError('');
        setFix(nf);
        onFixRef.current?.(nf);
      },
      (m) => setError(m),
      notice
    ).then((s) => { if (cancelled) s(); else stop = s; });
    return () => { cancelled = true; stop?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  const off = !!fix?.off;
  useEffect(() => {
    if (!off) return;
    const buzz = () => navigator.vibrate?.([300, 120, 300]);
    buzz();
    const t = setInterval(buzz, BUZZ_EVERY_MS);
    return () => clearInterval(t);
  }, [off]);

  return { fix, error, idx };
}
