/**
 * Historique LONG des charges + calculs de progression par exercice (PUR : ni
 * React ni stockage, testé en Node — voir lib/loadHistory.js pour le stockage).
 *
 * Pourquoi un second journal : le journal du conseil (lib/loadAdviceShape.js)
 * n'oublie rien d'utile pour dire « tu peux monter », mais il jette tout après 120
 * jours. Pour une courbe de progression (Profil, plus tard) il faut des mois, voire
 * des années. Les deux journaux ont la MÊME forme de ligne et ne se gênent pas :
 * le conseil reste exactement comme avant.
 *
 * Ligne : { key, label, category, weight, day } (voir loadAdviceShape.js ; une ligne
 * par exercice et par jour, la plus récente gagne).
 *
 * Répétitions : facultatives (champ `reps` de la ligne, saisi sur la fiche de l'exercice
 * du Planning). Une hausse de charge est un bon signe de force, mais 60 kg × 5 n'est
 * pas 60 kg × 12 : avec les répétitions, estimateOneRM / strengthPoints donnent une
 * courbe de FORCE estimée (charge × (1 + répétitions / 30)). Sans répétitions, la
 * courbe de charge seule reste valable. Ce sont des valeurs PRÉVUES (celles du
 * Planning), pas mesurées série par série.
 */

import { dayOf, exerciseKey, sanitizeEntries } from './loadAdviceShape';

export const HISTORY_KEEP_DAYS = 730; // 2 ans
export const HISTORY_KEEP_MAX = 3000; // ~300 Ko au pire (≈ 100 octets par ligne)

const DAY_MS = 86400000;

// Numéro de jour comparable (sans heure d'été) d'un 'AAAA-MM-JJ'.
const dayIndex = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

const dayFromIndex = (idx) => {
  const d = new Date(idx * DAY_MS);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
};

/**
 * Plafonne l'historique : lignes de plus de 2 ans retirées, puis, au-delà de
 * HISTORY_KEEP_MAX lignes, les plus anciennes. Triées de la plus ancienne à la plus récente.
 */
export const pruneHistory = (list, now = Date.now()) => {
  const cutoff = dayOf(now - HISTORY_KEEP_DAYS * DAY_MS);
  const recent = (list || []).filter((e) => e.day >= cutoff);
  recent.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return recent.length > HISTORY_KEEP_MAX ? recent.slice(recent.length - HISTORY_KEEP_MAX) : recent;
};

/**
 * Fusionne des lignes (par exemple le journal du conseil) dans l'historique long.
 * Même exercice + même jour : la ligne reçue (`incoming`) remplace l'ancienne.
 * Tout ce qui n'a pas la bonne forme est jeté sans bruit.
 */
export const mergeHistory = (history, incoming, now = Date.now()) =>
  pruneHistory(sanitizeEntries([...(history || []), ...(incoming || [])]), now);

/** Relecture du stockage : forme vérifiée, plafonds appliqués. */
export const sanitizeHistory = (raw, now = Date.now()) =>
  Array.isArray(raw) ? pruneHistory(sanitizeEntries(raw), now) : [];

/** Les points (jour, charge[, répétitions]) d'UN exercice, du plus ancien au plus récent. */
export const seriesFor = (entries, key) =>
  (entries || [])
    .filter((e) => e.key === key)
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .map((e) => (e.reps ? { day: e.day, weight: e.weight, reps: e.reps } : { day: e.day, weight: e.weight }));

// Au-delà de 12 répétitions la formule devient trop approximative (l'endurance prend le
// dessus sur la force) : pas d'estimation, la ligne reste dans la courbe de charge.
export const E1RM_MAX_REPS = 12;

/**
 * Force estimée (charge maximale sur 1 répétition) par la formule d'Epley :
 * charge × (1 + répétitions / 30), arrondie au demi-kilo. 1 répétition = la charge
 * elle-même. null sans répétitions, sans charge, ou au-dessus de E1RM_MAX_REPS.
 */
