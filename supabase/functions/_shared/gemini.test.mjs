// node --experimental-strip-types supabase/functions/_shared/gemini.test.mjs
import assert from 'node:assert/strict';
import { callGemini, geminiErrorMessage, geminiModels, pickFlashModel } from './gemini.ts';

assert.deepEqual(geminiModels(), ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-2.5-flash']);
assert.deepEqual(geminiModels('gemini-2.5-flash'), ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash']);

// Dernier recours : le flash stable le plus récent de la liste de la clé
const gen = ['generateContent'];
assert.equal(pickFlashModel([
  { name: 'models/gemini-2.5-flash', supportedGenerationMethods: gen },
  { name: 'models/gemini-4-flash', supportedGenerationMethods: gen },
  { name: 'models/gemini-4.5-flash-preview-09', supportedGenerationMethods: gen },
  { name: 'models/gemini-4.5-flash-lite', supportedGenerationMethods: gen },
  { name: 'models/gemini-5-flash', supportedGenerationMethods: ['embedContent'] },
  { name: 'models/gemini-4-pro', supportedGenerationMethods: gen }
]), 'gemini-4-flash');
assert.equal(pickFlashModel([]), null);
assert.match(geminiErrorMessage(429), /Quota Gemini atteint/);
assert.match(geminiErrorMessage(400, 'API key not valid. Please pass a valid API key.'), /Clé Gemini invalide/);
assert.match(geminiErrorMessage(403, 'Generative Language API has not been used'), /Clé Gemini refusée/);
assert.match(geminiErrorMessage(503), /momentanément indisponible/);
assert.equal(geminiErrorMessage(400, 'bad'), 'Erreur Gemini (400) : bad');

// Appels simulés : modèle retiré (404) puis le suivant ; réponse texte ; erreur de quota
const calls = [];
const reply = (status, body) => ({ status, ok: status < 300, json: async () => body });
globalThis.fetch = async (url, init) => {
  calls.push({ url, body: JSON.parse(init.body) });
  if (url.includes('gemini-flash-latest') || url.includes('gemini-3.5-flash')) return reply(404, { error: { message: 'not found' } });
  return reply(200, { candidates: [{ content: { parts: [{ text: 'pensée', thought: true }, { text: ' OK ' }] } }] });
};
assert.deepEqual(await callGemini('k', { prompt: 'Réponds OK', json: true }), { text: 'OK' });
assert.equal(calls.length, 3);
assert.ok(calls[2].url.includes('gemini-2.5-flash'));
assert.equal(calls[2].body.generationConfig.responseMimeType, 'application/json');

calls.length = 0;
await callGemini('k', { system: 'sys', turns: [{ role: 'user', text: 'a' }, { role: 'coach', text: 'b' }] }, 'gemini-2.5-flash');
assert.deepEqual(calls[0].body.contents.map((c) => c.role), ['user', 'model']);
assert.equal(calls[0].body.systemInstruction.parts[0].text, 'sys');

// Premier modèle surchargé (503) : bascule sur le suivant
calls.length = 0;
globalThis.fetch = async (url, init) => {
  calls.push({ url });
  return url.includes('gemini-flash-latest') ? reply(503, { error: { message: 'The model is overloaded.' } }) : reply(200, { candidates: [{ content: { parts: [{ text: 'OK' }] } }] });
};
assert.deepEqual(await callGemini('k', { prompt: 'x' }), { text: 'OK' });
assert.equal(calls.length, 2);
assert.match(geminiErrorMessage(503, 'The model is overloaded.'), /503 : The model is overloaded/);

globalThis.fetch = async () => reply(429, { error: { message: 'Resource exhausted' } });
const out = await callGemini('k', { prompt: 'x' });
assert.equal(out.status, 429);
assert.match(out.error, /Quota Gemini atteint/);
// Le cas du 21/12/2026 : tous les noms connus retirés (404) → liste des modèles de la clé → le flash le plus récent
calls.length = 0;
globalThis.fetch = async (url, init) => {
  calls.push({ url });
  if (url.includes('/models?')) return reply(200, { models: [{ name: 'models/gemini-4-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-4-flash-preview', supportedGenerationMethods: ['generateContent'] }] });
  if (url.includes('gemini-4-flash:')) return reply(200, { candidates: [{ content: { parts: [{ text: 'OK' }] } }] });
  return reply(404, { error: { message: 'not found' } });
};
assert.deepEqual(await callGemini('k', { prompt: 'x' }, 'gemini-ancien'), { text: 'OK' });
assert.deepEqual(calls.map((c) => c.url.split('/models')[1].split(':')[0]), ['/gemini-ancien', '/gemini-flash-latest', '/gemini-3.5-flash', '/gemini-2.5-flash', '?pageSize=200', '/gemini-4-flash']);

// Rien de disponible du tout : l'erreur 404 actionnable reste
globalThis.fetch = async (url) => (url.includes('/models?') ? reply(200, { models: [] }) : reply(404, { error: { message: 'not found' } }));
assert.match((await callGemini('k', { prompt: 'x' })).error, /Aucun modèle Gemini disponible/);

console.log('gemini.test.mjs : OK');
