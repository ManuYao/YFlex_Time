// Activités montrées sur le profil public (09/12/2026) : règles PURES, sans React Native ni réseau
// (test Node : E:\ftb\ambiance\tools\test-activity-share.mjs).
//
// Principe : dans le mode partage (le crayon du Profil), chaque carte d'« Activité » peut être montrée aux
// autres, comme les autres blocs, mais seulement jusqu'à ACTIVITY_SHARE_MAX cartes (pour ne pas surcharger
// le profil de la personne). On n'envoie QUE des chiffres de graphique (pas de texte libre) : les titres
// viennent d'ici, côté lecteur, jamais du serveur. Tout ce qui est reçu est revérifié (nombre de valeurs,
// bornes, identifiants connus) : on ne fait jamais confiance à une ligne de la base.

import { ACTIVITY_VIEW_IDS } from './activityViews';

// « Quelques stats » au choix (demande du 09/12/2026) : les cartes d'Activité, le poids et, pour un
// abonné, le temps sous tension se partagent ce plafond.
export const ACTIVITY_SHARE_MAX = 4;
export const ACTIVITY_BLOCK_PREFIX = 'activity:';
// Stats montrables qui ne sont pas des vues d'Activité : le poids (éteint par défaut, comme tout) et
// le temps sous tension (Premium : jamais envoyé par quelqu'un qui n'est plus abonné).
export const EXTRA_SHARE_IDS = ['weight', 'tension'];
export const PREMIUM_SHARE_IDS = ['tension'];

// Ce que le LECTEUR affiche pour chaque vue (titres à la 3ᵉ personne : c'est l'activité de quelqu'un d'autre).
export const ACTIVITY_SHARE_META = {
  volume: { kind: 'bars', title: 'Volume de séances', subtitle: '8 dernières semaines' },
  weekDays: { kind: 'bars', title: 'Sa semaine, jour par jour', subtitle: 'Exercices par jour · semaine en cours' },
  calendar: { kind: 'heat', title: 'Calendrier d’entraînement', subtitle: 'Une case = un jour · plus c’est clair, plus il s’est entraîné' },
  weekday: { kind: 'bars', title: 'Son jour fort', subtitle: 'Séances par jour de la semaine' },
  dayPart: { kind: 'bars', title: 'Son moment préféré', subtitle: 'À quel moment de la journée il s’entraîne' },
  activeDays: { kind: 'bars', title: 'Jours actifs par semaine', subtitle: '8 dernières semaines' },
  duration: { kind: 'bars', fmt: 'duration', title: 'Durée d’une séance', subtitle: 'Durée moyenne d’une séance, semaine par semaine' },
  formats: { kind: 'rows', title: 'Répartition des formats', subtitle: 'Exercice par exercice' },
  monthly: { kind: 'bars', title: 'Comparatif mensuel', subtitle: '6 derniers mois' },
  weight: { kind: 'bars', fmt: 'kg', title: 'Son poids', subtitle: 'Ses dernières pesées' },
  tension: { kind: 'bars', fmt: 'duration', title: 'Son temps sous tension', subtitle: 'Effort réel, repos exclus · 4 dernières semaines' },
};

const MODE_IDS = ['amrap', 'basic', 'emom', 'tabata', 'mix'];
const MAX_BARS = 12;
const MAX_WEEKS = 20;

export const isActivityId = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(ACTIVITY_SHARE_META, id);

/** Clé de bloc du mode partage pour une vue (« activity:volume »). */
export const activityBlockKey = (id) => `${ACTIVITY_BLOCK_PREFIX}${id}`;

/** L'id de la vue d'une clé de bloc, ou null si ce n'est pas une activité. */
export const activityIdOfBlock = (key) =>
  typeof key === 'string' && key.startsWith(ACTIVITY_BLOCK_PREFIX) && isActivityId(key.slice(ACTIVITY_BLOCK_PREFIX.length))
    ? key.slice(ACTIVITY_BLOCK_PREFIX.length)
    : null;

