import { Capacitor, registerPlugin } from '@capacitor/core';

// Android : drapeau FLAG_KEEP_SCREEN_ON posé par un petit plugin natif (ScreenAwakePlugin). Navigateur : Screen Wake Lock.
const ScreenAwake = registerPlugin<{ set(o: { on: boolean }): Promise<void> }>('ScreenAwake');
let lock: { release(): Promise<void> } | null = null;

/** Garde (ou libère) l'écran allumé ; renvoie false si la plateforme ne sait pas le faire. */
export async function keepScreenOn(on: boolean): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) { await ScreenAwake.set({ on }); return true; }
    if (!on) { await lock?.release(); lock = null; return true; }
    const wl = (navigator as any).wakeLock;
    if (!wl) return false;
    lock = await wl.request('screen');
    return true;
  } catch { return false; }
}
