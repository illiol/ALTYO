// Budget de taille (lot 5, performance) : à lancer après `npm run build` (`npm run size`). Échoue si le code chargé au
// démarrage dépasse le budget ; la carte (MapLibre) et le lecteur .FIT sont chargés à la demande et suivis à part.
// Mesure du 21/12/2026 : démarrage 849 Ko (252 Ko compressés), carte 805 Ko, .FIT 298 Ko.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = { index: 900, basemaps: 850, 'fit-parser': 320 }; // Ko non compressés
const dir = 'dist/assets';
let failed = false;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
  const name = f.replace(/-[\w-]{8}\.js$/, '');
  if (!(name in BUDGET_KB)) continue;
  const kb = statSync(`${dir}/${f}`).size / 1024, gz = gzipSync(readFileSync(`${dir}/${f}`)).length / 1024;
  const ok = kb <= BUDGET_KB[name];
  if (!ok) failed = true;
  console.log(`${ok ? 'ok ' : 'TROP'} ${name.padEnd(11)} ${kb.toFixed(0).padStart(5)} Ko (${gz.toFixed(0)} Ko compressés) / budget ${BUDGET_KB[name]} Ko`);
}
process.exit(failed ? 1 : 0);
