/**
 * « Match des blocs » du Planning, version refaite (demande du 16/12/2026 : « le menu me plaît pas, je veux
 * quelque chose de beaucoup plus compréhensible et utile » ; maquette validée le même jour).
 * PUR : ni React ni stockage, testé en Node (E:\ftb\ambiance\tools\test-block-match.mjs).
 *
 * Plus de « VS », plus de score, plus de manches : les DEUX blocs choisis sont lus ENSEMBLE, comme un seul bloc.
 * Six cartes, chacune avec un gros chiffre :
 *  - LE TOTAL : la somme des dernières charges notées des exercices des 2 blocs, séance après séance ;
 *  - LES MAXIMUMS : la plus lourde charge de chaque exercice, « les 2 blocs confondus » ;
 *  - LE CORPS : les groupes musculaires que les 2 blocs travaillent (hexagone, un tracé par bloc) ;
 *  - CHAQUE BLOC : la part de chacun dans le total ;
 *  - LES SEMAINES : dans quelles semaines chaque bloc a été noté ;
 *  - LES CONSEILS (Premium) : conseil de charge et groupes absents des 2 blocs.
 * Tout est lu dans les charges rangées PAR BLOC (lib/blockLoads.js, `indexSeries`) : les charges PRÉVUES du
 * Planning, notées à la fin d'une séance MIX lancée depuis le Planning (ce n'est pas un tonnage réel).
 *
 * Règle de ton (la même que la fiche d'un bloc) : jamais un mot sur une BAISSE de charge, jamais un mot qui
 * juge un bloc ou une semaine sans séance. « Conseil indicatif, pas un avis médical. »
 */

import { exerciseKey } from './loadAdviceShape';
import { blockAccentCategory, blockSeriesKey } from './blockCardShape';
import { formatLoad } from './loadSeriesShape';
import { monotonePath } from './curvePaths';

// Groupes dessinés sur le corps (lib/bodyMap.js BODY_GROUP_IDS) : copiés ici pour rester pur sans dépendre du
// dessin. Le test vérifie qu'ils restent identiques.
export const MATCH_BODY_GROUPS = ['pecs', 'dos', 'epaules', 'abdos', 'jambes'];

// Les 6 sommets de l'hexagone, dans l'ordre de la maquette (le cardio se lit à part des muscles).
export const MATCH_AXES = ['pecs', 'dos', 'jambes', 'epaules', 'abdos', 'cardio'];

// Noms courts des groupes d'origine ; un groupe perso garde son libellé (remis en casse de phrase par l'écran).
const SHORT_NAMES = { pecs: 'Pecs', dos: 'Dos', jambes: 'Jambes', epaules: 'Épaules', abdos: 'Abdos', cardio: 'Cardio' };
export const shortGroupName = (id, fallbackLabel = '') => {
  if (SHORT_NAMES[id]) return SHORT_NAMES[id];
  const s = String(fallbackLabel ?? '').trim().toLocaleLowerCase('fr-FR');
  return s ? s.charAt(0).toLocaleUpperCase('fr-FR') + s.slice(1) : 'Autre';
};

// « les pecs », « le dos » : pour les phrases. `plural` sert à accorder « arrive / arrivent ».
const WORDS = {
  pecs: { def: 'les pecs', plural: true },
  dos: { def: 'le dos', plural: false },
  jambes: { def: 'les jambes', plural: true },
  epaules: { def: 'les épaules', plural: true },
  abdos: { def: 'les abdos', plural: true },
  cardio: { def: 'le cardio', plural: false },
};
const capital = (s) => s.charAt(0).toLocaleUpperCase('fr-FR') + s.slice(1);

const DAY_MS = 86400000;
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_ABBR = ['JANV', 'FÉVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC'];
const f1 = (n) => (Math.round(n * 10) / 10).toString();
const round1 = (n) => Math.round(n * 10) / 10;

const dayIndex = (day) => {
  const [y, m, d] = String(day).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};
const todayIndex = (now) => {
  const t = new Date(now);
  return Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY_MS);
};
// Lundi de la semaine d'un jour (index de jour ; le 1ᵉʳ janvier 1970 était un jeudi).
const mondayOf = (idx) => idx - ((idx + 3) % 7);