/** Les ids choisis : connus, sans doublon, ACTIVITY_SHARE_MAX au plus (dans l'ordre du choix). */
export const sanitizeActivityIds = (ids, max = ACTIVITY_SHARE_MAX) => {
  const out = [];
  for (const id of Array.isArray(ids) ? ids : []) {
    if (!isActivityId(id) || out.includes(id)) continue;
    out.push(id);
    if (out.length >= max) break;
  }
  return out;
};

// Éditeur de visibilité (10/12/2026) : en mode partage, on ne monte pas toutes les cartes d'un coup. Un filtre
// rapide (Tout / Montrées / Cachées) puis SHARE_PAGE_FIRST cartes, et « Plus » en ajoute SHARE_PAGE_STEP.
export const SHARE_FILTERS = ['all', 'on', 'off'];
export const SHARE_PAGE_FIRST = 3;
export const SHARE_PAGE_STEP = 2;

export const sanitizeShareFilter = (f) => (SHARE_FILTERS.includes(f) ? f : 'all');

/**
 * Les vues à lister pour un filtre. `frozenOn` = les ids montrés AU MOMENT où le filtre a été choisi : une carte
 * qu'on vient de montrer ou de cacher reste à sa place (elle ne saute pas hors de la liste sous le doigt).
 */
export const filterShareViews = (views, filter, frozenOn) => {
  const list = Array.isArray(views) ? views : [];
  const on = new Set(Array.isArray(frozenOn) ? frozenOn : []);
  const f = sanitizeShareFilter(filter);
  if (f === 'on') return list.filter((v) => on.has(v.id));
  if (f === 'off') return list.filter((v) => !on.has(v.id));
  return list;
};

/** Combien de cartes montrer après un appui sur « Plus » (jamais plus que le total). */
export const nextShareLimit = (limit, total, step = SHARE_PAGE_STEP) =>
  Math.min(Math.max(0, total), Math.max(SHARE_PAGE_FIRST, limit) + step);

/** Nombre de cartes que « Plus » ajoutera (0 = le bouton disparaît). */
export const shareMoreCount = (limit, total, step = SHARE_PAGE_STEP) =>
  Math.max(0, Math.min(step, total - Math.max(SHARE_PAGE_FIRST, limit)));

/** Reste-t-il de la place pour montrer une activité de plus ? */
export const canAddActivity = (ids) => sanitizeActivityIds(ids).length < ACTIVITY_SHARE_MAX;

const num = (value, min, max, decimals = 0) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const k = 10 ** decimals;
  return Math.max(min, Math.min(max, Math.round(n * k) / k));
};

const intAt = (value, min, max) => {
  const n = num(value, min, max, 0);
  return n === null ? null : n;
};

/**
 * Une activité à envoyer / à afficher, revérifiée. `raw` = { id, data, labels, hi } (barres),
 * { id, weeks } (calendrier) ou { id, rows } (formats). Rend null si c'est inutilisable.
 */
export const sanitizeActivity = (raw) => {
  if (!raw || typeof raw !== 'object' || !isActivityId(raw.id)) return null;
  const meta = ACTIVITY_SHARE_META[raw.id];
  if (meta.kind === 'bars') {
    if (!Array.isArray(raw.data) || raw.data.length < 2 || raw.data.length > MAX_BARS) return null;
    const data = raw.data.map((v) => num(v, 0, 100000, 1));
    if (data.some((v) => v === null)) return null;
    const labels =
      Array.isArray(raw.labels) && raw.labels.length === data.length
        ? raw.labels.map((l) => String(l ?? '').slice(0, 8))
        : [];
    const hi = Number.isInteger(raw.hi) && raw.hi >= 0 && raw.hi < data.length ? raw.hi : data.length - 1;
    return { id: raw.id, data, labels, hi };
  }
  if (meta.kind === 'heat') {
    if (!Array.isArray(raw.weeks) || raw.weeks.length < 1 || raw.weeks.length > MAX_WEEKS) return null;
    const weeks = [];
    for (const w of raw.weeks) {
      if (!Array.isArray(w) || w.length !== 7) return null;
      const col = w.map((v) => intAt(v, 0, 3));
      if (col.some((v) => v === null)) return null;
      weeks.push(col);
    }
    return { id: raw.id, weeks };
  }
  if (meta.kind === 'rows') {
    if (!Array.isArray(raw.rows)) return null;
    const rows = [];
    for (const r of raw.rows) {
      if (!r || !MODE_IDS.includes(r.id) || rows.some((x) => x.id === r.id)) continue;
      const count = intAt(r.count, 0, 1000000);
      if (count === null || count <= 0) continue;
      rows.push({ id: r.id, count });
    }
    return rows.length ? { id: raw.id, rows } : null;
  }
  return null;
};

