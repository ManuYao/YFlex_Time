/**
 * « Match des blocs » du Planning (demande du 15/12/2026 : « dès qu'on a 2 blocs, un élément en dessous qui
 * compare les deux, comme un match, avec de vraies stats bien faites ; spacieux, qui respire, pas compliqué »).
 * PUR : ni React ni stockage, testé en Node (E:\ftb\ambiance\tools\test-block-match.mjs).
 *
 * Trois chapitres, chacun lisible d'un coup d'œil :
 *  - LE CORPS : quels groupes musculaires chaque bloc travaille (séries par groupe, face à face) ;
 *  - LA PROGRESSION (Premium, même porte que la courbe d'un bloc) : séances notées, exercices qui ont monté,
 *    plus belle hausse, dernière séance. Lu dans les charges rangées PAR BLOC (lib/blockLoads.js) ;
 *  - LE VOLUME PRÉVU : exercices, séries, charge moyenne.
 * Chaque ligne comparée est une « manche » : le bloc qui a la plus grande valeur la gagne, égalité = personne.
 *
 * Règle de ton (la même que la fiche d'un bloc) : jamais un mot sur une BAISSE de charge, jamais un mot qui
 * juge le bloc qui a moins. Le bloc « derrière » est seulement plus discret à l'écran.
 */

import { exerciseKey } from './loadAdviceShape';
import { blockAccentCategory, blockSeriesKey, totalSets } from './blockCardShape';
import { formatLoad, summarizeSeries } from './loadSeriesShape';

// Groupes dessinés sur le corps (lib/bodyMap.js BODY_GROUP_IDS) : copiés ici pour rester pur sans dépendre du
// dessin. Le test vérifie qu'ils restent identiques.
export const MATCH_BODY_GROUPS = ['pecs', 'dos', 'epaules', 'abdos', 'jambes'];

// Noms courts des groupes d'origine ; un groupe perso garde son libellé (remis en casse de phrase par l'écran).
const SHORT_NAMES = { pecs: 'Pecs', dos: 'Dos', jambes: 'Jambes', epaules: 'Épaules', abdos: 'Abdos', cardio: 'Cardio' };
export const shortGroupName = (id, fallbackLabel = '') => {
  if (SHORT_NAMES[id]) return SHORT_NAMES[id];
  const s = String(fallbackLabel ?? '').trim().toLocaleLowerCase('fr-FR');
  return s ? s.charAt(0).toLocaleUpperCase('fr-FR') + s.slice(1) : 'Autre';
};

const DAY_MS = 86400000;

/* ------------------------------------------------------------ les blocs -- */

/**
 * Tous les blocs vivants du Planning, dans l'ordre de la semaine puis du jour.
 * `days` = la liste DAYS de lib/planning.js ({ key, long }). Un bloc archivé n'entre pas dans le match.
 */
export const listMatchBlocks = (planning, days) => {
  const out = [];
  (days || []).forEach((d) => {
    const blocks = planning?.[d.key]?.blocks;
    if (!Array.isArray(blocks)) return;
    blocks.forEach((b) => {
      if (!b || typeof b.id !== 'string' || b.archivedAt) return;
      out.push({
        id: b.id,
        name: String(b.name || 'Bloc'),
        dayKey: d.key,
        dayLong: d.long,
        tags: Array.isArray(b.tags) ? b.tags : [],
        accent: blockAccentCategory(b.tags),
      });
    });
  });
  return out;
};

/** La carte « Match » du Planning n'apparaît qu'à partir de 2 blocs. */
export const MATCH_MIN_BLOCKS = 2;
export const canShowMatch = (list) => Array.isArray(list) && list.length >= MATCH_MIN_BLOCKS;

/**
 * Les deux blocs mis face à face à l'ouverture : ceux demandés s'ils existent encore ; sinon les deux premiers
 * du jour affiché ; sinon le bloc du jour et le premier autre ; sinon les deux premiers de la semaine.
 * Rend [idA, idB] ou null (moins de 2 blocs).
 */
export const pickPair = (list, { a = null, b = null, dayKey = null } = {}) => {
  if (!canShowMatch(list)) return null;
  const has = (id) => !!id && list.some((x) => x.id === id);
  let first = has(a) ? a : null;
  let second = has(b) && b !== first ? b : null;
  if (first && second) return [first, second];
  const ofDay = list.filter((x) => x.dayKey === dayKey).map((x) => x.id);
  const order = [...ofDay, ...list.map((x) => x.id)];
  for (const id of order) {
    if (!first && id !== second) first = id;
    else if (!second && id !== first) second = id;
    if (first && second) break;
  }
  return [first, second];
};

