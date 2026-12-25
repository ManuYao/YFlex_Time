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

/**
 * Un TEXTE quelconque (pas seulement un nombre) en colonnes, de droite à gauche, clés stables : « 00:20 » →
 * [{ key: 'c0', char: '0' }, { key: 'c1', char: '2' }, { key: 'c2', char: ':' }, …]. Sert au chrono (« 01:30 »,
 * « 1:02:03 ») et aux petits compteurs de la séance (« 3/8 »). Texte vide ou absent → aucune colonne.
 */
export function textColumns(text) {
  const s = text == null ? '' : String(text);
  return Array.from(s)
    .reverse()
    .map((char, i) => ({ key: `c${i}`, char }));
}

// Avance de chaque caractère dans la police des chiffres (Saira Extra Condensed 800), en « em » (× taille de police),
// lue dans assets/fonts/SairaExtraCondensed-ExtraBold.ttf le 16/12/2026. Caractère absent : 0,6 (large, prudent).
const DISPLAY_ADVANCE = {
  0: 0.398, 1: 0.277, 2: 0.383, 3: 0.367, 4: 0.393, 5: 0.383, 6: 0.391, 7: 0.358, 8: 0.404, 9: 0.391,
  h: 0.393, m: 0.586, i: 0.198, n: 0.393, j: 0.198, ' ': 0.145, ',': 0.231, '.': 0.231,
};

/** Largeur d'un texte dans la police des chiffres, en « em ». */
export function displayTextEm(text) {
  const s = text == null ? '' : String(text);
  return Array.from(s).reduce((sum, c) => sum + (DISPLAY_ADVANCE[c] ?? 0.6), 0);
}

/**
 * Taille de police qui fait tenir `text` sur UNE ligne de `width` dp dans la police des chiffres : `max` si ça tient,
 * sinon plus petite, jamais sous `min`. `spacing` = espacement des lettres (dp, souvent négatif) ; `slack` = marge de
 * sécurité (8 %). Remplace `adjustsFontSizeToFit` pour un chiffre qui ROULE : Android mesure le texte pendant qu'il
 * bouge et se fige sur une taille fausse (cartes du haut de l'Historique). Largeur inconnue (0) : `max`.
 */
export function fitFontSize({ text, width, max, min = Math.round(max * 0.5), spacing = 0, slack = 0.08 }) {
  const n = Array.from(text == null ? '' : String(text)).length;
  if (!(width > 0) || n === 0) return max;
  const em = displayTextEm(text) * (1 + slack);
  const size = Math.floor((width - n * spacing) / em);
  return Math.max(min, Math.min(max, size));
}

/**
 * Faut-il FAIRE ROULER une colonne dont le caractère change ? Le chrono ne roule qu'au CHANGEMENT DE PHASE
 * (décision de l'utilisateur, 15/12/2026) : chaque seconde pose le chiffre d'emblée, seul le changement qui arrive
 * avec la nouvelle phase (`keyChanged`) roule. Sans clé (`byKey` faux : petits compteurs), tout changement roule.
 */
export function shouldRollChar({ charChanged, keyChanged, byKey }) {
  if (!charChanged) return false;
  return byKey ? !!keyChanged : true;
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

/**
 * GARDE-FOU CONTRE LE LAG (retour du 09/12 : « faire attention au défilement rapide »). Un rouleau est joli pour UN
 * changement ; quand les valeurs changent en rafale (défilement rapide d'une liste, minuteur qui tourne), mieux vaut
 * poser le chiffre d'emblée que de lancer des dizaines d'animations. Deux règles, toutes deux « on pose d'emblée » :
 *  1. une colonne dont le rouleau précédent n'est pas fini ne repart pas (`isRolling`) ;
 *  2. au plus `max` colonnes lancent un rouleau dans la même fenêtre de `window` ms, tous compteurs de l'écran
 *     confondus (`createRollGate`) ; les suivantes sont posées d'emblée.
 */
export const ROLL_GUARD = Object.freeze({ window: 600, max: 10 });

/** Le rouleau lancé à `startedAt` (ms) dure-t-il encore à `now` ? `total` = retard + durée. */
export function isRolling(startedAt, now, total) {
  return startedAt != null && now - startedAt < total;
}

/** Compteur de départs de rouleaux sur une fenêtre glissante : `allow(now)` rend faux au-delà de `max` départs. */
export function createRollGate({ window = ROLL_GUARD.window, max = ROLL_GUARD.max } = {}) {
  let starts = [];
  return {
    allow(now) {
      starts = starts.filter((t) => now - t < window);
      if (starts.length >= max) return false;
      starts.push(now);
      return true;
    },
    reset() {
      starts = [];
    },
  };
}

/** Durée totale du changement (jusqu'à la fin de la dernière colonne qui roule). 0 s'il n'y a rien à rouler. */
export function rollTotal(prev, next, duration = 650, step = 90) {
  const cols = changedColumns(prev, next, step);
  if (!cols.length) return 0;
  return Math.max(...cols.map((c) => c.delay)) + duration;
}
