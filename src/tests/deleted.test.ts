// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { acceptRemote, deletedOuting, dropDeleted, sessionsToCome, wasDeleted, withoutPrograms } from '../lib/deleted';
import { buildActivityFromPoints, parseActivityXml, sportFromName, withDate } from '../lib/gpxParser';
import { mergeExtras, extrasOf } from '../sync/extrasSync';
import type { ActivityRecord, PlannedSession, TrainingProgram } from '../types/altyo';

const outing = (time?: string, n = 5, source: ActivityRecord['source'] = 'gpx') =>
  buildActivityFromPoints(Array.from({ length: n }, (_, i) => ({ lat: 45 + i * 0.01, lon: 6, ele: 1000, ...(time ? { time: new Date(Date.parse(time) + i * 300000).toISOString() } : {}) })), 'x', 'u', 'trail', source);
const ses = (id: string, date: string, status: PlannedSession['status'] = 'planned', programId?: string) => ({ id, date, status, programId, title: id }) as PlannedSession;

describe('sortie supprimée', () => {
  const a = outing('2026-12-20T08:00:00Z'), gone = [deletedOuting(a)];
  it('ne revient pas par une autre source ; une autre sortie du même jour n’est pas touchée', () => {
    expect(wasDeleted({ ...outing('2026-12-20T08:01:00Z', 5, 'health_connect'), hash: 'hc_1' }, gone)).toBe(true);
    expect(wasDeleted({ ...a, points: [], startTime: '2026-12-20T08:00:30Z', hash: 'fit_x' }, gone)).toBe(true); // sans trace
    expect(wasDeleted(outing('2026-12-20T17:00:00Z'), gone)).toBe(false);
    expect(wasDeleted(outing('2026-12-20T08:00:00Z', 9), gone)).toBe(false); // même départ, deux fois plus longue
    expect(wasDeleted(a)).toBe(false);
  });
  it('sans heures : reconnue à son empreinte, donc à sa date', () => {
    const b = withDate(outing(), '2026-12-01');
    expect(wasDeleted(b, [deletedOuting(b)])).toBe(true);
    expect(wasDeleted(withDate(outing(), '2026-12-08'), [deletedOuting(b)])).toBe(false);
  });
  it('supprimée sur un autre téléphone : retirée ici aussi, une seule fois', () => {
    const ws = { activities: [a, outing('2026-12-21T08:00:00Z')], sessions: [ses('s1', '2026-12-28'), ses('s2', '2026-12-29')], deleted: [...gone, { id: 's1' }] };
    const r = dropDeleted(ws, []);
    expect([r.activities.length, r.sessions.map((s) => s.id)]).toEqual([1, ['s2']]);
    expect(dropDeleted(ws, ws.deleted)).toBe(ws); // déjà connue : une sortie réimportée depuis n'est pas effacée
  });
  it('lecture du compte en ligne : écarte ce qui reste à supprimer, accepte ce que quelqu’un a remis', () => {
    const remote = { activities: [a], sessions: [ses('s1', '2026-12-28')] }, list = [...gone, { id: 's1' }], none = { obsoleteHashes: [], deletedSessions: [] };
    expect(acceptRemote(remote, { obsoleteHashes: [a.hash], deletedSessions: ['s1'] }, list, list)).toEqual({ activities: [], sessions: [], deleted: list });
    expect(acceptRemote(remote, none, list, [])).toEqual({ activities: [], sessions: [], deleted: list }); // supprimé pendant la lecture
    expect(acceptRemote(remote, none, list, list)).toEqual({ ...remote, deleted: [] }); // réimporté sur un autre téléphone
  });
  it('les suppressions des deux téléphones s’ajoutent', () => {
    const m = mergeExtras(extrasOf({ deleted: [{ id: 'x' }] }), extrasOf({ deleted: [{ id: 'y' }] }), true, true);
    expect(m.deleted.map((d) => d.id)).toEqual(['x', 'y']);
  });
});

describe('programme supprimé ou remplacé', () => {
  const programs = [{ id: 'p1' }, { id: 'p2' }] as TrainingProgram[];
  const sessions = [ses('fait', '2026-12-20', 'completed', 'p1'), ses('rate', '2026-12-22', 'planned', 'p1'), ses('jour', '2026-12-25', 'planned', 'p1'), ses('apres', '2026-12-30', 'planned', 'p1'), ses('autre', '2026-12-30', 'planned', 'p2'), ses('libre', '2026-12-31')];
  it('retire les séances à venir du programme ; le passé et le reste ne bougent pas', () => {
    const r = withoutPrograms({ programs, sessions }, ['p1'], '2026-12-25');
    expect(r.gone.map((s) => s.id)).toEqual(['jour', 'apres']);
    expect(r.sessions.map((s) => [s.id, s.status])).toEqual([['fait', 'completed'], ['rate', 'missed'], ['autre', 'planned'], ['libre', 'planned']]);
    expect(r.missed.map((s) => s.id)).toEqual(['rate']);
    expect(r.programs.map((p) => p.id)).toEqual(['p2']);
    expect(sessionsToCome(sessions, '2026-12-25', ['p1', 'p2'])).toHaveLength(3);
  });
});

describe('sport lu dans le fichier', () => {
  it.each([['running', 'running'], ['Running', 'running'], ['trail_running', 'trail'], ['Trail Run', 'trail'], ['cycling', 'road_cycling'], ['Biking', 'road_cycling'], ['mountain_biking', 'mtb'], ['gravel_cycling', 'gravel'],
    ['hiking', 'hiking'], ['nordic_walking', 'hiking'], ['open_water_swimming', 'swimming'], ['backcountry_skiing', 'ski_touring'], ['cross_country_skiing_ws', 'ski_nordic'], ['9', 'running'], ['1', 'road_cycling'],
    ['Other', 'strength'], ['', 'strength'], [undefined, 'strength'], ['19', 'strength']])('%s → %s', (name, sport) => expect(sportFromName(name, 'strength')).toBe(sport));
  it('GPX et TCX : le sport du fichier l’emporte sur le sport principal', () => {
    const trk = (type: string) => `<gpx><trk><name>x</name>${type}<trkseg><trkpt lat="45" lon="6"/><trkpt lat="45.1" lon="6"/></trkseg></trk></gpx>`;
    expect(parseActivityXml(trk('<type>running</type>'), 'x', 'u', 'trail').sport).toBe('running');
    expect(parseActivityXml(trk(''), 'x', 'u', 'trail').sport).toBe('trail');
    const tp = (lat: number) => `<Trackpoint><Position><LatitudeDegrees>${lat}</LatitudeDegrees><LongitudeDegrees>6</LongitudeDegrees></Position></Trackpoint>`;
    expect(parseActivityXml(`<TrainingCenterDatabase><Activities><Activity Sport="Biking"><Lap><Track>${tp(45)}${tp(45.1)}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`, 'x', 'u', 'trail').sport).toBe('road_cycling');
  });
});
