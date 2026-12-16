// Bilan de saison « en histoires » (maquette 2 validée le 16/12/2026) — toutes les règles et toutes les phrases,
// en JavaScript pur (aucun import de React Native ni de stockage) : testable au `node`, comme lib/seasonRecap.js.
//
// L'écran (app/season-recap.js + components/screens/SeasonStory*.js) ne fait que dessiner ce que ce fichier décide.
// Règles du bilan : jamais de reproche (une saison plus calme se dit avec douceur), jamais de faux chiffre, les
// équivalences de durée sont arrondies vers le BAS, un Premium ne voit aucun repère Premium, un non-Premium voit
// UNE seule carte « Pour aller plus loin » (aucune vraie donnée Premium derrière).
import { NEXT_RING_LINE, cellDate, cellLabel, seasonText, seasonWord } from './seasonRecapTexts';

const MONTH_CAPS = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];

export const SEASON_CAPS = Object.freeze({ spring: 'PRINTEMPS', summer: 'ÉTÉ', autumn: 'AUTOMNE', winter: 'HIVER' });

const plural = (n, one, many) => (n > 1 ? many : one);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const int = (v) => Math.max(0, Math.floor(Number(v) || 0));

/* ───────────── La liste des écrans ───────────── */

/**
 * Les écrans du bilan, dans l'ordre. Un écran sans donnée derrière n'existe pas (jamais d'écran vide).
 * Gratuit : jusqu'à 9 écrans (dont « Pour aller plus loin »). Premium : « Pour aller plus loin » est remplacé par
 * les vrais écrans Premium qui ont des données (tension, exercices, rythme).
 * @returns {string[]} ids : open, guess, mode, grid, evo, unlock, style, more | tension, exos, rhythm, end
 */
export const storyScreenIds = (recap, isPremium) => {
  if (!recap) return [];
  const ids = ['open', 'guess'];
  if (recap.topMode) ids.push('mode');
  ids.push('grid', 'evo');
  const lvl = recap.level || { from: 1, to: 1 };
  if ((recap.trophies || []).length || (recap.games && recap.games.recordsBroken > 0) || lvl.to > lvl.from) ids.push('unlock');
  if (recap.topMode) ids.push('style');
  const premium = [];
  if (recap.tension && recap.tension.seconds > 0) premium.push('tension');
  if ((recap.topExercises || []).length) premium.push('exos');
  if (recap.rhythm && recap.rhythm.bestWeek) premium.push('rhythm');
  if (isPremium) ids.push(...premium);
  else if (premium.length) ids.push('more');
  ids.push('end');
  return ids;
};

/* ───────────── Devinette 1 : combien de chronos ? ───────────── */

// Trois dispositions : la bonne réponse est en 1ʳᵉ, 2ᵉ ou 3ᵉ place selon la saison (jamais toujours au milieu).
const GUESS_PATTERNS = Object.freeze([
  { correct: 0, ratios: [1, 1.4, 1.9] },
  { correct: 1, ratios: [0.64, 1, 1.5] },
  { correct: 2, ratios: [0.55, 0.78, 1] },
]);

/** Petit nombre stable tiré d'un texte (la clé de la saison) : la même saison ré-ouverte propose les mêmes réponses. */
export const seedOf = (text) => {
  let h = 7;
  for (const ch of String(text ?? '')) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
  return h;
};

/**
 * Les 3 réponses proposées, toujours croissantes et distinctes, avec la place de la bonne.
 * Moins de 2 chronos : aucune devinette possible (null) — l'écran montre directement le total.
 * @returns {{ options: number[], correct: number } | null}
 */