/** Remplace un des deux blocs (`side` = 0 ou 1) ; choisir le bloc d'en face les échange. */
export const swapIn = (pair, side, id) => {
  if (!Array.isArray(pair) || (side !== 0 && side !== 1) || !id) return pair;
  const other = side === 0 ? 1 : 0;
  if (pair[side] === id) return pair;
  const next = [...pair];
  if (pair[other] === id) next[other] = pair[side];
  next[side] = id;
  return next;
};

/* ------------------------------------------------------------- le corps -- */

// Séries d'une étiquette : celles réglées, sinon 1 (un exercice prévu compte au moins pour une série).
const setsOf = (tag) => {
  const k = Number(tag?.sets);
  return Number.isFinite(k) && k > 0 ? Math.floor(k) : 1;
};

/** Séries par groupe musculaire d'un bloc : { [groupe]: séries }. Une étiquette sans groupe ne compte pas. */
export const setsByGroup = (tags) => {
  const out = {};
  (Array.isArray(tags) ? tags : []).forEach((t) => {
    if (!t?.label || !t.category) return;
    out[t.category] = (out[t.category] || 0) + setsOf(t);
  });
  return out;
};

/**
 * Les lignes face à face du corps : un groupe par ligne (ceux d'au moins un des deux blocs), du plus travaillé
 * au moins travaillé à eux deux. `share` (0 à 1) = la longueur de la barre, rapportée au plus gros chiffre.
 */
export const bodyRows = (tagsA, tagsB) => {
  const a = setsByGroup(tagsA);
  const b = setsByGroup(tagsB);
  const ids = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const max = Math.max(1, ...ids.map((id) => Math.max(a[id] || 0, b[id] || 0)));
  return ids
    .map((id) => ({ id, a: a[id] || 0, b: b[id] || 0 }))
    .sort((x, y) => y.a + y.b - (x.a + x.b) || MATCH_BODY_GROUPS.indexOf(x.id) - MATCH_BODY_GROUPS.indexOf(y.id))
    .map((r) => ({ ...r, shareA: r.a / max, shareB: r.b / max }));
};

/** Les groupes dessinés sur le corps qu'un bloc allume (pour la silhouette). */
export const litGroups = (tags) => {
  const s = setsByGroup(tags);
  return MATCH_BODY_GROUPS.filter((id) => s[id] > 0);
};

/**
 * Ce que les deux blocs couvrent ensemble sur le corps : { together, missing } (ids des groupes dessinés).
 * `missing` sert à une phrase douce (« Pas encore : Épaules, Abdos »), jamais un reproche.
 */
export const coverage = (tagsA, tagsB) => {
  const lit = new Set([...litGroups(tagsA), ...litGroups(tagsB)]);
  return {
    together: MATCH_BODY_GROUPS.filter((id) => lit.has(id)),
    missing: MATCH_BODY_GROUPS.filter((id) => !lit.has(id)),
  };
};