export const estimateOneRM = (weight, reps) => {
  if (!(weight > 0) || !Number.isFinite(reps) || reps < 1 || reps > E1RM_MAX_REPS) return null;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 2) / 2;
};

/**
 * Courbe de FORCE d'un exercice : les mêmes points que seriesFor, mais seulement ceux
 * qui ont des répétitions estimables, avec `weight` = la force estimée (donc
 * summarizeSeries, weeklyBest, lastDays se branchent dessus tels quels). La charge réelle
 * et les répétitions restent dans `load` et `reps`.
 * Monter les répétitions à charge égale fait monter cette courbe : c'est voulu.
 */
export const strengthPoints = (entries, key) =>
  seriesFor(entries, key)
    .map((p) => ({ day: p.day, weight: estimateOneRM(p.weight, p.reps), load: p.weight, reps: p.reps }))
    .filter((p) => p.weight != null);

/**
 * Les exercices qui ont assez de points pour une courbe, le plus récemment fait
 * d'abord (puis le plus fréquent). Le libellé est celui de la dernière ligne.
 */
export const exercisesIn = (entries, { minPoints = 2 } = {}) => {
  const byKey = new Map();
  (entries || []).forEach((e) => {
    const cur = byKey.get(e.key) || { key: e.key, label: e.label, category: e.category, count: 0, lastDay: '' };
    cur.count += 1;
    if (e.day >= cur.lastDay) {
      cur.lastDay = e.day;
      cur.label = e.label;
      cur.category = e.category;
    }
    byKey.set(e.key, cur);
  });
  return [...byKey.values()]
    .filter((x) => x.count >= minPoints)
    .sort((a, b) => (a.lastDay < b.lastDay ? 1 : a.lastDay > b.lastDay ? -1 : b.count - a.count));
};

/**
 * Pour un graphique lisible sur de longues périodes : la charge la plus haute de
 * chaque semaine (semaine du lundi, jour = ce lundi).
 */
export const weeklyBest = (points) => {
  const byWeek = new Map();
  (points || []).forEach((p) => {
    const idx = dayIndex(p.day);
    // 1970-01-01 était un jeudi : (idx + 3) % 7 = 0 pour un lundi.
    const monday = idx - ((idx + 3) % 7);
    const cur = byWeek.get(monday);
    if (!cur || p.weight > cur.weight) byWeek.set(monday, { day: dayFromIndex(monday), weight: p.weight });
  });
  return [...byWeek.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
};

/** Ne garde que les `days` derniers jours (par rapport à `now`). */
export const lastDays = (points, days, now = Date.now()) => {
  const cutoff = dayOf(now - days * DAY_MS);
  return (points || []).filter((p) => p.day >= cutoff);
};

/**
 * Le bilan d'une courbe, ou null s'il n'y a rien.
 *  - `steps` : les paliers = les jours où la charge a MONTÉ par rapport à la séance d'avant.
 *  - `best` : la plus haute charge et le premier jour où elle a été atteinte.
 *  - `gain` : dernière charge moins première charge (négatif = on a baissé : normal après une pause).
 *  - `stalledDays` : jours depuis le dernier palier (ou depuis le début s'il n'y en a pas).
 */
export const summarizeSeries = (points) => {
  if (!points || !points.length) return null;
  const first = points[0];
  const last = points[points.length - 1];

  let best = points[0];
  const steps = [];
  for (let i = 1; i < points.length; i++) {
    if (points[i].weight > best.weight) best = points[i];
    if (points[i].weight > points[i - 1].weight) {
      steps.push({ day: points[i].day, from: points[i - 1].weight, to: points[i].weight });
    }
  }

  const lastStepDay = steps.length ? steps[steps.length - 1].day : first.day;
  const gain = Math.round((last.weight - first.weight) * 10) / 10;
  return {
    sessions: points.length,
    first,
    last,
    best: { weight: best.weight, day: best.day },
    gain,
    gainPct: first.weight > 0 ? Math.round((gain / first.weight) * 1000) / 10 : 0,
    spanDays: dayIndex(last.day) - dayIndex(first.day),
    steps,
    stalledDays: dayIndex(last.day) - dayIndex(lastStepDay),
    trend: gain > 0 ? 'up' : gain < 0 ? 'down' : 'flat',
  };
};

const kg = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
/** « 62,5 » : une charge à l'écran (virgule, jamais « .0 »). */
export const formatLoad = kg;
/** « ~62,5 » : une charge PROPOSÉE par l’app. Le « ~ » (à peu près) dit que ce n’est pas un ordre : la charge
 *  reste au choix de la personne (22/12/2026). Toute charge proposée passe par ici, jamais par `formatLoad`. */
export const aboutLoad = (n) => `~${kg(n)}`;

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « 12 déc. » (ou « 12 déc. 2026 » avec `withYear`) pour un 'AAAA-MM-JJ' ; '' si illisible. */
export const formatDayShort = (day, withYear = false) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || '');
  if (!m) return '';
  const month = MONTHS_SHORT[Number(m[2]) - 1];
  if (!month) return '';
  return `${Number(m[3])} ${month}${withYear ? ` ${m[1]}` : ''}`;
};

