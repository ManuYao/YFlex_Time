/**
 * Zone « PROGRESSION » du Profil : au lieu de montrer tous les exercices d'un coup, on en met
 * TROIS en avant, tirés une fois par jour, plus une carte « aujourd'hui » quand des charges ont
 * bougé dans la journée (PUR : ni React ni stockage, testé en Node).
 *
 * Données : les lignes de l'historique long des charges (lib/loadHistory.js), une par exercice et
 * par jour : { key, label, category, weight, day[, reps] } (voir lib/loadSeriesShape.js).
 *
 * Les trois regards :
 *  - « carries » (le plus pratiqué) : l'exercice fait le plus souvent ces 30 derniers jours ;
 *  - « climbs » (ça monte) : la plus belle hausse de charge sur les 60 derniers jours ;
 *  - « stalls » (ça stagne) : la même charge depuis 3 semaines ou plus, sur 3 séances ou plus.
 * Un exercice n'apparaît que dans UNE carte du jour. Le tirage est le même toute la journée
 * (il dépend seulement de la date) et change le lendemain.
 *
 * Jour calendaire (minuit à minuit) partout, comme le reste de l'historique des charges.
 */

import { dayOf } from './loadAdviceShape';
import { formatLoad, lastDays, seriesFor, spanWords, summarizeSeries } from './loadSeriesShape';

const DAY_MS = 86400000;

export const MIN_POINTS = 3; // en dessous, une « progression » ne veut rien dire
export const RECENT_DAYS = 60; // un exercice pas fait depuis 2 mois n'est pas proposé
export const CARRIES_DAYS = 30;
export const STALL_DAYS = 21;
export const POOL_SIZE = 3; // le tirage du jour se fait parmi les 3 meilleurs candidats d'une carte
export const TODAY_MAX = 4; // courbes au plus sur la carte « aujourd'hui »
export const TODAY_POINTS = 6; // points de chaque courbe de la carte « aujourd'hui »

// Ordre d'affichage des trois cartes, et ordre dans lequel elles « réclament » un exercice
// (la hausse d'abord : c'est la plus parlante, un exercice n'est jamais montré deux fois).
export const KIND_ORDER = ['carries', 'climbs', 'stalls'];
const CLAIM_ORDER = ['climbs', 'stalls', 'carries'];

export const KIND_TITLES = {
  carries: 'Le plus pratiqué',
  climbs: 'Ça monte',
  stalls: 'Ça stagne',
};

const dayIndex = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

// Petit hachage stable d'un texte (même texte = même nombre, sur tous les téléphones).
export const hashString = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h >>> 0;
};

// Regroupe les lignes par exercice : { key, label, category, points (du plus ancien au plus récent) }.
const groupByExercise = (entries) => {
  const keys = new Map();
  (entries || []).forEach((e) => {
    const cur = keys.get(e.key);
    if (!cur || e.day >= cur.lastDay) keys.set(e.key, { key: e.key, label: e.label, category: e.category, lastDay: e.day });
  });
  return [...keys.values()].map((meta) => ({ ...meta, points: seriesFor(entries, meta.key) }));
};

/**
 * La série de points « même charge » à la fin d'une courbe : { count, days } (séances et jours
 * depuis la première des séances à la charge actuelle), ou null s'il n'y a qu'une séance.
 */
export const flatRun = (points) => {
  if (!points || points.length < 2) return null;
  const last = points[points.length - 1];
  let i = points.length - 1;
  while (i > 0 && points[i - 1].weight === last.weight) i--;
  return { count: points.length - i, days: dayIndex(last.day) - dayIndex(points[i].day) };
};

/**
 * Les exercices candidats de chaque carte, du meilleur au moins bon :
 * { carries: [...], climbs: [...], stalls: [...] }. Chaque candidat :
 * { key, label, category, points, summary, count30, run, windowSummary }.
 */
export const candidatesFor = (entries, now = Date.now()) => {
  const recentCut = dayOf(now - RECENT_DAYS * DAY_MS);
  const carriesCut = dayOf(now - CARRIES_DAYS * DAY_MS);
  const all = groupByExercise(entries)
    .filter((g) => g.points.length >= MIN_POINTS && g.lastDay >= recentCut)
    .map((g) => {
      const windowPoints = lastDays(g.points, RECENT_DAYS, now);
      return {
        ...g,
        summary: summarizeSeries(g.points),
        windowSummary: summarizeSeries(windowPoints),
        count30: g.points.filter((p) => p.day >= carriesCut).length,
        run: flatRun(g.points),
      };
    });

  const byKey = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

  const carries = all
    .filter((x) => x.count30 >= 2)
    .sort((a, b) => b.count30 - a.count30 || (b.lastDay < a.lastDay ? -1 : b.lastDay > a.lastDay ? 1 : 0) || byKey(a, b));

  const climbs = all
    .filter((x) => x.windowSummary && x.windowSummary.sessions >= 2 && x.windowSummary.gain > 0)
    .sort((a, b) => b.windowSummary.gainPct - a.windowSummary.gainPct || b.windowSummary.gain - a.windowSummary.gain || byKey(a, b));

  const stalls = all
    .filter((x) => x.run && x.run.count >= MIN_POINTS && x.run.days >= STALL_DAYS)
    .sort((a, b) => b.run.days - a.run.days || byKey(a, b));

  return { carries, climbs, stalls };
};

