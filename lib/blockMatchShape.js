/**
 * « Match des blocs » du Planning (refait le 16/12/2026 : « le menu me plaît pas, je veux quelque chose de beaucoup
 * plus compréhensible et utile » ; maquette validée le même jour ; comparaison AUTOMATIQUE le soir même).
 * PUR : ni React ni stockage, testé en Node (E:\ftb\ambiance\tools\test-block-match.mjs).
 *
 * Plus de « VS », de score ni de choix de blocs : TOUS les blocs du jour affiché sont lus ensemble, automatiquement
 * (1 bloc, 2 blocs, 3 blocs… autant que le jour en a). Six cartes, chacune avec un gros chiffre :
 *  - LE TOTAL : la somme des dernières charges notées des exercices des blocs, séance après séance ;
 *  - LES MAXIMUMS : la plus lourde charge de chaque exercice, tous les blocs confondus ;
 *  - LE CORPS : les groupes musculaires que les blocs travaillent (hexagone, un tracé par bloc) ;
 *  - CHAQUE BLOC : la part de chacun dans le total (dès 2 blocs) ;
 *  - LES SEMAINES : dans quelles semaines chaque bloc a été noté ;
 *  - LES CONSEILS (Premium) : conseil de charge et groupes absents des blocs.
 * Tout est lu dans les charges rangées PAR BLOC (lib/blockLoads.js, `indexSeries`) : les charges PRÉVUES du
 * Planning, notées à la fin d'une séance MIX lancée depuis le Planning (ce n'est pas un tonnage réel).
 *
 * Règle de ton (la même que la fiche d'un bloc) : jamais un mot sur une BAISSE de charge, jamais un mot qui
 * juge un bloc ou une semaine sans séance. « Conseil indicatif, pas un avis médical. »
 */

import { exerciseKey } from './loadAdviceShape';
import { blockAccentCategory, blockSeriesKey } from './blockCardShape';
import { aboutLoad, formatLoad } from './loadSeriesShape';
import { closedPath, labelSide, monotonePath, polar, radarPoints } from './curvePaths';

// Groupes dessinés sur le corps (lib/bodyMap.js BODY_GROUP_IDS) : copiés ici pour rester pur sans dépendre du
// dessin. Le test vérifie qu'ils restent identiques.
export const MATCH_BODY_GROUPS = ['pecs', 'dos', 'epaules', 'abdos', 'jambes'];

// Les 6 sommets de l'hexagone, dans l'ordre de la maquette (le cardio se lit à part des muscles).
export const MATCH_AXES = ['pecs', 'dos', 'jambes', 'epaules', 'abdos', 'cardio'];

// La couleur de chaque bloc (dans l'ordre du Planning) : l'or d'abord, puis des teintes déjà dans l'app.
export const BLOCK_COLORS = ['#F0C954', '#FFFFFF', '#8EC5FF', '#4FD08A', '#FFB347', '#A78BFA'];
export const blockColor = (i) => BLOCK_COLORS[((i % BLOCK_COLORS.length) + BLOCK_COLORS.length) % BLOCK_COLORS.length];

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

/** « ton bloc » / « tes 3 blocs » */
export const blocksWord = (n) => (n > 1 ? `tes ${n} blocs` : 'ton bloc');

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

/** Les blocs vivants d'UN jour : ce sont eux, tous, que le match lit ensemble. */
export const dayBlocks = (planning, days, dayKey) => listMatchBlocks(planning, days).filter((b) => b.dayKey === dayKey);