/** Une liste d'activités reçue ou à envoyer : valides, sans doublon, ACTIVITY_SHARE_MAX au plus. */
export const sanitizeActivities = (list, max = ACTIVITY_SHARE_MAX) => {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const a = sanitizeActivity(raw);
    if (!a || out.some((x) => x.id === a.id)) continue;
    out.push(a);
    if (out.length >= max) break;
  }
  return out;
};

/** Une vue d'« Activité » (lib/activityViews.js) → ce qu'on peut envoyer, ou null. */
export const packActivityView = (view) => {
  if (!view || !isActivityId(view.id)) return null;
  const meta = ACTIVITY_SHARE_META[view.id];
  if (meta.kind === 'bars' && view.chart) {
    return sanitizeActivity({ id: view.id, data: view.chart.data, labels: view.chart.labels, hi: view.chart.highlight });
  }
  if (meta.kind === 'heat' && view.heat) return sanitizeActivity({ id: view.id, weeks: view.heat.weeks });
  if (meta.kind === 'rows' && Array.isArray(view.rows)) {
    return sanitizeActivity({ id: view.id, rows: view.rows.map((r) => ({ id: r.id, count: r.count })) });
  }
  return null;
};

/** Toutes les vues du moment → { id: activité envoyable }. */
export const packActivityViews = (views) => {
  const out = {};
  for (const v of Array.isArray(views) ? views : []) {
    const packed = packActivityView(v);
    if (packed) out[v.id] = packed;
  }
  return out;
};

/**
 * Les stats montrables hors vues d'Activité, prêtes à envoyer : { weight?, tension? }.
 *  - `weights` = pesées locales [{ at, kg }] (on n'envoie que les 12 dernières, et seulement s'il y en a 2) ;
 *  - `tension` = stats.tension (lib/profileStats.js), seulement pour un abonné.
 * Rien n'est envoyé tant que la personne n'a pas choisi la carte (voir buildProfileRow).
 */
export const packExtraShares = ({ weights = [], stats = null, isPremium = false } = {}) => {
  const out = {};
  const kgs = (Array.isArray(weights) ? weights : [])
    .filter((w) => w && Number.isFinite(Number(w.at)) && Number.isFinite(Number(w.kg)))
    .sort((a, b) => a.at - b.at)
    .slice(-12)
    .map((w) => Number(w.kg));
  const weight = sanitizeActivity({ id: 'weight', data: kgs });
  if (weight) out.weight = weight;
  const weekly = stats && stats.tension && Array.isArray(stats.tension.weekly) ? stats.tension.weekly : null;
  if (isPremium && weekly && weekly.length >= 2 && weekly.some((v) => Number(v) > 0)) {
    const labels = weekly.map((_, i) => (i === weekly.length - 1 ? 'Sem.' : `S-${weekly.length - 1 - i}`));
    const tension = sanitizeActivity({ id: 'tension', data: weekly, labels, hi: weekly.length - 1 });
    if (tension) out.tension = tension;
  }
  return out;
};

// Garde-fou de cohérence : chaque vue de lib/activityViews.js doit avoir son entrée ici (voir le test).
export const ACTIVITY_SHARE_COVERS_ALL_VIEWS = ACTIVITY_VIEW_IDS.every(isActivityId);
