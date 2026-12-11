/**
 * Fiche d'un bloc du Planning (PUR : ni React ni stockage, testé en Node). Trois morceaux :
 *  - la case « Évolution » (à gauche de la fiche) : un exercice « vedette » du bloc, sa hausse de charge,
 *    sa mini-courbe ;
 *  - les étiquettes en petit (4 visibles, le reste dans la feuille qui s'ouvre au toucher) ;
 *  - la « proposition » : le conseil de charge (Premium, lib/loadAdviceShape.js) quand il y en a un.
 *
 * Légèreté (demande du 11/12/2026 : « plus on met d'étiquettes, plus ça ne doit pas surcharger ») :
 * l'historique des charges est lu UNE fois par page et rangé par exercice (`indexSeries`) ; chaque
 * fiche ne fait ensuite que des recherches dans cet index. Aucune animation par étiquette.
 *
 * Règle de ton : on ne dit jamais un mot sur une BAISSE de charge (reprise, pause : c'est normal).
 */

import { exerciseKey } from './loadAdviceShape';
import { chartPoints, formatLoad, spanWords, summarizeSeries } from './loadSeriesShape';

// Étiquettes montrées dans la fiche (liste pleine largeur) ; les autres sont comptées (« +2 autres »).
export const PREVIEW_TAGS = 3;

const byDay = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);

/** Historique long (lignes { key, day, weight }) rangé par exercice : Map clé → points triés par jour. */
export const indexSeries = (entries) => {
  const map = new Map();
  (entries || []).forEach((e) => {
    if (!e || typeof e.key !== 'string' || !Number.isFinite(e.weight)) return;
    let list = map.get(e.key);
    if (!list) {
      list = [];
      map.set(e.key, list);
    }
    list.push({ day: e.day, weight: e.weight });
  });
  map.forEach((list) => list.sort(byDay));
  return map;
};

// Charge prévue d'une étiquette : 0 = poids du corps (jamais une courbe de charge), absent = pas réglée.
const plannedWeight = (tag) => {
  const w = Number(tag?.weight);
  return Number.isFinite(w) && w > 0 ? w : null;
};

/** Les étiquettes visibles dans la fiche et le nombre de celles qui restent cachées. */
export const previewTags = (tags, max = PREVIEW_TAGS) => {
  const list = Array.isArray(tags) ? tags : [];
  return { shown: list.slice(0, max), extra: Math.max(0, list.length - max) };
};

/** Le groupe musculaire le plus fréquent d'un bloc (le premier en cas d'égalité), ou null. */
export const blockAccentCategory = (tags) => {
  const counts = new Map();
  (tags || []).forEach((t) => {
    if (t?.category) counts.set(t.category, (counts.get(t.category) || 0) + 1);
  });
  let best = null;
  let bestN = 0;
  counts.forEach((n, id) => {
    if (n > bestN) {
      best = id;
      bestN = n;
    }
  });
  return best;
};

/**
 * L'exercice « vedette » d'un bloc, pour la case Évolution. Parmi les exercices qui ont au moins
 * 2 séances notées : celui dont la charge a le plus monté (en %), sinon le plus suivi. Sans courbe :
 * la charge prévue du premier exercice réglé ; sinon rien.
 */
export const blockEvolution = (tags, index) => {
  const list = Array.isArray(tags) ? tags : [];
  const seen = new Set();
  let best = null;
  list.forEach((tag) => {
    if (!tag?.label) return;
    const key = exerciseKey(tag);
    if (seen.has(key)) return;
    seen.add(key);
    const pts = index && index.get(key);
    if (!pts || pts.length < 2) return;
    const s = summarizeSeries(pts);
    const score = (s.gain > 0 ? 1000 + s.gainPct : 0) + s.sessions;
    if (!best || score > best.score) best = { score, tag, pts, s };
  });
  if (best) {
    return {
      kind: 'series',
      label: best.tag.label,
      category: best.tag.category ?? null,
      points: chartPoints(best.pts),
      gain: best.s.gain,
      spanDays: best.s.spanDays,
      last: best.s.last.weight,
    };
  }
  const tag = list.find((t) => t?.label && plannedWeight(t) != null);
  if (tag) return { kind: 'weight', label: tag.label, category: tag.category ?? null, last: plannedWeight(tag) };
  return { kind: 'empty' };
};