// Au-delà de ce nombre de points, le graphique ne montre que la meilleure charge de chaque semaine.
export const CHART_MAX_POINTS = 40;
export const chartPoints = (points, max = CHART_MAX_POINTS) =>
  (points || []).length > max ? weeklyBest(points) : points || [];

/**
 * Axe vertical d'un graphique : { min, max } arrondis à la grille de 2,5 kg qui ENCADRENT les valeurs,
 * pour que les chiffres de l'échelle soient les vraies lignes du graphique (le point le plus haut tombe
 * SUR la ligne du haut, le plus bas SUR celle du bas). Une courbe plate (une seule valeur) reçoit
 * un cran de marge de chaque côté.
 */
export const chartAxis = (lo, hi, step = 2.5) => {
  let min = Math.floor(lo / step + 1e-9) * step;
  let max = Math.ceil(hi / step - 1e-9) * step;
  if (max <= min) {
    min -= step;
    max += step;
  }
  return { min: Math.round(min * 10) / 10, max: Math.round(max * 10) / 10 };
};

// Durée en mots simples : jours, semaines, mois, ans.
export const spanWords = (days) => {
  if (days < 14) return `${days} jour${days > 1 ? 's' : ''}`;
  if (days < 60) return `${Math.round(days / 7)} semaines`;
  if (days < 730) return `${Math.round(days / 30.4)} mois`;
  return `${Math.round(days / 365)} ans`;
};

/**
 * « Squat : 60 → 70 kg en 2 mois ». null si la charge n'a pas monté ou s'il n'y a
 * qu'une séance : on ne commente jamais une baisse (reprise, pause : c'est normal)
 * et on ne fait rien dire à une seule valeur.
 */
export const progressSentence = (label, summary) => {
  if (!summary || summary.sessions < 2 || summary.gain <= 0 || summary.spanDays < 1) return null;
  return `${label} : ${kg(summary.first.weight)} → ${kg(summary.last.weight)} kg en ${spanWords(summary.spanDays)}`;
};

/**
 * « Squat : force estimée 69 → 78 kg en 3 mois », à partir du bilan d'une courbe de force
 * (strengthPoints + summarizeSeries). Mêmes règles que progressSentence : jamais de phrase
 * sur une baisse ni sur une seule valeur. Dit « estimée » : ce n'est pas une charge soulevée.
 */
export const strengthSentence = (label, summary) => {
  if (!summary || summary.sessions < 2 || summary.gain <= 0 || summary.spanDays < 1) return null;
  return `${label} : force estimée ${kg(summary.first.weight)} → ${kg(summary.last.weight)} kg en ${spanWords(summary.spanDays)}`;
};

export { exerciseKey };