export const guessChoices = (total, seed = 0) => {
  const t = int(total);
  if (t < 2) return null;
  // Si la disposition tirée ne tient pas (très petit total : la 3ᵉ place ne laisse pas de place en dessous), on essaie la suivante.
  for (let k = 0; k < GUESS_PATTERNS.length; k++) {
    const pattern = GUESS_PATTERNS[(int(seed) + k) % GUESS_PATTERNS.length];
    const v = pattern.ratios.map((r) => Math.round(t * r));
    v[pattern.correct] = t;
    for (let i = pattern.correct - 1; i >= 0; i--) v[i] = Math.min(v[i], v[i + 1] - 1);
    for (let i = pattern.correct + 1; i < v.length; i++) v[i] = Math.max(v[i], v[i - 1] + 1);
    if (v[0] >= 1) return { options: v, correct: pattern.correct };
  }
  return null;
};

/** La phrase après la réponse (choice = place choisie, null = pas de réponse : « Voilà ton total »). */
export const guessFeedback = (choice, choices) => {
  if (choice === null || choice === undefined || !choices || choice < 0) return 'Voilà ton total de la saison.';
  if (choice === choices.correct) return 'Bien vu. Tu connais ta saison.';
  const said = choices.options[choice];
  return choice < choices.correct
    ? `Tu avais dit ${said} : c’est plus que tu pensais.`
    : `Tu avais dit ${said} : un peu moins, et chacun compte.`;
};

/* ───────────── Devinette 2 : quel mode ? ───────────── */

/** « Bien vu. » / « Pas cette fois : c’était l’EMOM. » (choice = id du mode touché, 'skip' = pas de réponse). */
export const modeFeedback = (choiceId, topMode) => {
  if (!topMode || choiceId === 'skip' || !choiceId) return '';
  if (choiceId === topMode.id) return 'Bien vu.';
  const vowel = /^[AEIOUÉÈ]/i.test(topMode.name || '');
  return `Pas cette fois : c’était ${vowel ? 'l’' : 'le '}${topMode.name}.`;
};

const modesTotal = (recap) => (recap.modes || []).reduce((n, m) => n + m.count, 0) || 1;

/** La barre des modes (du plus lancé au moins lancé) : { id, name, color, count, pct }. */
export const modeSplits = (recap) => {
  const total = modesTotal(recap);
  return (recap.modes || []).map((m) => ({ id: m.id, name: m.name, color: m.color, count: m.count, pct: Math.round((m.count / total) * 100) }));
};

/** « 45 CHRONOS · 64 % DE TA SAISON » */
export const modeCountLine = (recap) => {
  if (!recap.topMode) return '';
  const total = modesTotal(recap);
  const n = recap.topMode.count;
  return `${n} ${plural(n, 'CHRONO', 'CHRONOS')} · ${Math.round((n / total) * 100)} % DE TA SAISON`;
};

/** La légende d'une part touchée de la barre. */
export const splitCaption = (split) =>
  split ? `${split.name} · ${split.count} ${plural(split.count, 'chrono', 'chronos')} · ${split.pct} %` : 'TOUCHE UNE COULEUR';

/* ───────────── Régularité : la grille ───────────── */

/** Texte d'une case touchée : « mardi 13 oct. · 2 chronos » ou « … · repos » (voir lib/seasonRecapTexts.js). */
export const dayCellLabel = cellLabel;

/**
 * Toutes les cases de la grille (colonne par colonne, 7 lignes), prêtes à dessiner :
 * { col, row, inside, units, level (0 à 3), date, streak (rang dans la meilleure série, -1 sinon) }.
 * `inside` = dans la saison ET pas dans le futur (sinon la case reste invisible et ne se touche pas).
 */
export const gridCells = (recap, now = new Date()) => {
  const { from, to } = recap.range;
  const today = now.getTime();
  const rank = new Map((recap.streakCells || []).map((c, i) => [`${c.col}:${c.row}`, i]));
  const out = [];
  for (let col = 0; col < recap.weeks.length; col++) {
    for (let row = 0; row < 7; row++) {
      const date = cellDate(from, col, row);
      const inside = !!date && date.getTime() >= from.getTime() && date.getTime() < to.getTime() && date.getTime() <= today;
      out.push({
        col,
        row,
        inside,
        date,
        units: inside ? (recap.weeksUnits?.[col]?.[row] ?? 0) : 0,
        level: inside ? Math.min(3, recap.weeks[col]?.[row] ?? 0) : 0,
        streak: rank.has(`${col}:${row}`) ? rank.get(`${col}:${row}`) : -1,
      });
    }
  }
  return out;
};