/**
 * Les trois cartes du jour : [{ kind, ...candidat }], dans l'ordre d'affichage, une carte de
 * moins (ou plus) quand il n'y a personne pour la remplir. Le tirage dépend seulement de la
 * date : même résultat toute la journée, autre résultat le lendemain.
 */
export const pickDaily = (entries, now = Date.now()) => {
  const day = dayOf(now);
  const cands = candidatesFor(entries, now);
  const used = new Set();
  const chosen = {};
  CLAIM_ORDER.forEach((kind) => {
    const pool = cands[kind].filter((c) => !used.has(c.key)).slice(0, POOL_SIZE);
    if (!pool.length) return;
    const pick = pool[hashString(`${day}|${kind}`) % pool.length];
    used.add(pick.key);
    chosen[kind] = { kind, ...pick };
  });
  return KIND_ORDER.filter((k) => chosen[k]).map((k) => chosen[k]);
};

/** Une phrase simple sous la courbe d'une carte (jamais un mot sur autre chose que la carte). */
export const pickSentence = (pick) => {
  if (!pick) return null;
  if (pick.kind === 'carries') {
    const n = pick.count30;
    return `Fait ${n} fois ces 30 derniers jours.`;
  }
  if (pick.kind === 'climbs') {
    const s = pick.windowSummary;
    if (!s) return null;
    return `${formatLoad(s.first.weight)} → ${formatLoad(s.last.weight)} kg en ${spanWords(Math.max(1, s.spanDays))}.`;
  }
  if (pick.kind === 'stalls' && pick.run) {
    return `Même charge (${formatLoad(pick.points[pick.points.length - 1].weight)} kg) depuis ${spanWords(pick.run.days)}.`;
  }
  return null;
};

/**
 * La carte « aujourd'hui » : les exercices dont la charge a changé PAR RAPPORT À LA SÉANCE
 * D'AVANT, dans la journée calendaire en cours (hausses ET baisses). null s'il n'y en a aucun.
 * { day, moves: [{ key, label, category, from, to, delta, dir, points }] } : les hausses d'abord
 * (la plus grosse en tête), puis les baisses ; au plus TODAY_MAX.
 * `points` = les TODAY_POINTS derniers points, avec `rel` = la charge moins celle du premier point
 * (toutes les courbes partent de zéro : on les compare facilement, même à des charges très différentes).
 */
export const todayMoves = (entries, now = Date.now()) => {
  const day = dayOf(now);
  const moves = [];
  groupByExercise(entries).forEach((g) => {
    const n = g.points.length;
    if (n < 2) return;
    const today = g.points[n - 1];
    if (today.day !== day) return;
    const before = g.points[n - 2];
    const delta = Math.round((today.weight - before.weight) * 10) / 10;
    if (delta === 0) return;
    const window = g.points.slice(-TODAY_POINTS);
    const base = window[0].weight;
    moves.push({
      key: g.key,
      label: g.label,
      category: g.category,
      from: before.weight,
      to: today.weight,
      delta,
      dir: delta > 0 ? 'up' : 'down',
      points: window.map((p) => ({ day: p.day, weight: p.weight, rel: Math.round((p.weight - base) * 10) / 10 })),
    });
  });
  if (!moves.length) return null;
  moves.sort((a, b) => (a.dir === b.dir ? Math.abs(b.delta) - Math.abs(a.delta) : a.dir === 'up' ? -1 : 1) || (a.key < b.key ? -1 : 1));
  return { day, moves: moves.slice(0, TODAY_MAX) };
};

/** Titre de la carte « aujourd'hui » : un compliment si tout monte, un mot neutre sinon. */
export const todayTitle = (moves) =>
  moves && moves.length && moves.every((m) => m.dir === 'up') ? 'Tu as monté aujourd’hui' : 'Tes charges ont bougé aujourd’hui';

/** « ↑ +2,5 kg » / « ↓ −2,5 kg » : l'écart affiché sur une ligne de la carte « aujourd'hui ». */
export const formatDelta = (delta) =>
  `${delta > 0 ? '↑ +' : '↓ −'}${formatLoad(Math.abs(delta))} kg`;

/**
 * Donne une couleur différente à chaque courbe : la couleur du groupe musculaire, sauf si une
 * autre courbe l'a déjà prise (on prend alors la première couleur libre de `fallback`).
 */
export const dedupeColors = (colors, fallback) => {
  const used = new Set();
  return colors.map((c) => {
    let pick = c;
    if (used.has(pick)) pick = fallback.find((f) => !used.has(f)) || c;
    used.add(pick);
    return pick;
  });
};
