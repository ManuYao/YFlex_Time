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

import { WEIGHT_MAX, cleanReps, dayOf, exerciseKey } from './loadAdviceShape';
import { aboutLoad, chartPoints, formatLoad, spanWords, summarizeSeries } from './loadSeriesShape';

// Étiquettes montrées dans la fiche (liste pleine largeur) ; les autres sont comptées (« +2 autres »).
export const PREVIEW_TAGS = 3;

const byDay = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);

// ── Charges PAR BLOC (retour du 11/12/2026 : « chaque donnée doit être indépendante ») ──
// La courbe d'un bloc ne doit lire que les séances de CE bloc : « Poulie deux cordes » à 12 kg dans
// un bloc et à 15,5 kg dans un autre font deux courbes, jamais une seule qui monte de 12 à 15,5.
// Elles sont rangées dans un stockage à part (lib/blockLoads.js), une ligne par (bloc, exercice, jour) :
//   { blk, key, label, category, weight, day }   blk = identifiant du bloc du Planning
// Le journal du conseil et l'historique du Profil (par exercice, tous blocs confondus) ne changent pas.
export const BLOCK_KEEP_DAYS = 730; // 2 ans
export const BLOCK_KEEP_MAX = 3000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS_B = 86400000;

/** Clé de recherche d'un exercice DANS un bloc. */
export const blockSeriesKey = (blockId, key) => `${blockId}|${key}`;

const validBlockRow = (e) =>
  e &&
  typeof e.blk === 'string' &&
  e.blk.length > 0 &&
  typeof e.key === 'string' &&
  e.key.length > 0 &&
  typeof e.label === 'string' &&
  Number.isFinite(e.weight) &&
  e.weight > 0 &&
  e.weight <= WEIGHT_MAX &&
  typeof e.day === 'string' &&
  DAY_RE.test(e.day);

const cleanBlockRow = (e) => {
  const row = {
    blk: e.blk,
    key: e.key,
    label: e.label.slice(0, 60),
    category: typeof e.category === 'string' ? e.category : null,
    weight: Math.round(e.weight * 10) / 10,
    day: e.day,
  };
  const reps = cleanReps(e.reps);
  return reps ? { ...row, reps } : row;
};

// Une ligne par (bloc, exercice, jour) : la plus récente de la liste l'emporte ; plus de 2 ans : retirée ;
// au-delà de BLOCK_KEEP_MAX lignes : les plus anciennes partent.
const pruneBlockRows = (list, now) => {
  const byId = new Map();
  list.forEach((e) => byId.set(`${e.blk}@${e.key}@${e.day}`, e));
  const cutoff = dayOf(now - BLOCK_KEEP_DAYS * DAY_MS_B);
  const recent = [...byId.values()].filter((e) => e.day >= cutoff).sort(byDay);
  return recent.length > BLOCK_KEEP_MAX ? recent.slice(recent.length - BLOCK_KEEP_MAX) : recent;
};

/** Relecture du stockage : tout ce qui n'a pas la bonne forme est jeté sans bruit. */
export const sanitizeBlockRows = (raw, now = Date.now()) =>
  Array.isArray(raw) ? pruneBlockRows(raw.filter(validBlockRow).map(cleanBlockRow), now) : [];

/**
 * Ajoute les exercices faits aujourd'hui, chacun lié à SON bloc.
 * `items` : { blockId, label, category, weight, reps? } (la charge de l'étiquette du Planning).
 */
export const addBlockRows = (list, items, now = Date.now()) => {
  const day = dayOf(now);
  const added = (items || [])
    .map((it) => ({
      blk: typeof it?.blockId === 'string' ? it.blockId : '',
      key: exerciseKey(it || {}),
      label: String(it?.label ?? '').trim(),
      category: it?.category ?? null,
      weight: Number(it?.weight),
      reps: it?.reps,
      day,
    }))
    .filter(validBlockRow)
    .map(cleanBlockRow);
  return pruneBlockRows([...(list || []), ...added], now);
};