/** « 19 octobre » */
export const dayWords = (day) => {
  const [, m, d] = String(day).split('-').map(Number);
  return `${d} ${MONTHS[m - 1] || ''}`.trim();
};
/** « 19 OCT » */
export const dayAxis = (day) => {
  const [, m, d] = String(day).split('-').map(Number);
  return `${d} ${MONTHS_ABBR[m - 1] || ''}`.trim();
};

// Les noms viennent de la personne : jamais d'astérisques (ils servent à mettre un passage en avant).
const clean = (name) => String(name ?? '').replace(/\*/g, '').trim() || 'Bloc';

// « Pecs, Dos et Jambes » : une liste lisible.
export const joinWords = (words) => {
  const list = (words || []).filter(Boolean);
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} et ${list[list.length - 1]}`;
};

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
 * Les deux blocs lus ensemble à l'ouverture : ceux demandés s'ils existent encore ; sinon les deux premiers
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

/* ------------------------------------------------------ les exercices -- */

// Les exercices d'un bloc qui ont au moins une charge notée (un exercice répété n'est lu qu'une fois).
// `pts` : [{ day, weight }] triés par jour (lib/blockCardShape.js indexSeries).
const blockExercises = (block, index) => {
  const out = [];
  const seen = new Set();
  (block?.tags || []).forEach((tag) => {
    if (!tag?.label) return;
    const key = exerciseKey(tag);
    if (seen.has(key)) return;
    seen.add(key);
    const pts = index ? index.get(blockSeriesKey(block.id, key)) : null;
    if (!pts || !pts.length) return;
    out.push({ key, label: tag.label, category: tag.category ?? null, blockId: block.id, pts });
  });
  return out;
};

// Dernière charge notée au plus tard ce jour-là (les points sont triés par jour).
const weightAt = (pts, day) => {
  let w = null;
  for (const p of pts) {
    if (p.day <= day) w = p.weight;
    else break;
  }
  return w;
};

/* -------------------------------------------------------------- le total -- */

/**
 * LE TOTAL des 2 blocs, séance après séance : { kind, points, first, last, gain, count, up, since, until, share }.
 *  - on ne suit que les exercices notés dès la PREMIÈRE séance notée de leur bloc (un exercice ajouté plus tard
 *    ferait sauter la courbe sans que personne n'ait rien soulevé de plus) ;
 *  - la courbe commence le jour où les 2 blocs ont chacun une charge notée ;
 *  - chaque jour vaut la somme des dernières charges notées de chaque exercice à cette date ;
 *  - `gain` = dernier total − premier total (0 s'il n'a pas monté : jamais un mot sur une baisse) ;
 *  - `up` = exercices dont la charge a monté ; `count` = exercices suivis ;
 *  - `share` = par bloc, { id, last, gain } (pour l'anneau).
 * `kind` : 'empty' (rien noté), 'single' (un seul jour : pas de courbe), 'series'.
 */
export const matchTotal = (blocks, index) => {
  const all = (blocks || []).flatMap((b) => blockExercises(b, index));
  if (!all.length) return { kind: 'empty' };
  const firstDay = {};
  all.forEach((e) => {
    if (!firstDay[e.blockId] || e.pts[0].day < firstDay[e.blockId]) firstDay[e.blockId] = e.pts[0].day;
  });
  const included = all.filter((e) => e.pts[0].day === firstDay[e.blockId]);
  const since = Object.values(firstDay).reduce((m, d) => (d > m ? d : m), '');
  const days = new Set([since]);
  included.forEach((e) => e.pts.forEach((p) => p.day >= since && days.add(p.day)));
  const points = [...days]
    .sort()
    .map((day) => ({ day, value: round1(included.reduce((s, e) => s + (weightAt(e.pts, day) ?? 0), 0)) }));
  const first = points[0].value;
  const last = points[points.length - 1].value;
  let up = 0;
  const per = new Map();
  included.forEach((e) => {
    const start = weightAt(e.pts, since) ?? 0;
    const end = e.pts[e.pts.length - 1].weight;
    if (end > start) up += 1;
    const cur = per.get(e.blockId) || { id: e.blockId, last: 0, gain: 0 };
    cur.last = round1(cur.last + end);
    cur.gain = round1(cur.gain + Math.max(0, end - start));
    per.set(e.blockId, cur);
  });
  const share = (blocks || []).map((b) => per.get(b.id) || { id: b.id, last: 0, gain: 0 });
  const total = share.reduce((s, x) => s + x.last, 0);
  return {
    kind: points.length >= 2 ? 'series' : 'single',
    points,
    first,
    last,
    gain: Math.max(0, round1(last - first)),
    count: included.length,
    up,
    since,
    until: points[points.length - 1].day,
    share: share.map((x) => ({ ...x, pct: total > 0 ? Math.round((x.last / total) * 100) : 0 })),
  };
};

// Le plus petit pas « rond » qui tient en 3 intervalles.
const AXIS_STEPS = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
const axisFor = (min, max) => {
  const range = Math.max(1, max - min);
  const step = AXIS_STEPS.find((s) => range / s <= 3) ?? 1000;
  let lo = Math.floor(min / step) * step;
  let hi = Math.ceil(max / step) * step;
  if (hi - lo < step) hi = lo + step;
  if (lo === min && min > 0) lo = Math.max(0, lo - step);
  return { lo, hi, step };
};

/**
 * La courbe du total, au format que dessine `LinesBig` (components/common/BigCharts.js) : une seule courbe or,
 * l'aire dessous, le dernier point mis en avant avec sa pastille, l'axe à gauche (qui ne part pas de zéro :
 * c'est la hausse qu'on veut voir), les deux dates en bas.
 */
export const matchCurveGeometry = (points, W = 302, H = 190) => {
  const L = 30;
  const R = 14;
  const T = 34;
  const B = 24;
  const pw = W - L - R;
  const ph = H - T - B;
  const n = points.length;
  const vals = points.map((p) => p.value);
  const { lo, hi, step } = axisFor(Math.min(...vals), Math.max(...vals));
  const xOf = (i) => L + (n > 1 ? (i / (n - 1)) * pw : pw / 2);
  const yOf = (v) => T + ph - ((v - lo) / (hi - lo)) * ph;
  const baseY = yOf(lo);
  const dot = (x, y, r) => `M${f1(x - r)} ${f1(y)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const d = monotonePath(vals.map((v, i) => ({ x: xOf(i), y: yOf(v) })));
  const px = xOf(n - 1);
  const py = yOf(vals[n - 1]);
  const yt = [];
  for (let v = lo + step; v <= hi + 1e-9; v += step) yt.push({ text: formatLoad(v), top: f1(yOf(v) - 6) });
  const clampLeft = (x) => Math.max(0, Math.min(W - 48, x - 24));
  return {
    W,
    H,
    grid: yt.map((t) => `M${L} ${f1(Number(t.top) + 6)} H${W - R}`).join(' '),
    base: `M${L} ${f1(baseY)} H${W - R}`,
    others: [],
    active: {
      id: 'total',
      color: '#F0C954',
      label: 'Total',
      d,
      area: `${d} L${f1(xOf(n - 1))} ${f1(baseY)} L${f1(xOf(0))} ${f1(baseY)} Z`,
      peakIdx: n - 1,
      peakValue: formatLoad(vals[n - 1]),
      halo: dot(px, py, 10),
      peak: dot(px, py, 5),
    },
    pill: { left: f1(Math.max(0, Math.min(W - 52, px - 26))), top: f1(py - 36 < 0 ? py + 12 : py - 36) },
    yt,
    xt: [
      { text: dayAxis(points[0].day), left: f1(clampLeft(xOf(0))), hot: false },
      { text: dayAxis(points[n - 1].day), left: f1(clampLeft(px)), hot: true },
    ],
  };
};

