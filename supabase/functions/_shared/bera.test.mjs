// node --experimental-strip-types supabase/functions/_shared/bera.test.mjs
import assert from 'node:assert/strict';
import { findMassif, parseBera } from './bera.ts';

// Contours synthétiques (deux carrés), forme réelle de /liste-massifs
const geo = { features: [
  { properties: { code: 21, title: 'Massif A' }, geometry: { type: 'MultiPolygon', coordinates: [[[[6, 44], [7, 44], [7, 45], [6, 45], [6, 44]]]] } },
  { properties: { code: 66, title: 'Massif B' }, geometry: { type: 'Polygon', coordinates: [[[0, 42], [1, 42], [1, 43], [0, 43], [0, 42]], [[0.4, 42.4], [0.6, 42.4], [0.6, 42.6], [0.4, 42.6], [0.4, 42.4]]] } }
] };
assert.deepEqual(findMassif(geo, 44.5, 6.5), { id: 21, name: 'Massif A' });
assert.deepEqual(findMassif(geo, 42.2, 0.2), { id: 66, name: 'Massif B' });
assert.equal(findMassif(geo, 42.5, 0.5), null); // dans le trou du polygone
assert.equal(findMassif(geo, 48.8, 2.3), null); // hors massifs

// Extrait de bulletin au format publié par Météo-France (contenu inventé pour le test)
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<BULLETINS_NEIGE_AVALANCHE TYPEBULLETIN="BRA" ID="21" MASSIF="Massif A" DATEBULLETIN="2026-12-21T16:00:00" DATEVALIDITE="2026-12-22T16:00:00">
  <CARTOUCHERISQUE>
    <RISQUE RISQUE1="2" EVOLURISQUE1="" LOC1="&lt;2200" ALTITUDE="2200" RISQUE2="3" EVOLURISQUE2="" LOC2="&gt;2200" RISQUEMAXI="3" COMMENTAIRE="Indice de risque marqué au-dessus de 2200 m." RISQUEMAXIJ2="2" DATE_RISQUE_J2="2026-12-23T00:00:00"/>
    <PENTE NE="true" E="false" SE="false" S="false" SW="false" W="false" NW="true" N="true" COMMENTAIRE=""/>
    <RESUME><![CDATA[Départs spontanés : coulées possibles.
Déclenchements skieurs : plaques à vent en altitude. ]]></RESUME>
  </CARTOUCHERISQUE>
</BULLETINS_NEIGE_AVALANCHE>`;
const b = parseBera(xml);
assert.equal(b.massif, 'Massif A');
assert.equal(b.riskMax, 3);
assert.deepEqual([b.risk1, b.risk2, b.altitude, b.riskJ2, b.loc1, b.loc2], [2, 3, '2200', 2, '<2200', '>2200']);
assert.deepEqual(b.slopes, ['N', 'NE', 'NW']);
assert.equal(b.summary, 'Départs spontanés : coulées possibles. · Déclenchements skieurs : plaques à vent en altitude.');
assert.equal(parseBera('<BULLETINS_NEIGE_AVALANCHE MASSIF="X"><RISQUE RISQUEMAXI=""/></BULLETINS_NEIGE_AVALANCHE>').riskMax, null);
console.log('bera OK');
