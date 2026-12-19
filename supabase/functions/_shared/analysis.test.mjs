// node --experimental-strip-types --no-warnings supabase/functions/_shared/analysis.test.mjs
import assert from 'node:assert/strict';
import { parseAnalysis, unsupportedNumbers } from './analysis.ts';

const good = { resume: 'Sortie régulière à 5:36 /km.', pointsForts: ['Premier km à 5:12.'], axes: [], recommandations: ['Viser 5:40 sur les 2 premiers km.'], comparaison: null };
const clean = { ...good, recommandations: ['Garder une allure régulière.'] };
const facts = { avgPace: '5:36', splits: { count: 12, firstKmPace: '5:12' }, previous: { paceDeltaSec: -6 } };

// Structure
assert.deepEqual(parseAnalysis(JSON.stringify(good)), good);
assert.deepEqual(parseAnalysis('```json\n' + JSON.stringify(good) + '\n```'), good);
assert.equal(parseAnalysis('pas du json'), null);
assert.equal(parseAnalysis(JSON.stringify({ ...good, resume: '' })), null);
assert.equal(parseAnalysis(JSON.stringify({ ...clean, axes: 'x' })), null);
assert.equal(parseAnalysis(JSON.stringify({ ...good, pointsForts: Array(6).fill('x') })), null);

// Chiffres : 5:40 absent des faits mais 40 ≥ 10 → signalé ; 5:36, 5:12 et « 2 premiers km » acceptés
assert.deepEqual(unsupportedNumbers(good, facts), ['40']);
assert.deepEqual(unsupportedNumbers({ ...good, recommandations: ['Viser 5:36.'] }, facts), []);
assert.deepEqual(unsupportedNumbers({ ...clean, axes: ['Cadence à 172 pas/min'] }, facts), ['172']);
assert.deepEqual(unsupportedNumbers({ ...clean, axes: ['Au km 12, la FC monte.'] }, facts), []); // km existant
assert.deepEqual(unsupportedNumbers({ ...clean, axes: ['Au km 14.'] }, facts), ['14']);
assert.deepEqual(unsupportedNumbers({ ...clean, comparaison: '6 s plus rapide.' }, facts), []);
console.log('analysis.test.mjs : OK');

// Texte libre (chat) : mêmes règles
import { unsupportedInText } from './analysis.ts';
assert.deepEqual(unsupportedInText('Ta FC moyenne de 148 bpm est correcte.', { avgHr: 148 }), []);
assert.deepEqual(unsupportedInText('Ta FC moyenne de 160 bpm.', { avgHr: 148 }), ['160']);
assert.deepEqual(unsupportedInText('Pense à dormir 8 h.', {}), []);
console.log('analysis.test.mjs (texte libre) : OK');