/** Les mots de la case Évolution : { big, caption, sub, curve }. */
export const evolutionText = (ev) => {
  if (!ev || ev.kind === 'empty') return { big: '—', caption: 'Ajoute une charge', sub: '', curve: false };
  if (ev.kind === 'weight') {
    return { big: `${formatLoad(ev.last)} kg`, caption: 'Charge prévue', sub: ev.label, curve: false };
  }
  if (ev.gain > 0) {
    return { big: `+${formatLoad(ev.gain)} kg`, caption: `en ${spanWords(ev.spanDays)}`, sub: ev.label, curve: true };
  }
  return { big: `${formatLoad(ev.last)} kg`, caption: 'Charge actuelle', sub: ev.label, curve: true };
};

/**
 * La liste de la feuille Évolution : UNE ligne par exercice du bloc qui a au moins une séance notée
 * (dans l'ordre du bloc, un exercice répété n'apparaît qu'une fois), chacune avec sa propre courbe.
 */
export const curveRows = (tags, index) => {
  const rows = [];
  const seen = new Set();
  (tags || []).forEach((tag) => {
    if (!tag?.label) return;
    const key = exerciseKey(tag);
    if (seen.has(key)) return;
    seen.add(key);
    const pts = index && index.get(key);
    if (!pts || !pts.length) return;
    const s = summarizeSeries(pts);
    rows.push({
      key,
      label: tag.label,
      category: tag.category ?? null,
      points: chartPoints(pts),
      sessions: pts.length,
      first: pts[0].weight,
      last: pts[pts.length - 1].weight,
      gain: s.gain,
      spanDays: s.spanDays,
    });
  });
  return rows;
};

/** Les mots d'une ligne de la feuille Évolution : { value, caption }. */
export const rowText = (row) => {
  if (row.sessions < 2) return { value: `${formatLoad(row.last)} kg`, caption: 'Une séance notée' };
  if (row.gain > 0) {
    return { value: `${formatLoad(row.first)} → ${formatLoad(row.last)} kg`, caption: `en ${spanWords(row.spanDays)}` };
  }
  return { value: `${formatLoad(row.last)} kg`, caption: `${row.sessions} séances` };
};

/** Le conseil de charge du bloc (le premier trouvé) : { tagId, label, suggested, weight, extra }, ou null. */
export const blockAdvice = (tags, adviceByTag) => {
  if (!adviceByTag) return null;
  let first = null;
  let n = 0;
  (tags || []).forEach((t) => {
    const a = adviceByTag[t?.id];
    if (!a) return;
    n += 1;
    if (!first) first = { tagId: t.id, label: t.label, suggested: a.suggested, weight: a.weight };
  });
  return first ? { ...first, extra: n - 1 } : null;
};

/**
 * Le réglage d'une étiquette sur une ligne : « 12 kg · 4 séries », « Poids du corps · 3 séries »,
 * « 12 kg · 4 × 8 » (4 séries de 8 répétitions), « 8 rép. » (répétitions seules), ou ''.
 */
export const tagDetailText = (tag) => {
  const parts = [];
  const w = Number(tag?.weight);
  if (tag?.weight != null && Number.isFinite(w)) parts.push(w > 0 ? `${formatLoad(w)} kg` : 'Poids du corps');
  if (tag?.sets && tag?.reps) parts.push(`${tag.sets} × ${tag.reps}`);
  else if (tag?.sets) parts.push(`${tag.sets} séries`);
  else if (tag?.reps) parts.push(`${tag.reps} rép.`);
  return parts.join(' · ');
};

/** La phrase de la proposition. */
export const adviceText = (adv) => `${adv.label} : essaie ${formatLoad(adv.suggested)} kg à la prochaine séance.`;