/** Les noms de mois au-dessus de la grille : { x (à gauche, en dp), t }. */
export const gridMonthLabels = (recap, step) => {
  const { from, to } = recap.range;
  const dow = (from.getDay() + 6) % 7;
  const out = [];
  let k = 0;
  for (let d = new Date(from); d.getTime() < to.getTime(); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), k++) {
    if (k === 0 || d.getDate() === 1) out.push({ x: Math.floor((k + dow) / 7) * step, t: MONTH_CAPS[d.getMonth()] });
  }
  return out;
};

/* ───────────── Évolution face à la saison d'avant ───────────── */

export const EVO_METRICS = Object.freeze([
  { id: 'c', tab: 'Chronos', unit: 'CHRONOS', one: 'chrono', many: 'chronos', tail: 'Tu as pris de l’élan.' },
  { id: 'j', tab: 'Jours actifs', unit: 'JOURS ACTIFS', one: 'jour actif', many: 'jours actifs', tail: 'Ta routine s’installe.' },
  { id: 's', tab: 'Série', unit: 'JOURS D’AFFILÉE', one: 'jour d’affilée', many: 'jours d’affilée', tail: 'Ta série grandit.' },
]);

const evoCalm = (id, qu) =>
  ({
    c: `Une saison plus calme ${qu}. Le repos fait aussi partie du sport.`,
    j: `Moins de jours ${qu}, et chaque retour compte.`,
    s: `Une série plus courte ${qu}. La prochaine peut repartir de là.`,
  })[id];
const evoSame = (id, qu) =>
  ({
    c: `Autant de chronos ${qu} : tu tiens ton rythme.`,
    j: `Autant de jours actifs ${qu} : une vraie constance.`,
    s: `La même série ${qu} : tu tiens bon.`,
  })[id];

/**
 * Ce que montre l'écran « Ton évolution » pour une mesure (id : 'c' chronos, 'j' jours actifs, 's' série).
 * Valable pour tout le monde (Premium ou non). Jamais de reproche : « plus calme » et « première saison » sont doux.
 */
export const evolutionView = (recap, metricId) => {
  const metric = EVO_METRICS.find((m) => m.id === metricId) || EVO_METRICS[0];
  const cur = { c: int(recap.sessionCount), j: int(recap.activeDays), s: int(recap.bestStreak) }[metric.id];
  const hasPrev = !!(recap.prev && recap.prev.hasData);
  const base = {
    metric,
    cur,
    unit: metric.unit,
    hasPrev,
    curName: SEASON_CAPS[recap.seasonId] || '',
    head: hasPrev ? `Toi, ${seasonWord(recap.seasonId, 'ce')}, ${seasonWord(recap.seasonId, 'face')}.` : 'Ta toute première saison.',
  };
  if (!hasPrev) {
    return {
      ...base,
      prev: 0,
      prevName: '',
      curW: 100,
      prevW: 0,
      tone: 'calm',
      sign: '→',
      phrase: 'Ta première saison : elle devient ta base. La prochaine se comparera à elle.',
    };
  }
  const prev = { c: int(recap.prev.sessionCount), j: int(recap.prev.activeDays), s: int(recap.prev.bestStreak) }[metric.id];
  const qu = seasonWord(recap.seasonId, 'qu');
  const max = Math.max(1, cur, prev);
  const diff = cur - prev;
  let phrase;
  let tone = 'calm';
  let sign = '→';
  if (diff > 0) {
    phrase = `${diff} ${plural(diff, metric.one, metric.many)} de plus ${qu}. ${metric.tail}`;
    tone = 'up';
    sign = '+';
  } else if (diff < 0) phrase = evoCalm(metric.id, qu);
  else phrase = evoSame(metric.id, qu);
  return {
    ...base,
    prev,
    prevName: seasonWord(recap.seasonId, 'prevCap'),
    curW: Math.round((cur / max) * 100),
    prevW: Math.round((prev / max) * 100),
    tone,
    sign,
    phrase,
  };
};