/** Les mots du total : { hero, unit, note } (la phrase est vide tant qu'il n'y a rien à dire de vrai). */
export const totalText = (t) => {
  if (!t || t.kind === 'empty') return null;
  const nWord = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  const tracked = `${nWord(t.count, 'exercice suivi', 'exercices suivis')}`;
  if (t.kind === 'single') {
    return {
      hero: `${formatLoad(t.last)} kg`,
      unit: 'TOTAL DE TES CHARGES',
      note: { tone: 'flat', text: `Première séance notée : **${tracked}**. La courbe se dessine dès la deuxième.` },
    };
  }
  const note =
    t.up > 0
      ? { tone: 'up', text: `**${t.up} ${t.up > 1 ? 'exercices' : 'exercice'} sur ${t.count}** ${t.up > 1 ? 'ont' : 'a'} pris de la charge depuis le ${dayWords(t.since)}.` }
      : { tone: 'flat', text: `**${tracked}** depuis le ${dayWords(t.since)}. Le total se lit sur la dernière charge notée de chacun.` };
  return { hero: `${formatLoad(t.last)} kg`, unit: 'TOTAL DE TES CHARGES', gain: t.gain > 0 ? `+${formatLoad(t.gain)} kg` : null, note };
};

/** Ce que montre la carte du Planning : le gros chiffre (la hausse si elle existe, sinon le total) et sa légende. */
export const cardText = (t, nBlocks = 2) => {
  if (!t || t.kind === 'empty') return null;
  const of = `sur le total de tes ${nBlocks} blocs`;
  if (t.kind === 'series' && t.gain > 0) return { big: `+${formatLoad(t.gain)} kg`, caption: of };
  return { big: `${formatLoad(t.last)} kg`, caption: `au total de tes ${nBlocks} blocs` };
};

