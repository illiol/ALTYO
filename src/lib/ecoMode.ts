// Mode économe et dégradation contrôlée du relief 3D (CDC M6-11, M7-06) : la carte bascule à plat quand l'appareil ne suit plus.
// Les décisions sont pures et testées ; seuls useEcoGuard et la batterie touchent au navigateur.
import { useEffect, useRef } from 'react';
import type maplibregl from 'maplibre-gl';

export type EcoPref = 'auto' | 'on' | 'off';
const KEY = 'altyo.eco.v1';
export const loadEco = (): EcoPref => { try { const v = localStorage.getItem(KEY); return v === 'on' || v === 'off' ? v : 'auto'; } catch { return 'auto'; } };
export const saveEco = (p: EcoPref) => { try { localStorage.setItem(KEY, p); } catch { /* non conservé */ } };

export const FPS_MIN = 15;          // en dessous, la carte est jugée trop lente pour le relief
export const BATTERY_LOW = 0.2;
export const MEMORY_LOW_GB = 2;     // navigator.deviceMemory (arrondi par le navigateur ; absent sur iOS/Firefox)
const FRAMES_NEEDED = 20;
const IDLE_GAP_MS = 400;            // un écart plus long = la carte était au repos, pas lente

/** Images par seconde pendant les mouvements : moyenne des intervalles entre rendus, repos exclu ; null si trop peu de mesures. */
export function fpsFromStamps(stamps: number[]): number | null {
  const gaps: number[] = [];
  for (let i = 1; i < stamps.length; i++) { const g = stamps[i] - stamps[i - 1]; if (g > 0 && g <= IDLE_GAP_MS) gaps.push(g); }
  if (gaps.length < FRAMES_NEEDED) return null;
  return Math.round(1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
}

export interface EcoInputs { pref: EcoPref; fps: number | null; battery: { level: number; charging: boolean } | null; memoryGb: number | null; grace?: boolean }

/** Raison de passer à plat, ou null. `grace` : l'utilisateur vient de remettre le 3D, seul le mode « économe » choisi l'emporte. */
export function ecoDecision(i: EcoInputs): string | null {
  if (i.pref === 'off') return null;
  if (i.pref === 'on') return 'Mode économe activé : carte à plat. Change-le dans « Couches ».';
  if (i.grace) return null;
  if (i.battery && !i.battery.charging && i.battery.level <= BATTERY_LOW) return `Batterie faible (${Math.round(i.battery.level * 100)} %) : relief 3D coupé pour économiser.`;
  if (i.memoryGb !== null && i.memoryGb <= MEMORY_LOW_GB) return 'Appareil à mémoire limitée : relief 3D coupé.';
  if (i.fps !== null && i.fps < FPS_MIN) return `Carte trop lente (${i.fps} images/s) : relief 3D coupé.`;
  return null;
}

let battery: { level: number; charging: boolean } | null = null;
let batteryAsked = false;
function watchBattery() {
  if (batteryAsked) return;
  batteryAsked = true;
  (navigator as any).getBattery?.().then((b: any) => {
    const read = () => { battery = { level: b.level, charging: b.charging }; };
    read(); b.addEventListener('levelchange', read); b.addEventListener('chargingchange', read);
  }).catch(() => undefined);
}

/**
 * Surveille la carte MapLibre tant que `active` (relief 3D affiché) : mesure les images par seconde pendant les mouvements,
 * lit la batterie, et appelle `onDegrade(raison)` une seule fois par activation du 3D.
 * `replaying` : pendant un replay, la lenteur ne coupe plus le relief (la lecture se règle elle-même) ; batterie et mémoire comptent toujours.
 */
export function useEcoGuard(getMap: () => maplibregl.Map | null, active: boolean, onDegrade: (reason: string) => void, replaying?: { current: boolean }) {
  const cb = useRef(onDegrade); cb.current = onDegrade;
  const degraded = useRef(false);
  const graceUntil = useRef(0);
  useEffect(() => {
    if (!active) return;
    if (degraded.current) { graceUntil.current = Date.now() + 120_000; degraded.current = false; } // le 3D a été rétabli à la main : 2 min de répit
    watchBattery();
    const stamps: number[] = [];
    let attached: maplibregl.Map | null = null;
    const onRender = () => { if (replaying?.current) { stamps.length = 0; return; } const t = performance.now(); stamps.push(t); if (stamps.length > 90) stamps.shift(); };
    const tick = () => {
      const m = getMap();
      if (m && m !== attached) { attached?.off('render', onRender); m.on('render', onRender); attached = m; }
      const mem = (navigator as any).deviceMemory;
      const why = ecoDecision({ pref: loadEco(), fps: fpsFromStamps(stamps), battery, memoryGb: typeof mem === 'number' ? mem : null, grace: Date.now() < graceUntil.current });
      if (why) { degraded.current = true; cb.current(why); }
    };
    const id = window.setInterval(tick, 2000);
    tick();
    return () => { window.clearInterval(id); attached?.off('render', onRender); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
}
