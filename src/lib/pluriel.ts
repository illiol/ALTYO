/** « 3 séance(s) ajoutée(s) » → « 3 séances ajoutées », « 1 séance ajoutée » : chaque marque suit le dernier nombre écrit avant elle. */
export function pluriel(text: string): string {
  let n = 2;
  return text.replace(/\d+(?:[.,]\d+)?|\((s|x)\)/g, (m, mark) => {
    if (mark) return n >= 2 ? mark : '';
    n = Number(m.replace(',', '.'));
    return m;
  });
}
