import { describe, it, expect } from 'vitest';
import { activitiesToCsv, planToIcs } from '../lib/exportFiles';
import type { ActivityRecord, PlannedSession } from '../types/altyo';

const label = (s: string) => (s === 'running' ? 'Course à pied' : s);
const sess = (o: Partial<PlannedSession>): PlannedSession => ({
  id: 's1', userId: 'u', date: '2026-12-20', sport: 'running', title: 'Sortie longue', sessionType: 'longue', phase: 'developpement',
  targetDurationMin: 90, intensityZone: 'Z2', targetLoad: 80, description: 'Allure facile, à 6 km/h; "libre"', status: 'planned', ...o
});
const act = (o: Partial<ActivityRecord>): ActivityRecord => ({
  id: 'a', userId: 'u', title: 'Sortie', sport: 'running', date: '2026-12-10T08:30:00', durationSec: 3600, distanceKm: 10.5, elevationGainM: 120, elevationLossM: 118,
  maxEleM: 0, minEleM: 0, avgSpeedKmh: 10.5, avgPaceMinPerKm: 5.71, avgHr: 150, trainingLoad: 70, source: 'fit', hash: 'h', points: [], splits: [], ...o
} as ActivityRecord);

describe('Export agenda .ics', () => {
  const ics = planToIcs([
    sess({}),
    sess({ id: 's2', startTime: '18:30', targetDurationMin: 90, date: '2026-12-22', title: 'Fractionné' }),
    sess({ id: 's3', startTime: '23:30', date: '2026-12-23' }),
    sess({ id: 'old', date: '2026-12-01' }),
    sess({ id: 'done', status: 'completed', date: '2026-12-25' }),
    sess({ id: 'rest', status: 'rest', date: '2026-12-26' })
  ], '2026-12-15', label, new Date('2026-12-15T10:00:00Z'));
  it('ne contient que les séances prévues à venir, en CRLF', () => {
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(3);
    expect(ics).not.toMatch(/old@|done@|rest@/);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '').includes('\n')).toBe(false);
  });
  it('journée entière sans heure, créneau avec heure, fin qui passe minuit', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220');
    expect(ics).toContain('DTEND;VALUE=DATE:20261221');
    expect(ics).toContain('DTSTART:20261222T183000');
    expect(ics).toContain('DTEND:20261222T200000');
    expect(ics).toContain('DTEND:20261224T010000');
  });
  it('échappe , ; et retours à la ligne, plie les lignes longues', () => {
    expect(ics.replace(/\r\n /g, '')).toContain('Allure facile\\, à 6 km/h\\; "libre"');
    const long = planToIcs([sess({ description: 'x'.repeat(300) })], '2026-12-15', label);
    expect(long.split('\r\n').every((l) => l.length <= 75)).toBe(true);
  });
});

describe('Export CSV des sorties', () => {
  it('en-tête, BOM, virgule décimale, plus récente d’abord, cellules absentes vides', () => {
    const csv = activitiesToCsv([act({ id: 'old', date: '2026-11-01T07:00:00', title: 'Ancienne', avgHr: undefined, avgPaceMinPerKm: undefined }), act({})], label);
    const rows = csv.replace('﻿', '').trim().split('\r\n');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(rows[0]).toMatch(/^Date;Heure;Sport;Titre;Durée \(min\);Distance \(km\)/);
    expect(rows[1]).toBe('2026-12-10;08:30;Course à pied;Sortie;60;10,50;120;118;5,71;150;;;70;fit');
    expect(rows[2].startsWith('2026-11-01;07:00;')).toBe(true);
    expect(rows[2]).toContain(';;;;;70;fit'); // allure, FC moy, FC max, puissance absentes
  });
  it('protège les formules et les points-virgules d’un titre', () => {
    const csv = activitiesToCsv([act({ title: '=HYPERLINK("http://x";"y")' }), act({ id: 'b', date: '2026-12-09T08:00:00', title: 'Col; "Galibier"' })], label);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"";""y"")"`);
    expect(csv).toContain('"Col; ""Galibier"""');
  });
});