/** « Pecs, Dos et Jambes » : une liste lisible. */
export const joinWords = (words) => {
  const list = (words || []).filter(Boolean);
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} et ${list[list.length - 1]}`;
};

/* -------------------------------------------------------- les chiffres -- */

/** Le volume prévu d'un bloc : { exercises, sets, avgLoad } (avgLoad = moyenne des charges réglées, ou null). */
export const volumeStats = (tags) => {
  const list = (Array.isArray(tags) ? tags : []).filter((t) => t?.label);
  const loads = list.map((t) => Number(t.weight)).filter((w) => Number.isFinite(w) && w > 0);
  return {
    exercises: list.length,
    sets: totalSets(list),
    avgLoad: loads.length ? Math.round((loads.reduce((s, w) => s + w, 0) / loads.length) * 10) / 10 : null,
  };
};

const dayIndex = (day) => {
  const [y, m, d] = String(day).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};
const todayIndex = (now) => {
  const t = new Date(now);
  return Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY_MS);
};

/**
 * La progression d'un bloc, lue dans l'index des charges PAR BLOC (lib/blockCardShape.js indexSeries) :
 * { sessions, up, bestPct, bestLabel, daysAgo } — `sessions` = jours distincts où au moins un exercice du bloc
 * a été noté ; `up` = exercices dont la charge a monté ; `bestPct` = la plus belle hausse en % (ou null) ;
 * `daysAgo` = jours depuis la dernière séance notée (ou null).
 */
export const progressStats = (tags, index, blockId, now = Date.now()) => {
  const days = new Set();
  let up = 0;
  let best = null;
  const seen = new Set();
  (Array.isArray(tags) ? tags : []).forEach((tag) => {
    if (!tag?.label) return;
    const key = exerciseKey(tag);
    if (seen.has(key)) return;
    seen.add(key);
    const pts = index && blockId ? index.get(blockSeriesKey(blockId, key)) : null;
    if (!pts || !pts.length) return;
    pts.forEach((p) => days.add(p.day));
    if (pts.length < 2) return;
    const s = summarizeSeries(pts);
    if (!(s.gain > 0)) return;
    up += 1;
    if (!best || s.gainPct > best.pct) best = { pct: s.gainPct, label: tag.label };
  });
  const last = [...days].sort().pop();
  return {
    sessions: days.size,
    up,
    bestPct: best ? best.pct : null,
    bestLabel: best ? best.label : null,
    daysAgo: last ? Math.max(0, todayIndex(now) - dayIndex(last)) : null,
  };
};

/* ------------------------------------------------------------ les manches -- */

// Qui gagne : la plus grande valeur, ou la plus PETITE quand `lower` (la séance la plus récente). Égalité ou
// valeur absente d'un côté comme de l'autre : personne.
const winnerOf = (a, b, lower = false) => {
  const okA = Number.isFinite(a);
  const okB = Number.isFinite(b);
  if (!okA && !okB) return null;
  if (okA && !okB) return 'a';
  if (!okA && okB) return 'b';
  if (a === b) return null;
  if (lower) return a < b ? 'a' : 'b';
  return a > b ? 'a' : 'b';
};

// Un zéro des deux côtés n'est pas une manche jouée (deux blocs jamais lancés ne « gagnent » rien).
const zeroBoth = (a, b) => (a || 0) === 0 && (b || 0) === 0;

export const agoText = (days) => {
  if (!Number.isFinite(days)) return '—';
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return 'Hier';
  if (days < 14) return `${days} j`;
  if (days < 60) return `${Math.round(days / 7)} sem.`;
  return `${Math.round(days / 30.4)} mois`;
};

const pctText = (p) => (Number.isFinite(p) ? `+${String(Math.round(p * 10) / 10).replace('.', ',')} %` : '—');
const loadText = (w) => (Number.isFinite(w) ? `${formatLoad(w)} kg` : '—');

/** Les manches du volume prévu : [{ id, label, aText, bText, winner }]. */
export const volumeRounds = (va, vb) => [
  { id: 'exercises', label: 'Exercices', a: va.exercises, b: vb.exercises },
  { id: 'sets', label: 'Séries', a: va.sets, b: vb.sets },
  { id: 'avgLoad', label: 'Charge moyenne', a: va.avgLoad, b: vb.avgLoad, text: loadText },
].map((r) => ({
  id: r.id,
  label: r.label,
  aText: r.text ? r.text(r.a) : String(r.a ?? 0),
  bText: r.text ? r.text(r.b) : String(r.b ?? 0),
  winner: zeroBoth(r.a, r.b) ? null : winnerOf(r.a ?? NaN, r.b ?? NaN),
}));

/** Les manches de la progression : [{ id, label, aText, bText, winner, sub? }]. */
export const progressRounds = (pa, pb) => [
  { id: 'sessions', label: 'Séances notées', aText: String(pa.sessions), bText: String(pb.sessions), winner: zeroBoth(pa.sessions, pb.sessions) ? null : winnerOf(pa.sessions, pb.sessions) },
  { id: 'up', label: 'Exercices qui montent', aText: String(pa.up), bText: String(pb.up), winner: zeroBoth(pa.up, pb.up) ? null : winnerOf(pa.up, pb.up) },
  {
    id: 'best',
    label: 'Plus belle hausse',
    aText: pctText(pa.bestPct),
    bText: pctText(pb.bestPct),
    aSub: pa.bestLabel || '',
    bSub: pb.bestLabel || '',
    winner: winnerOf(pa.bestPct ?? NaN, pb.bestPct ?? NaN),
  },
  {
    id: 'recent',
    label: 'Dernière séance',
    aText: agoText(pa.daysAgo),
    bText: agoText(pb.daysAgo),
    winner: winnerOf(pa.daysAgo ?? NaN, pb.daysAgo ?? NaN, true),
  },
];

/** Le score : manches gagnées par chacun. */
export const scoreOf = (rounds) =>
  (rounds || []).reduce(
    (s, r) => ({ a: s.a + (r.winner === 'a' ? 1 : 0), b: s.b + (r.winner === 'b' ? 1 : 0) }),
    { a: 0, b: 0 }
  );

/** La phrase sous le score : jamais de perdant nommé, seulement qui mène. */
export const verdictText = (score, nameA, nameB) => {
  const { a, b } = score || { a: 0, b: 0 };
  if (a === 0 && b === 0) return 'Le match commence à la première séance';
  if (a === b) return `Égalité, ${a} ${a > 1 ? 'manches' : 'manche'} partout`;
  const lead = a > b ? nameA : nameB;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return `${lead} mène ${hi} à ${lo}`;
};