/* ---------------------------------------------------------- les maximums -- */

// Un record « récent » : atteint dans les 14 derniers jours, au-dessus de ce qui avait été noté avant.
export const RECENT_DAYS = 14;

/**
 * LES MAXIMUMS : la plus lourde charge notée de chaque exercice des 2 blocs, CONFONDUS (un exercice présent dans
 * les deux blocs n'a qu'une ligne). Du plus lourd au plus léger.
 * Chaque ligne : { key, label, category, max, first, gain, origin, recent } ; `origin` = id du bloc, ou 'both'.
 * Rend { rows, top, recentCount }.
 */
export const matchMaxima = (blocks, index, now = Date.now()) => {
  const by = new Map();
  (blocks || []).forEach((b) => {
    blockExercises(b, index).forEach((e) => {
      let m = by.get(e.key);
      if (!m) {
        m = { key: e.key, label: e.label, category: e.category, blocks: new Set(), pts: [] };
        by.set(e.key, m);
      }
      m.blocks.add(e.blockId);
      m.pts.push(...e.pts);
    });
  });
  const today = todayIndex(now);
  const rows = [...by.values()].map((m) => {
    const pts = [...m.pts].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
    const max = pts.reduce((x, p) => Math.max(x, p.weight), 0);
    const maxDay = [...pts].reverse().find((p) => p.weight === max).day;
    const before = pts.filter((p) => p.day < maxDay);
    const beatEarlier = before.length > 0 && before.every((p) => p.weight < max);
    return {
      key: m.key,
      label: m.label,
      category: m.category,
      max: round1(max),
      first: round1(pts[0].weight),
      gain: Math.max(0, round1(max - pts[0].weight)),
      origin: m.blocks.size > 1 ? 'both' : [...m.blocks][0],
      recent: beatEarlier && today - dayIndex(maxDay) <= RECENT_DAYS,
    };
  });
  rows.sort((a, b) => b.max - a.max || a.label.localeCompare(b.label, 'fr'));
  return { rows, top: rows[0] || null, recentCount: rows.filter((r) => r.recent).length };
};