/** La carte « Match » du Planning apparaît dès qu'un bloc existe ce jour-là (la comparaison est automatique). */
export const MATCH_MIN_BLOCKS = 1;
export const canShowMatch = (list) => Array.isArray(list) && list.length >= MATCH_MIN_BLOCKS;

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
 * LE TOTAL des blocs, séance après séance : { kind, points, first, last, gain, count, up, since, until, share }.
 *  - tous les exercices notés comptent ; un exercice ajouté plus tard vaut sa 1re charge avant d'être noté
 *    (la courbe ne saute pas sans que personne n'ait rien soulevé de plus) ;
 *  - la courbe commence le jour où chaque bloc suivi a une charge notée ;
 *  - chaque jour vaut la somme des dernières charges notées de chaque exercice à cette date ;
 *  - `gain` = dernier total − premier total (0 s'il n'a pas monté) ; `loss` = l'inverse (0 s'il n'a pas baissé) :
 *    une baisse se montre en orange, calmement, jamais en alarme (demande du 16/12/2026) ;
 *  - `up` / `down` = exercices dont la charge a monté / baissé ; `count` = exercices suivis ;
 *  - `share` = par bloc, { id, last, gain, pct } (pour l'anneau).
 * `kind` : 'empty' (rien noté), 'single' (un seul jour : pas de courbe), 'series'.
 */
export const matchTotal = (blocks, index) => {
  const all = (blocks || []).flatMap((b) => blockExercises(b, index));
  if (!all.length) return { kind: 'empty' };
  const firstDay = {};
  all.forEach((e) => {
    if (!firstDay[e.blockId] || e.pts[0].day < firstDay[e.blockId]) firstDay[e.blockId] = e.pts[0].day;
  });
  // Tous les exercices comptent (même ajoutés plus tard) : avant sa 1re charge notée, un exercice vaut cette
  // 1re charge (aucun saut dans la courbe, et sa hausse ne compte que ce qu'il a vraiment pris).
  const included = all;
  const since = Object.values(firstDay).reduce((m, d) => (d > m ? d : m), '');
  const days = new Set([since]);
  included.forEach((e) => e.pts.forEach((p) => p.day >= since && days.add(p.day)));
  const points = [...days]
    .sort()
    .map((day) => ({ day, value: round1(included.reduce((s, e) => s + (weightAt(e.pts, day) ?? e.pts[0].weight), 0)) }));
  const first = points[0].value;
  const last = points[points.length - 1].value;
  let up = 0;
  let down = 0;
  const per = new Map();
  included.forEach((e) => {
    const start = weightAt(e.pts, since) ?? e.pts[0].weight;
    const end = e.pts[e.pts.length - 1].weight;
    if (end > start) up += 1;
    else if (end < start) down += 1;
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
    // La baisse du total depuis le début (0 s'il n'a pas baissé) : montrée en orange, jamais en alarme (16/12/2026).
    loss: Math.max(0, round1(first - last)),
    count: included.length,
    up,
    down,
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
  // Les passages où le total baisse (de x à x) : la même courbe est redessinée en orange, coupée à ces bornes.
  const drops = [];
  for (let i = 0; i < n - 1; i++) {
    if (vals[i + 1] < vals[i]) {
      const last = drops[drops.length - 1];
      if (last && last.x1 === f1(xOf(i))) last.x1 = f1(xOf(i + 1));
      else drops.push({ x0: f1(xOf(i)), x1: f1(xOf(i + 1)) });
    }
  }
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
      drops,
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
  const down = t.down || 0;
  const downWord = `${down} ${down > 1 ? 'ont' : 'a'} un peu baissé.`;
  let note;
  if (t.up > 0) {
    note = {
      tone: 'up',
      text: `**${t.up} ${t.up > 1 ? 'exercices' : 'exercice'} sur ${t.count}** ${t.up > 1 ? 'ont' : 'a'} pris de la charge depuis le ${dayWords(t.since)}.${down > 0 ? ` ${downWord}` : ''}`,
    };
  } else if (down > 0) {
    note = { tone: 'down', text: `**${down} ${down > 1 ? 'exercices' : 'exercice'} sur ${t.count}** ${down > 1 ? 'ont' : 'a'} un peu baissé depuis le ${dayWords(t.since)}. Ça arrive, la courbe remonte avec la charge.` };
  } else {
    note = { tone: 'flat', text: `**${tracked}** depuis le ${dayWords(t.since)}. Le total se lit sur la dernière charge notée de chacun.` };
  }
  return {
    hero: `${formatLoad(t.last)} kg`,
    unit: 'TOTAL DE TES CHARGES',
    gain: t.gain > 0 ? `+${formatLoad(t.gain)} kg` : null,
    loss: t.loss > 0 ? `−${formatLoad(t.loss)} kg` : null,
    note,
  };
};

/** Ce que montre la carte du Planning : le gros chiffre (la hausse si elle existe, sinon le total) et sa légende. */
export const cardText = (t, nBlocks = 2) => {
  if (!t || t.kind === 'empty') return null;
  if (t.kind === 'series' && t.gain > 0) return { big: `+${formatLoad(t.gain)} kg`, caption: `sur le total de ${blocksWord(nBlocks)}`, tone: 'up' };
  if (t.kind === 'series' && t.loss > 0) return { big: `−${formatLoad(t.loss)} kg`, caption: `sur le total de ${blocksWord(nBlocks)}`, tone: 'down' };
  return { big: `${formatLoad(t.last)} kg`, caption: `au total de ${blocksWord(nBlocks)}` };
};

/* ---------------------------------------------------------- les maximums -- */

// Un record « récent » : atteint dans les 14 derniers jours, au-dessus de ce qui avait été noté avant.
export const RECENT_DAYS = 14;

/**
 * La barre d'un exercice, en kg, toujours coupée en trois qui s'additionnent jusqu'au maximum :
 *  - `base` (gris) : ce qui était déjà acquis, au départ ou à la charge actuelle si elle est plus basse ;
 *  - `gain` (vert) : ce qu'on a pris et qu'on garde aujourd'hui (du départ à la charge actuelle) ;
 *  - `drop` (orange) : ce qu'on a perdu depuis le record (du record à la charge actuelle).
 * Quand on remonte jusqu'au record, `drop` revient à 0 et le vert reprend toute la place.
 */
export const maxBar = (first, max, last) => {
  const f = Math.min(first, max);
  const l = Math.min(last, max);
  return {
    base: round1(Math.min(f, l)),
    gain: round1(Math.max(0, l - f)),
    drop: round1(Math.max(0, max - l)),
  };
};

/**
 * LES MAXIMUMS : la plus lourde charge notée de chaque exercice des blocs, CONFONDUS (un exercice présent dans
 * plusieurs blocs n'a qu'une ligne). Du plus lourd au plus léger.
 * Chaque ligne : { key, label, category, max, first, gain, origin, originCount, recent } ; `origin` = id du bloc,
 * ou 'many' quand l'exercice est dans plusieurs blocs. Rend { rows, top, recentCount }.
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
    const last = pts[pts.length - 1].weight;
    return {
      key: m.key,
      label: m.label,
      category: m.category,
      max: round1(max),
      first: round1(pts[0].weight),
      gain: Math.max(0, round1(max - pts[0].weight)),
      last: round1(last),
      bar: maxBar(pts[0].weight, max, last),
      origin: m.blocks.size > 1 ? 'many' : [...m.blocks][0],
      originCount: m.blocks.size,
      recent: beatEarlier && today - dayIndex(maxDay) <= RECENT_DAYS,
    };
  });
  rows.sort((a, b) => b.max - a.max || a.label.localeCompare(b.label, 'fr'));
  return { rows, top: rows[0] || null, recentCount: rows.filter((r) => r.recent).length };
};

/** La phrase du bas des maximums (vide s'il n'y a rien de vrai à dire). */
export const maximaNote = (m, nBlocks = 2) => {
  if (!m || !m.rows.length) return null;
  if (m.recentCount > 0) {
    return { tone: 'up', text: `**${m.recentCount} ${m.recentCount > 1 ? 'records' : 'record'}** ces ${RECENT_DAYS} derniers jours.` };
  }
  return {
    tone: 'flat',
    text: nBlocks > 1 ? `Chaque maximum se lit sur la charge la plus lourde notée, dans tes ${nBlocks} blocs.` : 'Chaque maximum se lit sur la charge la plus lourde notée dans ton bloc.',
  };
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
 * LE CORPS : l'hexagone des blocs. { worked, total, hasSets, radar, tops, missing }.
 * `radar` : une série par bloc (dans l'ordre du Planning), prête pour `matchRadarGeometry`. Les valeurs passent par
 * une racine carrée (0,1 à 1) : un bloc qui travaille un seul groupe dessine quand même une forme, pas une aiguille.
 * `tops` = le groupe le plus travaillé de chaque bloc (ou null).
 */
export const matchBody = (blocks) => {
  const list = Array.isArray(blocks) ? blocks : [];
  const sets = list.map((b) => setsByGroup(b?.tags));
  const peak = Math.max(6, ...sets.flatMap((s) => MATCH_AXES.map((id) => s[id] || 0)));
  const scale = (v) => (v > 0 ? 0.1 + 0.9 * Math.sqrt(Math.min(1, v / peak)) : 0);
  const sum = (id) => sets.reduce((s, x) => s + (x[id] || 0), 0);
  const worked = MATCH_BODY_GROUPS.filter((id) => sum(id) > 0);
  return {
    worked: worked.length,
    total: MATCH_BODY_GROUPS.length,
    hasSets: worked.length > 0 || sum('cardio') > 0,
    radar: {
      axes: MATCH_AXES.map((id) => ({ id, short: shortGroupName(id) })),
      scaleMax: 1,
      series: sets.map((s) => ({ values: MATCH_AXES.map((id) => scale(s[id] || 0)) })),
    },
    tops: sets.map(topGroup),
    missing: MATCH_BODY_GROUPS.filter((id) => !worked.includes(id)),
  };
};

/**
 * L'hexagone de N blocs en pixels : la grille, les rayons, les noms des sommets et UN tracé par bloc
 * ({ d, color, fill, dashed }). Le 1ᵉʳ bloc est plein ; les suivants sont des contours (le 2ᵉ en pointillé).
 */
export const matchRadarGeometry = (radar, W = 302, H = 270, opts = {}) => {
  // `opts` (facultatif) : un hexagone plus petit, posé à côté d'un chiffre (carte coupée en deux, 16/12/2026).
  const cx = W / 2;
  const cy = opts.cy ?? 145;
  const r = opts.r ?? 92;
  const n = radar.axes.length;
  const scale = radar.scaleMax;
  const ring = (k) => closedPath(radarPoints(new Array(n).fill(scale * k), cx, cy, r, scale));
  const labelW = opts.labelW ?? 70;
  const labels = radar.axes.map((a, i) => {
    const p = polar(cx, cy, r, i, n);
    const side = labelSide(i, n);
    const text = a.short;
    if (side.h === 'center') {
      return { text, left: f1(cx - 60), top: f1(side.v === 'above' ? p.y - 28 : p.y + 10), width: 120, align: 'center' };
    }
    const dy = side.v === 'above' ? -14 : side.v === 'below' ? -2 : -8;
    if (side.h === 'left') return { text, left: f1(p.x + 9), top: f1(p.y + dy), width: labelW, align: 'left' };
    return { text, left: f1(Math.max(0, p.x - 9 - labelW)), top: f1(p.y + dy), width: Math.min(labelW, p.x - 9), align: 'right' };
  });
  return {
    W,
    H,
    grid: [1 / 3, 2 / 3, 1].map(ring).join(' '),
    spokes: radar.axes
      .map((a, i) => {
        const p = polar(cx, cy, r, i, n);
        return `M${f1(cx)} ${f1(cy)} L${f1(p.x)} ${f1(p.y)}`;
      })
      .join(' '),
    shapes: radar.series.map((s, i) => ({
      d: closedPath(radarPoints(s.values, cx, cy, r, scale)),
      color: blockColor(i),
      fill: i === 0,
      dashed: i === 1,
    })),
    labels,
  };
};

// Un groupe prévu dans le bloc, en phrase : « **Push** porte les pecs ».
const names = (blocks) => blocks.map((b) => clean(b?.name));

/** La phrase du corps : comment les blocs se complètent. Jamais un reproche pour un groupe absent. */
export const bodyNote = (body, blocks) => {
  if (!body || !body.hasSets) return null;
  const list = Array.isArray(blocks) ? blocks : [];
  const nm = names(list);
  const tops = body.tops || [];
  const distinct = [...new Set(tops.filter(Boolean))];
  let text;
  if (list.length === 1) {
    if (!tops[0]) return null;
    text = `**${nm[0]}** travaille surtout **${WORDS[tops[0]].def}**.`;
  } else if (distinct.length >= 2) {
    const parts = list.map((b, i) => (tops[i] ? `**${nm[i]}** ${i === 0 ? 'porte ' : ''}${WORDS[tops[i]].def}` : null)).filter(Boolean);
    text = `${joinWords(parts)} : ils se complètent.`;
  } else if (distinct.length === 1) {
    text = `Tes ${list.length} blocs travaillent surtout **${WORDS[distinct[0]].def}**.`;
  } else {
    return null;
  }
  const rest = body.missing.length
    ? ` Pas encore ${list.length > 1 ? 'dans ces blocs' : 'dans ce bloc'} : ${joinWords(body.missing.map((id) => shortGroupName(id)))}.`
    : list.length > 1
      ? ' À eux tous, ils couvrent tout le corps.'
      : ' Il couvre tout le corps.';
  return { tone: body.missing.length ? 'flat' : 'up', text: text + rest };
};

/* ------------------------------------------------------- chaque bloc -- */

const blockExercisesCount = (block) => new Set((block?.tags || []).filter((t) => t?.label).map((t) => exerciseKey(t))).size;

// Répartit `total` graduations entre des parts (plus forte part restante d'abord) : la somme fait toujours `total`.
const apportion = (weights, total) => {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (!(sum > 0)) return weights.map(() => 0);
  const exact = weights.map((w) => (w / sum) * total);
  const out = exact.map(Math.floor);
  let left = total - out.reduce((s, n) => s + n, 0);
  exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
    .forEach(({ i }) => {
      if (left > 0) {
        out[i] += 1;
        left -= 1;
      }
    });
  return out;
};

/**
 * CHAQUE BLOC, de son côté : la part de chacun dans le total (anneau de 60 graduations, `ticks` = graduations par
 * bloc) et, par bloc, son total et sa hausse. Rend null sans total ou avec un seul bloc (rien à partager).
 */
export const matchShares = (total, blocks) => {
  if (!total || total.kind === 'empty' || !total.share || (blocks || []).length < 2) return null;
  const sum = total.share.reduce((s, x) => s + x.last, 0);
  if (!(sum > 0)) return null;
  const rows = total.share.map((x, i) => ({
    id: x.id,
    name: clean(blocks[i]?.name),
    last: x.last,
    gain: x.gain,
    pct: x.pct,
    exercises: blockExercisesCount(blocks[i]),
    color: blockColor(i),
  }));
  return { rows, ticks: apportion(rows.map((r) => r.last), 60), total: round1(sum) };
};

/**
 * Les graduations de l'anneau, une couleur par bloc : [{ d, color }] (60 traits, `ticks` par bloc dans l'ordre).
 * Même dessin que `ringTicks` de lib/analysisBig.js.
 */
export const ringSegments = (size, ticks, { stroke = 16, count = 60 } = {}) => {
  const cx = size / 2;
  const rOut = size / 2 - 4;
  const rIn = rOut - stroke;
  const segs = [];
  let i = 0;
  ticks.forEach((n, k) => {
    const parts = [];
    for (let j = 0; j < n && i < count; j++, i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      const c = Math.cos(a);
      const s = Math.sin(a);
      parts.push(`M${f1(cx + c * rIn)} ${f1(cx + s * rIn)} L${f1(cx + c * rOut)} ${f1(cx + s * rOut)}`);
    }
    segs.push({ d: parts.join(' '), color: blockColor(k) });
  });
  return segs;
};

/** La phrase de la part de chaque bloc : un constat, jamais un jugement. */
export const sharesNote = (shares) => {
  if (!shares || shares.rows.length < 2) return null;
  const pcts = shares.rows.map((r) => r.pct);
  if (Math.max(...pcts) - Math.min(...pcts) <= 6) {
    return { tone: 'flat', text: `Tes ${shares.rows.length} blocs pèsent **presque pareil** dans le total (${joinWords(pcts.map((p) => `${p} %`))}).` };
  }
  const big = shares.rows.reduce((m, r) => (r.pct > m.pct ? r : m), shares.rows[0]);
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
  const many = (w.rows || []).length > 1;
  if (w.done === w.possible) {
    return { tone: 'up', text: many ? `Tes blocs sont notés **chaque semaine** depuis ${w.weeks} semaines.` : `Ton bloc est noté **chaque semaine** depuis ${w.weeks} semaines.` };
  }
  return {
    tone: 'flat',
    text: `${many ? 'Tes blocs ont été notés' : 'Ton bloc a été noté'} **${w.done} fois sur ${w.possible}** semaines possibles.`,
  };
};

/* ------------------------------------------------------------ les conseils -- */

/**
 * LES CONSEILS (Premium) : { lines: [{ tone, text }] } — jamais plus de 3 lignes.
 *  - le conseil de charge (lib/progression.js, `adviceByTag` : { [tagId]: { suggested, weight } }) : 2 au plus ;
 *  - ce que fait travailler le jour (ou les blocs) ;
 *  - un groupe absent des blocs mais prévu un autre jour : « Les jambes arrivent jeudi. »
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
        text: `**${t.label}** : ${formatLoad(a.weight)} kg depuis 3 séances. Essaie **${aboutLoad(a.suggested)} kg** la prochaine fois.`,
      });
    })
  );
  const body = matchBody(pair);
  if (body.worked > 0 && lines.length < 3) {
    const sameDay = pair.length > 0 && pair.every((b) => b.dayKey && b.dayKey === pair[0].dayKey);
    const groups = joinWords(MATCH_BODY_GROUPS.filter((id) => !body.missing.includes(id)).map((id) => shortGroupName(id).toLocaleLowerCase('fr-FR')));
    const subject = sameDay ? `Ton ${pair[0].dayLong.toLocaleLowerCase('fr-FR')}` : pair.length > 1 ? `Ces ${pair.length} blocs` : 'Ce bloc';
    lines.push({ tone: 'flat', text: `${subject} ${sameDay || pair.length === 1 ? 'fait' : 'font'} travailler **${groups}**.` });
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
