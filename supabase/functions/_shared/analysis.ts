// Contrôles de la réponse Gemini pour l'analyse d'une séance : structure, puis chiffres cités (aucun chiffre absent des faits fournis).
export interface SessionAnalysis { resume: string; pointsForts: string[]; axes: string[]; recommandations: string[]; comparaison: string | null }

const NUM = /\d+(?:[.,]\d+)?/g;
const toNum = (t: string) => parseFloat(t.replace(',', '.'));

/** Extrait l'objet JSON d'une réponse, avec ou sans clôture ```json. */
export function parseAnalysis(raw: string): SessionAnalysis | null {
  const m = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const x = JSON.parse(m);
    const strs = (v: unknown, max: number): v is string[] => Array.isArray(v) && v.length <= max && v.every((s) => typeof s === 'string' && s.length > 0 && s.length <= 500);
    if (typeof x?.resume !== 'string' || !x.resume || x.resume.length > 600) return null;
    if (!strs(x.pointsForts, 5) || !strs(x.axes, 5) || !strs(x.recommandations, 5)) return null;
    if (!(x.comparaison === null || typeof x.comparaison === 'string')) return null;
    return { resume: x.resume, pointsForts: x.pointsForts, axes: x.axes, recommandations: x.recommandations, comparaison: x.comparaison };
  } catch { return null; }
}

/** Nombres que l'IA a le droit de citer : ceux des faits (et leurs arrondis), plus les numéros de km existants. */
export function allowedNumbers(facts: unknown): Set<number> {
  const ok = new Set<number>();
  const txt = JSON.stringify(facts);
  for (const t of txt.match(NUM) ?? []) { const v = toNum(t); ok.add(v); ok.add(Math.round(v)); ok.add(Math.floor(v)); ok.add(Math.ceil(v)); }
  const n = Number((facts as any)?.splits?.count) || 0;
  for (let k = 1; k <= n; k++) ok.add(k);
  return ok;
}

/** Chiffres significatifs (≥ 10 ou décimaux) cités par l'IA mais absents des faits. Vide = conforme. */
export function unsupportedNumbers(a: SessionAnalysis, facts: unknown): string[] {
  return unsupportedInText([a.resume, ...a.pointsForts, ...a.axes, ...a.recommandations, a.comparaison ?? ''].join(' '), facts);
}

export function unsupportedInText(text: string, facts: unknown): string[] {
  const ok = allowedNumbers(facts);
  const bad = new Set<string>();
  for (const t of text.match(NUM) ?? []) {
    const v = toNum(t);
    if (v < 10 && Number.isInteger(v)) continue; // « 2 premiers km », « Z2 »
    if (!ok.has(v) && !ok.has(Math.round(v))) bad.add(t);
  }
  return [...bad];
}
