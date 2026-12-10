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
 * Ce qu'on ne sait PAS : les répétitions. Une hausse de charge est un bon signe de
 * force, mais 60 kg × 5 n'est pas 60 kg × 12. Une vraie estimation de force
 * (charge × (1 + répétitions / 30)) demandera de noter les répétitions plus tard.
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

/** Les points (jour, charge) d'UN exercice, du plus ancien au plus récent. */
export const seriesFor = (entries, key) =>
  (entries || [])
    .filter((e) => e.key === key)
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .map((e) => ({ day: e.day, weight: e.weight }));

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

export { exerciseKey };