export const EVO_TONE_COLOR = Object.freeze({ up: '#4FD08A', calm: '#8EC5FF' });

/* ───────────── Ce que tu as débloqué ───────────── */

/** Les médailles à retourner (4 au plus) : { name, tag (« ARGENT · 14 OCT. »), trophy (l'objet du bilan) }. */
export const unlockMedals = (recap) =>
  (recap.trophies || []).slice(0, 4).map((t) => ({
    key: `${t.id}-${t.tier || 'done'}`,
    name: t.name,
    tag: `${t.tagLabel}${t.dateLabel ? ` · ${t.dateLabel}` : ''}`.toUpperCase(),
    trophy: t,
  }));

/** Le bloc niveau : monté ou resté au même niveau (jamais de reproche, jamais de niveau qui baisse). */
export const levelView = (recap) => {
  const l = recap.level || { from: 1, to: 1, ratio: 0 };
  const gained = Math.max(0, l.to - l.from);
  return gained > 0
    ? { gained, left: String(l.from), right: `${l.from} → ${l.to}`, tag: `+${gained} ${plural(gained, 'NIVEAU', 'NIVEAUX')}`, ratio: 1 }
    : { gained: 0, left: String(l.to), right: String(l.to), tag: `VERS LE NIVEAU ${l.to + 1}`, ratio: Math.max(0, Math.min(1, l.ratio || 0)) };
};

/** « 2 records battus aux jeux » (null si aucun). */
export const recordsLine = (recap) => {
  const n = recap.games ? int(recap.games.recordsBroken) : 0;
  return n > 0 ? `${n} ${plural(n, 'record battu', 'records battus')} aux jeux` : null;
};

/* ───────────── Ton style de saison ───────────── */

/** Un style par mode : le mode le plus lancé donne le style. */
export const STYLE_BY_MODE = Object.freeze({ amrap: 'TENACE', basic: 'SOLIDE', emom: 'MÉTHODIQUE', tabata: 'INTENSE', mix: 'STRATÈGE' });
export const STYLE_NAMES = Object.freeze(Object.values(STYLE_BY_MODE));

const STYLE_LINE = Object.freeze({
  amrap: 'Un maximum de tours : tu tiens jusqu’au bout.',
  basic: 'Libre et sans filet : tu t’entraînes à ta façon.',
  emom: 'Une minute, un effort : tu gardes le tempo.',
  tabata: 'Court, intense, sans temps mort.',
  mix: 'Tu enchaînes les blocs comme un plan de match.',
});

// Le moment de la journée où l'on s'entraîne le plus (lib/seasonRecap.js : slot.label) → ce qu'on en dit.
const SLOT_WORDS = Object.freeze({
  'le matin': { suffix: 'DU MATIN', why: 'lancés le matin' },
  'l’après-midi': { suffix: 'DE L’APRÈS-MIDI', why: 'lancés l’après-midi' },
  'le soir': { suffix: 'DU SOIR', why: 'lancés après 18 h' },
  'de nuit': { suffix: 'DE NUIT', why: 'lancés de nuit' },
});

/** Une moitié des chronos au moins dans un même moment de la journée : il s'ajoute au style (« …DU SOIR »). */
export const SLOT_SUFFIX_MIN_SHARE = 0.5;

/**
 * Le style de la saison : { name, suffix (ou null), modeId, modeName, color, line, lead, why: [{ v, t }] }.
 * null sans mode (aucune séance).
 */
