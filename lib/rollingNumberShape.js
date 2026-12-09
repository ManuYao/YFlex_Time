// Règles PURES du compteur à rouleau (effet E26, 09/12/2026) — aucune dépendance React Native, testé en Node
// (E:\ftb\ambiance\tools\test-rolling-number.mjs). Le composant est components/common/RollingNumber.js.
//
// Un nombre est découpé en COLONNES lues de droite à gauche (la colonne 0 = les unités). Une colonne garde son
// identité quand le nombre grandit ou rétrécit : « 9 » → « 10 » ne change pas la colonne des unités de place, une
// nouvelle colonne apparaît à gauche. Quand un chiffre change, seule SA colonne roule, avec un départ décalé de
// `step` ms par colonne (les unités d'abord).

/** Un nombre entier ≥ 0, sinon 0 (jamais de décimale ni de signe : le compteur roule des chiffres). */
export function cleanCount(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Les chiffres, de gauche à droite : 148 → ['1', '4', '8']. */
export function digitsOf(value) {
  return String(cleanCount(value)).split('');
}

/**
 * Les colonnes, de droite à gauche, avec leur clé stable : 148 → [{ key: 'c0', char: '8' }, { key: 'c1', char: '4' }, …].
 * Le sens droite → gauche garde les unités à la même clé quand le nombre change de longueur.
 */
export function splitColumns(value) {
  return digitsOf(value)
    .reverse()
    .map((char, i) => ({ key: `c${i}`, char }));
}

/** Sens du rouleau : +1 = le nouveau chiffre monte du bas (le nombre grandit), −1 = il descend du haut. */
export function rollDirection(prev, next) {
  return cleanCount(next) >= cleanCount(prev) ? 1 : -1;
}

/**
 * Les colonnes qui changent entre deux nombres, avec leur retard de départ. Une colonne qui n'existait pas encore
 * (le nombre s'allonge) est marquée `isNew`. Retard = rang de la colonne (depuis la droite) × `step`.
 */
export function changedColumns(prev, next, step = 90) {
  const a = splitColumns(prev);
  const b = splitColumns(next);
  const out = [];
  b.forEach((col, i) => {
    const old = a[i];
    if (!old) out.push({ key: col.key, from: null, to: col.char, delay: i * step, isNew: true });
    else if (old.char !== col.char) out.push({ key: col.key, from: old.char, to: col.char, delay: i * step, isNew: false });
  });
  return out;
}

/** Durée totale du changement (jusqu'à la fin de la dernière colonne qui roule). 0 s'il n'y a rien à rouler. */
export function rollTotal(prev, next, duration = 650, step = 90) {
  const cols = changedColumns(prev, next, step);
  if (!cols.length) return 0;
  return Math.max(...cols.map((c) => c.delay)) + duration;
}
