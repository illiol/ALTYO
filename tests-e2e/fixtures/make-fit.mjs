// Génère sortie-test.fit avec l'encodeur MIT de fit-file-parser : node tests-e2e/fixtures/make-fit.mjs
// Numéros de messages/champs du profil FIT public : file_id 0, session 18, record 20, activity 34.
import { FitEncoder, FitBaseType as T } from 'fit-file-parser/encoder';
import { writeFileSync } from 'fs';

const SPORT = { running: 1, cycling: 2 };
const SUB_SPORT = { generic: 0, trail: 3, mountain: 8 };
const f = (number, baseType, size, value) => ({ number, baseType, size, value });

export function makeFit({ start = new Date('2026-12-02T08:00:00Z'), seconds = 1200, sport = 'running', subSport = 'trail' } = {}) {
  const enc = new FitEncoder();
  const ts = (d) => FitEncoder.toFitTimestamp(d);
  const semi = (deg) => Math.round((deg * 2 ** 31) / 180);
  enc.writeMessage(0, [f(0, T.Enum, 1, 4), f(1, T.Uint16, 2, 255), f(2, T.Uint16, 2, 1), f(4, T.Uint32, 4, ts(start))], 0);
  for (let i = 0; i < seconds; i++) {
    enc.writeMessage(20, [
      f(253, T.Uint32, 4, ts(new Date(start.getTime() + i * 1000))),
      f(0, T.Sint32, 4, semi(44.9 + i * 0.00003)),
      f(1, T.Sint32, 4, semi(6.6 + Math.sin(i / 60) * 0.001)),
      f(78, T.Uint32, 4, Math.round((1200 + i * 0.25 + 500) * 5)), // enhanced_altitude : échelle 5, décalage 500
      f(3, T.Uint8, 1, 130 + (i % 20)),
      f(4, T.Uint8, 1, 85)
    ], 1);
  }
  const end = ts(new Date(start.getTime() + seconds * 1000));
  enc.writeMessage(18, [f(253, T.Uint32, 4, end), f(2, T.Uint32, 4, ts(start)), f(5, T.Enum, 1, SPORT[sport]),
    f(6, T.Enum, 1, SUB_SPORT[subSport]), f(7, T.Uint32, 4, seconds * 1000), f(8, T.Uint32, 4, seconds * 1000),
    // Résumé calculé par la montre : distance (cm), calories, FC moy/max, D+/D-, effet d'entraînement (x10)
    f(9, T.Uint32, 4, 412000), f(11, T.Uint16, 2, 321), f(16, T.Uint8, 1, 140), f(17, T.Uint8, 1, 149),
    f(22, T.Uint16, 2, 301), f(23, T.Uint16, 2, 4), f(24, T.Uint8, 1, 34)], 2);
  enc.writeMessage(34, [f(253, T.Uint32, 4, end), f(0, T.Uint32, 4, seconds * 1000), f(1, T.Uint16, 2, 1)], 3);
  return enc.close();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(new URL('./sortie-test.fit', import.meta.url), makeFit());
  console.log('sortie-test.fit écrit');
}