export const seasonStyle = (recap) => {
  const top = recap.topMode;
  if (!top) return null;
  const sessions = Math.max(1, int(recap.rawSessionCount));
  const slot = recap.rhythm && recap.rhythm.slot ? recap.rhythm.slot : null;
  const words = slot ? SLOT_WORDS[slot.label] : null;
  const slotShare = slot ? slot.count / sessions : 0;
  const why = [{ v: `${Math.round((top.count / modesTotal(recap)) * 100)} %`, t: `de tes chronos en ${top.name}` }];
  if (words && slot) why.push({ v: `${Math.round(slotShare * 100)} %`, t: words.why });
  why.push({ v: String(int(recap.activeDays)), t: `jours actifs sur ${int(recap.totalDays)}` });
  return {
    name: STYLE_BY_MODE[top.id] || 'RÉGULIER',
    suffix: words && slotShare >= SLOT_SUFFIX_MIN_SHARE ? words.suffix : null,
    modeId: top.id,
    modeName: top.name,
    color: top.color,
    line: STYLE_LINE[top.id] || '',
    lead: `${cap(seasonWord(recap.seasonId, 'ce'))}, tu as été…`,
    why,
  };
};

/* ───────────── Premium ───────────── */

/** Les 3 cartes de « Pour aller plus loin » (jamais de chiffre : rien de Premium n'est dévoilé). */
export const MORE_ITEMS = Object.freeze([
  { icon: 'pulse', title: 'Temps sous tension', sub: 'Ton effort réel, mois par mois' },
  { icon: 'dumbbell', title: 'Exercices et charges', sub: 'Tes favoris et ce que tu as monté' },
  { icon: 'calendar', title: 'Ton rythme', sub: 'Ton jour fort, ta meilleure semaine' },
]);

const hm = (seconds) => {
  const min = Math.round(int(seconds) / 60);
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
};

/** Écran « Temps sous tension » : les mois, la barre choisie, la phrase. */
export const tensionView = (recap) => {
  const months = (recap.tension.byMonth || []).map((m) => ({ label: m.label, seconds: m.seconds, text: m.seconds > 0 ? hm(m.seconds) : '0h00' }));
  const max = Math.max(1, ...months.map((m) => m.seconds));
  let best = 0;
  months.forEach((m, i) => {
    if (m.seconds > months[best].seconds) best = i;
  });
  const d = recap.tension.deltaPct;
  const face = seasonWord(recap.seasonId, 'face');
  const growing = months.length > 1 && months.every((m, i) => i === 0 || m.seconds >= months[i - 1].seconds);
  let phrase = 'Ta première référence : la prochaine saison se comparera à celle-ci.';
  if (d !== null && d !== undefined) {
    if (d > 0) phrase = `+${d} % ${face}. Ton effort réel a grandi${growing ? ', mois après mois' : ''}.`;
    else if (d < 0) phrase = `${d} % ${face}. Une saison plus douce : le repos fait partie du sport.`;
    else phrase = `Pareil ${face}. Tu tiens ton niveau d’effort.`;
  }
  return {
    total: recap.tension.label,
    months: months.map((m) => ({ ...m, ratio: m.seconds / max })),
    best,
    phrase,
    tone: d > 0 ? 'up' : 'calm',
  };
};

/** Écran « Tes exercices » : { head, rows: [{ rank, label, category, count, load }], open (rang ouvert au départ) }. */
export const exercisesView = (recap) => {
  const top = recap.topExercises || [];
  const n = top.length;
  const rows = top.map((e, i) => ({
    rank: String(i + 1).padStart(2, '0'),
    label: e.label,
    category: e.category,
    count: e.count,
    countText: `${e.count} FOIS`,
    load: e.load || null,
    hasWeights: !!e.hasWeights,
    chip: e.load ? `↑ ${kg(e.load.delta)}` : '',
  }));
  const firstLoad = rows.findIndex((r) => r.load);
  return {
    head: `${n > 1 ? `Tes ${n} favoris` : 'Ton favori'} ${seasonWord(recap.seasonId, 'favorites')}`,
    rows,
    open: firstLoad >= 0 ? firstLoad : 0,
  };
};