// ── Rattrapage du passé (retour du 11/12/2026 : « j'utilise ce bloc depuis 2 mois, le Profil a la courbe, pas la fiche ») ──
// Avant le 11/12, les charges étaient rangées par exercice seulement (journal du conseil, historique long du
// Profil) : aucune ligne ne disait de quel bloc elle venait. On les rattache après coup à un bloc du Planning :
//  - l'exercice n'est que dans UN bloc : c'est lui ;
//  - il est dans plusieurs blocs : on garde celui qui est planifié le MÊME jour de la semaine que la séance,
//    à condition qu'il n'y en ait qu'un ; sinon on ne devine pas et la ligne reste de côté ;
//  - un exercice qui n'est plus dans aucun bloc : de côté aussi.
// Les lignes déjà rangées par bloc (vraies, enregistrées depuis le 11/12) ne sont jamais remplacées.
const BACKFILL_DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Jour de la semaine d'un 'AAAA-MM-JJ' (clé du Planning : 'mon'…'sun'). */
const weekdayKeyOf = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return BACKFILL_DAY_KEYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};

/**
 * Lignes par bloc reconstruites depuis l'historique par exercice.
 * `history` : lignes { key, label, category, weight, day, reps? } ; `planning` : { mon: { blocks: [...] }, ... }.
 * Rend { rows, matched, skipped } ; `rows` est prêt pour `mergeBackfill`.
 */
export const backfillBlockRows = (history, planning) => {
  const owners = new Map(); // clé d'exercice → [{ blockId, dayKey }]
  Object.keys(planning || {}).forEach((dayKey) => {
    const blocks = planning[dayKey]?.blocks;
    if (!Array.isArray(blocks)) return;
    blocks.forEach((b) => {
      if (!b || typeof b.id !== 'string') return;
      const seen = new Set();
      (b.tags || []).forEach((t) => {
        if (!t?.label) return;
        const key = exerciseKey(t);
        if (seen.has(key)) return;
        seen.add(key);
        const list = owners.get(key) || [];
        list.push({ blockId: b.id, dayKey });
        owners.set(key, list);
      });
    });
  });
  const rows = [];
  let skipped = 0;
  (history || []).forEach((e) => {
    if (!e || typeof e.key !== 'string' || typeof e.day !== 'string' || !DAY_RE.test(e.day)) return;
    const list = owners.get(e.key);
    let blockId = null;
    if (list && list.length === 1) blockId = list[0].blockId;
    else if (list && list.length > 1) {
      const same = list.filter((o) => o.dayKey === weekdayKeyOf(e.day));
      if (same.length === 1) blockId = same[0].blockId;
    }
    if (!blockId) {
      skipped += 1;
      return;
    }
    rows.push({ blk: blockId, key: e.key, label: e.label, category: e.category ?? null, weight: e.weight, reps: e.reps, day: e.day });
  });
  return { rows: sanitizeBlockRows(rows), matched: rows.length, skipped };
};

/** Fusionne le rattrapage dans les lignes existantes : une ligne déjà rangée par bloc l'emporte toujours. */
export const mergeBackfill = (existing, backfilled, now = Date.now()) =>
  pruneBlockRows([...(backfilled || []), ...(existing || [])], now);

/**
 * Historique rangé par exercice : Map clé → points triés par jour. Une ligne qui porte un bloc (`blk`)
 * est rangée sous la clé de CE bloc (`blockSeriesKey`) ; une ligne sans bloc sous la clé de l'exercice.
 */
