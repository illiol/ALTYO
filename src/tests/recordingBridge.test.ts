import { describe, it, expect } from 'vitest';
import { NO_REC, recordingBridge } from '../lib/recordingBridge';

describe('pont guidage ↔ enregistreur', () => {
  it('diffuse les commandes et ne notifie les changements d’état que s’ils existent', () => {
    const cmds: string[] = [], seen: number[] = [];
    const off1 = recordingBridge.onCommand((c) => cmds.push(c.type));
    const off2 = recordingBridge.subscribe(() => seen.push(recordingBridge.getState().movingSec));
    recordingBridge.send({ type: 'start', title: 'Boucle', sport: 'trail' });
    recordingBridge.send({ type: 'nav-ended' });
    expect(cmds).toEqual(['start', 'nav-ended']);

    const on = { ...NO_REC, active: true, status: 'recording' as const, external: true, movingSec: 5 };
    recordingBridge.publish(on);
    recordingBridge.publish({ ...on, distanceKm: 0.001 }); // bruit : ignoré
    recordingBridge.publish({ ...on, movingSec: 6 });
    expect(seen).toEqual([5, 6]);
    off1(); off2();
    recordingBridge.publish(NO_REC);
    recordingBridge.send({ type: 'finish' });
    expect(cmds).toHaveLength(2); // plus d'abonné
  });
});