/** La phrase du bas des maximums (vide s'il n'y a rien de vrai à dire). */
export const maximaNote = (m) => {
  if (!m || !m.rows.length) return null;
  if (m.recentCount > 0) {
    return { tone: 'up', text: `**${m.recentCount} ${m.recentCount > 1 ? 'records' : 'record'}** ces ${RECENT_DAYS} derniers jours.` };
  }
  return { tone: 'flat', text: 'Chaque maximum se lit sur la charge la plus lourde notée, dans les 2 blocs.' };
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

// Le groupe le plus travaillé d'un bloc parmi les sommets (le premier de la liste en cas d'égalité), ou null.
const topGroup = (sets) => {
  let best = null;
  let bestN = 0;
  MATCH_AXES.forEach((id) => {
    if ((sets[id] || 0) > bestN) {
      best = id;
      bestN = sets[id];
    }
  });
  return best;
};

/**
 * LE CORPS : l'hexagone des 2 blocs. { worked, total, hasSets, radar, topA, topB, missing }.
 * `radar` a la forme attendue par `radarGeometry` (lib/analysisBig.js) : le 1ᵉʳ tracé (bloc A) est plein en or, le
 * 2ᵉ (bloc B) en pointillé blanc. Les valeurs passent par une racine carrée (0,1 à 1) : un bloc qui travaille un
 * seul groupe dessine quand même une forme, pas une aiguille.
 */
export const matchBody = (blockA, blockB) => {
  const a = setsByGroup(blockA?.tags);
  const b = setsByGroup(blockB?.tags);
  const peak = Math.max(6, ...MATCH_AXES.map((id) => Math.max(a[id] || 0, b[id] || 0)));
  const scale = (v) => (v > 0 ? 0.1 + 0.9 * Math.sqrt(Math.min(1, v / peak)) : 0);
  const worked = MATCH_BODY_GROUPS.filter((id) => (a[id] || 0) + (b[id] || 0) > 0);
  return {
    worked: worked.length,
    total: MATCH_BODY_GROUPS.length,
    hasSets: worked.length > 0 || (a.cardio || 0) + (b.cardio || 0) > 0,
    radar: {
      axes: MATCH_AXES.map((id) => ({ id, short: shortGroupName(id) })),
      scaleMax: 1,
      series: [{ values: MATCH_AXES.map((id) => scale(a[id] || 0)) }, { values: MATCH_AXES.map((id) => scale(b[id] || 0)) }],
    },
    topA: topGroup(a),
    topB: topGroup(b),
    missing: MATCH_BODY_GROUPS.filter((id) => !worked.includes(id)),
  };
};

/** La phrase du corps : comment les 2 blocs se complètent. Jamais un reproche pour un groupe absent. */
export const bodyNote = (body, nameA, nameB) => {
  if (!body || !body.hasSets) return null;
  const A = clean(nameA);
  const B = clean(nameB);
  let text;
  if (body.topA && body.topB && body.topA !== body.topB) {
    text = `**${A}** porte ${WORDS[body.topA].def}, **${B}** ${WORDS[body.topB].def} : ils se complètent.`;
  } else if (body.topA || body.topB) {
    text = `Tes 2 blocs travaillent surtout **${WORDS[body.topA || body.topB].def}**.`;
  } else {
    return null;
  }
  const rest = body.missing.length
    ? ` Pas encore dans ces 2 blocs : ${joinWords(body.missing.map((id) => shortGroupName(id)))}.`
    : ' À eux deux, ils couvrent tout le corps.';
  return { tone: body.missing.length ? 'flat' : 'up', text: text + rest };
};

/* ------------------------------------------------------- chaque bloc -- */

/**
 * CHAQUE BLOC, de son côté : la part de chacun dans le total (anneau de 60 graduations, `lit` = graduations pour
 * le bloc A) et, par bloc, son total et sa hausse. Rend null sans total.
 */
export const matchShares = (total, blocks) => {
  if (!total || total.kind === 'empty' || !total.share) return null;
  const sum = total.share.reduce((s, x) => s + x.last, 0);
  if (!(sum > 0)) return null;
  const rows = total.share.map((x, i) => ({
    id: x.id,
    name: clean(blocks[i]?.name),
    last: x.last,
    gain: x.gain,
    pct: x.pct,
    exercises: blockExercisesCount(blocks[i]),
  }));
  const a = rows[0]?.last || 0;
  return { rows, lit: Math.round((a / sum) * 60), total: round1(sum) };
};

const blockExercisesCount = (block) => new Set((block?.tags || []).filter((t) => t?.label).map((t) => exerciseKey(t))).size;

/** La phrase de la part de chaque bloc : un constat, jamais un jugement. */
export const sharesNote = (shares) => {
  if (!shares || shares.rows.length < 2) return null;
  const [a, b] = shares.rows;
  const gap = Math.abs(a.pct - b.pct);
  if (gap <= 6) return { tone: 'flat', text: `Tes 2 blocs pèsent **presque pareil** dans le total (${a.pct} % et ${b.pct} %).` };
  const big = a.pct > b.pct ? a : b;
  return { tone: 'flat', text: `**${big.name}** pèse **${big.pct} %** du total : ce sont les charges réglées dans chaque bloc qui font la part.` };
};

/* ---------------------------------------------------------- les semaines -- */

export const GRID_WEEKS = 12;

/**
 * LES SEMAINES : dans quelles semaines chaque bloc a eu une séance notée. Une ligne par bloc, une case par semaine
 * (12 au plus, la dernière = la semaine en cours). Cases : 'done' (notée), 'miss' (rien noté), 'none' (avant le
 * 1ᵉʳ jour noté du bloc : ne compte pas), 'pending' (semaine en cours, pas encore notée : ne compte pas).
 * Rend { weeks, rows, done, possible } ou null s'il y a moins de 2 semaines à montrer.
 */
export const matchWeeks = (blocks, index, now = Date.now()) => {
  const perBlock = (blocks || []).map((b) => {
    const days = new Set();
    blockExercises(b, index).forEach((e) => e.pts.forEach((p) => days.add(p.day)));
    return { id: b.id, name: clean(b.name), days };
  });
  const starts = perBlock.filter((x) => x.days.size).map((x) => mondayOf(dayIndex([...x.days].sort()[0])));
  if (!starts.length) return null;
  const cur = mondayOf(todayIndex(now));
  const first = Math.max(Math.min(...starts), cur - (GRID_WEEKS - 1) * 7);
  const weeks = Math.round((cur - first) / 7) + 1;
  if (weeks < 2) return null;
  let done = 0;
  let possible = 0;
  const rows = perBlock.map((x) => {
    const weeksDone = new Set([...x.days].map((d) => mondayOf(dayIndex(d))));
    const own = x.days.size ? mondayOf(dayIndex([...x.days].sort()[0])) : Infinity;
    const cells = [];
    for (let w = first; w <= cur; w += 7) {
      if (weeksDone.has(w)) {
        cells.push('done');
        done += 1;
        possible += 1;
      } else if (w < own) cells.push('none');
      else if (w === cur) cells.push('pending');
      else {
        cells.push('miss');
        possible += 1;
      }
    }
    return { id: x.id, name: x.name, cells };
  });
  return { weeks, rows, done, possible };
};

/** La phrase des semaines : jamais de reproche pour une case vide. */
export const weeksNote = (w) => {
  if (!w || !w.possible) return null;
  if (w.done === w.possible) return { tone: 'up', text: `Tes blocs sont notés **chaque semaine** depuis ${w.weeks} semaines.` };
  return { tone: 'flat', text: `Tes blocs ont été notés **${w.done} fois sur ${w.possible}** semaines possibles.` };
};

/* ------------------------------------------------------------ les conseils -- */

/**
 * LES CONSEILS (Premium) : { lines: [{ tone, text }] } — jamais plus de 3 lignes.
 *  - le conseil de charge (lib/progression.js, `adviceByTag` : { [tagId]: { suggested, weight } }) : 2 au plus ;
 *  - un groupe absent des 2 blocs mais prévu un autre jour : « Les jambes arrivent jeudi. » ;
 *  - ce que fait travailler le jour (ou les 2 blocs).
 * `all` = tous les blocs vivants (pour savoir où arrive un groupe absent).
 */
export const matchAdvice = (blocks, adviceByTag, all = []) => {
  const lines = [];
  const pair = blocks || [];
  const done = new Set();
  pair.forEach((b) =>
    (b?.tags || []).forEach((t) => {
      const a = adviceByTag?.[t?.id];
      if (!a || !t.label || done.has(t.label) || done.size >= 2) return;
      done.add(t.label);
      lines.push({
        tone: 'up',
        text: `**${t.label}** : ${formatLoad(a.weight)} kg depuis 3 séances. Essaie **${formatLoad(a.suggested)} kg** la prochaine fois.`,
      });
    })
  );
  const body = matchBody(pair[0], pair[1]);
  if (body.worked > 0 && lines.length < 3) {
    const sameDay = pair.length === 2 && pair[0].dayKey && pair[0].dayKey === pair[1].dayKey;
    const names = joinWords(MATCH_BODY_GROUPS.filter((id) => body.radar && !body.missing.includes(id)).map((id) => shortGroupName(id).toLocaleLowerCase('fr-FR')));
    lines.push({ tone: 'flat', text: `${sameDay ? `Ton ${pair[0].dayLong.toLocaleLowerCase('fr-FR')}` : 'Ces 2 blocs'} ${sameDay ? 'fait' : 'font'} travailler **${names}**.` });
  }
  if (lines.length < 3) {
    const ids = new Set(pair.map((b) => b.id));
    const elsewhere = body.missing
      .map((g) => {
        const hit = (all || []).find((b) => !ids.has(b.id) && (b.tags || []).some((t) => t?.label && t.category === g));
        return hit ? { g, day: hit.dayLong.toLocaleLowerCase('fr-FR') } : null;
      })
      .filter(Boolean)[0];
    if (elsewhere) {
      const w = WORDS[elsewhere.g];
      lines.push({ tone: 'flat', text: `${capital(w.def)} ${w.plural ? 'arrivent' : 'arrive'} **${elsewhere.day}**.` });
    }
  }
  return { lines: lines.slice(0, 3) };
};