export const kg = (v) => `${String(Math.round(v * 10) / 10).replace('.', ',')} kg`;

/** Les points de la courbe d'une charge dans un cadre w × h : { points: "x,y x,y…", end: [x, y] }. */
export const loadCurve = (series, w = 280, h = 50, pad = 5) => {
  if (!Array.isArray(series) || series.length < 2) return null;
  const mn = Math.min(...series);
  const mx = Math.max(...series);
  const span = mx - mn || 1;
  const pts = series.map((v, i) => [Math.round((i / (series.length - 1)) * w) + pad, Math.round(h + pad - ((v - mn) / span) * h)]);
  return { points: pts.map((p) => p.join(',')).join(' '), end: pts[pts.length - 1] };
};

const WEEKDAY_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const WEEKDAYS_MON_FIRST = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** Écran « Ton rythme » : les 7 jours (du lundi au dimanche), le jour fort, la meilleure semaine, le moment. */
export const rhythmView = (recap) => {
  const r = recap.rhythm;
  const days = (r.weekdays || []).map((n) => int(n));
  const max = Math.max(1, ...days);
  const best = days.length ? days.indexOf(Math.max(...days)) : -1;
  const sessions = Math.max(1, int(recap.rawSessionCount));
  return {
    bestDay: best >= 0 ? WEEKDAYS_MON_FIRST[best].toUpperCase() : '',
    best,
    bars: days.map((n, i) => ({ initial: WEEKDAY_INITIALS[i], n, ratio: n / max, name: WEEKDAYS_MON_FIRST[i] })),
    week: r.bestWeek ? { range: r.bestWeek.range, text: `${r.bestWeek.units} ${plural(r.bestWeek.units, 'chrono', 'chronos')}` } : null,
    moment: r.slot ? { label: r.slot.label, pct: `${Math.round((r.slot.count / sessions) * 100)} % des chronos` } : null,
    phrase: seasonText(recap.seasonId, 'rhy'),
  };
};

/** « Mardi · 9 chronos · ton jour favori » pour une barre touchée. */
export const dayBarLabel = (view, index) => {
  const b = view.bars[index];
  if (!b) return '';
  const max = Math.max(...view.bars.map((x) => x.n));
  return `${cap(b.name)} · ${b.n} ${plural(b.n, 'chrono', 'chronos')}${b.n > 0 && b.n === max ? ' · ton jour favori' : ''}`;
};

/* ───────────── La dernière carte ───────────── */

/** Ce que porte la carte résumé (celle qu'on garde en capture d'écran). */
export const endView = (recap, style) => {
  const parts = [];
  if (style) parts.push(style.modeName, `${style.name}${style.suffix ? ` ${style.suffix}` : ''}`);
  const t = (recap.trophies || []).length;
  if (t > 0) parts.push(`${t} ${plural(t, 'TROPHÉE', 'TROPHÉES')}`);
  return {
    tag: `${SEASON_CAPS[recap.seasonId] || ''} ${recap.yearLabel}`.trim(),
    cells: [
      { v: String(int(recap.sessionCount)), t: plural(recap.sessionCount, 'CHRONO', 'CHRONOS') },
      { v: recap.timeLabel, t: 'DE CHRONO' },
      { v: `${int(recap.bestStreak)} J`, t: 'SÉRIE' },
    ],
    summary: parts.join(' · '),
    title: recap.inProgress ? 'ET CE N’EST PAS FINI' : seasonText(recap.seasonId, 'endTitle') || 'BRAVO',
    phrase: recap.inProgress ? '' : `${seasonText(recap.seasonId, 'end')} ${NEXT_RING_LINE}`.trim(),
    activeDays: int(recap.activeDays),
  };
};