export const indexSeries = (entries) => {
  const map = new Map();
  (entries || []).forEach((e) => {
    if (!e || typeof e.key !== 'string' || !Number.isFinite(e.weight)) return;
    const k = typeof e.blk === 'string' && e.blk ? blockSeriesKey(e.blk, e.key) : e.key;
    let list = map.get(k);
    if (!list) {
      list = [];
      map.set(k, list);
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
export const blockEvolution = (tags, index, blockId) => {
  const list = Array.isArray(tags) ? tags : [];
  const seen = new Set();
  let best = null;
  let tracked = 0;
  let up = 0;
  const sets = totalSets(list);
  const exercises = list.filter((t) => t?.label).length;
  list.forEach((tag) => {
    if (!tag?.label) return;
    const key = exerciseKey(tag);
    if (seen.has(key)) return;
    seen.add(key);
    const pts = index && index.get(blockId ? blockSeriesKey(blockId, key) : key);
    if (!pts || pts.length < 2) return;
    const s = summarizeSeries(pts);
    tracked += 1;
    if (s.gain > 0) up += 1;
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
      sets,
      exercises,
      tracked,
      up,
    };
  }
  const tag = list.find((t) => t?.label && plannedWeight(t) != null);
  if (tag) return { kind: 'weight', label: tag.label, category: tag.category ?? null, last: plannedWeight(tag), sets, exercises };
  return { kind: 'empty', sets, exercises };
};

/** Le total des séries réglées d'un bloc (un exercice sans séries réglées ne compte pas). */
export const totalSets = (tags) =>
  (Array.isArray(tags) ? tags : []).reduce((n, t) => {
    const k = Number(t?.sets);
    return n + (t?.label && Number.isFinite(k) && k > 0 ? Math.floor(k) : 0);
  }, 0);

// « 22 séries · 6 exercices » : le chiffre de départ d'un bloc qui n'a pas encore d'évolution.
const setsText = (ev) => {
  const n = ev.sets || 0;
  const ex = ev.exercises || 0;
  return {
    big: `${n} ${n > 1 ? 'séries' : 'série'}`,
    caption: ex > 1 ? `${ex} exercices` : 'au total',
    sub: '',
    curve: false,
  };
};

/** Les mots de la case Évolution : { big, caption, sub, curve }. */
export const evolutionText = (ev) => {
  if (!ev || ev.kind === 'empty') {
    if (ev && ev.sets > 0) return setsText(ev);
    return { big: '—', caption: 'Ajoute des séries', sub: '', curve: false };
  }
  // Pas d'évolution (charges seulement prévues, ou rien qui monte) : le nombre de séries du bloc.
  // Jamais un mot sur une baisse.
  if (ev.kind === 'weight' || !(ev.up > 0)) {
    if (ev.sets > 0) return setsText(ev);
    if (ev.kind === 'weight') return { big: `${formatLoad(ev.last)} kg`, caption: 'Charge prévue', sub: ev.label, curve: false };
    return { big: `${formatLoad(ev.last)} kg`, caption: 'Charge actuelle', sub: ev.label, curve: true };
  }
  // Évolution : combien d'exercices du bloc ont monté (et non le plus gros saut d'un seul).
  return { big: `${ev.up} ${ev.up > 1 ? 'exercices' : 'exercice'}`, caption: ev.up > 1 ? 'ont monté' : 'a monté', sub: ev.label, curve: true };
};

/**
 * La liste de la feuille Évolution : UNE ligne par exercice du bloc qui a au moins une séance notée
 * (dans l'ordre du bloc, un exercice répété n'apparaît qu'une fois), chacune avec sa propre courbe.
 */
export const curveRows = (tags, index, blockId) => {
  const rows = [];
  const seen = new Set();
  (tags || []).forEach((tag) => {
    if (!tag?.label) return;
    const key = exerciseKey(tag);
    if (seen.has(key)) return;
    seen.add(key);
    const pts = index && index.get(blockId ? blockSeriesKey(blockId, key) : key);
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
export const adviceText = (adv) => `${adv.label} : essaie ${aboutLoad(adv.suggested)} kg à la prochaine séance.`;
