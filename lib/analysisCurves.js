// Données des courbes de l'Analyse avancée (PUR : aucun import React Native, testable en Node) :
//   1. le RADAR des groupes musculaires (30 derniers jours contre les 30 d'avant) ;
//   2. le CUMUL de l'année, une courbe par année, avec la suite en pointillé (rythme actuel) ;
//   3. les COURBES par format, semaine après semaine ;
//   4. le NUAGE de points « durée de la séance × effort réel », avec sa droite de tendance.
// Chaque fonction rend `enough: false` tant qu'il n'y a pas assez de séances pour que le dessin dise
// quelque chose : un graphique presque vide n'est jamais montré comme s'il avait du sens.
import { sessionWorkSeconds, sessionFormatUnits, formatTimeLabel } from './profileStats.js';
import { sanitizeMuscle, UNKNOWN_GROUP } from './muscleSplitShape.js';
import { radarScale, trendLine, niceMinutes } from './curvePaths.js';

const DAY_MS = 86400000;

const validSessions = (sessions, now) =>
  (Array.isArray(sessions) ? sessions : []).filter((s) => {
    if (!s || s.pendingDelete) return false;
    const t = new Date(s.date).getTime();
    return Number.isFinite(t) && t <= now + DAY_MS;
  });

const pct = (ratio) => Math.round(ratio * 100);

// ───────────────────────── 1. Radar des groupes musculaires ─────────────────────────

export const RADAR_DAYS = 30;
export const RADAR_MIN_SESSIONS = 2;
export const RADAR_MAX_AXES = 8;
const RADAR_BASE_AXES = 6; // les 6 groupes d'origine : toujours sur la toile (échelle stable d'un jour à l'autre)

/** « PECS / TRICEPS » → « Pecs » : un libellé court pour la toile. */
export const shortGroupLabel = (label) => {
  const first = String(label || '').split('/')[0].trim();
  if (!first) return '';
  const t = first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  return t.length > 11 ? `${t.slice(0, 10)}…` : t;
};

// Seules ces séances notent les muscles travaillés (`muscle`) : les MIX et les séances Maison.
export const MUSCLE_SOURCES = ['mix', 'home'];

// Somme des répartitions des séances d'une période : ]from, to].
const periodTotals = (sessions, from, to) => {
  const total = {};
  let count = 0;
  for (const s of sessions) {
    if (!MUSCLE_SOURCES.includes(s.timerId)) continue;
    const t = new Date(s.date).getTime();
    if (!(t > from && t <= to)) continue;
    const m = sanitizeMuscle(s.muscle);
    if (!m) continue;
    count += 1;
    for (const key of Object.keys(m)) {
      const cur = total[key] || [0, 0];
      total[key] = [cur[0] + m[key][0], cur[1] + m[key][1]];
    }
  }
  return { total, count };
};

/**
 * Les muscles travaillés sur la période, en séparant les MIX et la Maison (secondes de travail).
 * `groups` : { id, label, color }. Ne garde que les groupes qui ont servi, le plus travaillé en tête.
 */
export const buildWorkedGroups = (sessions, groups, { now = Date.now(), days = RADAR_DAYS } = {}) => {
  const list = validSessions(sessions, now);
  const from = now - days * DAY_MS;
  const of = (timerId) => periodTotals(list.filter((s) => s.timerId === timerId), from, now + DAY_MS).total;
  const mix = of('mix');
  const home = of('home');
  const rows = (groups || [])
    .map((g) => {
      const mixSec = mix[g.id]?.[1] || 0;
      const homeSec = home[g.id]?.[1] || 0;
      return { id: g.id, label: g.label, color: g.color, mixSec, homeSec, total: mixSec + homeSec };
    })
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
  return { rows, days, max: rows.length ? rows[0].total : 0, hasHome: rows.some((r) => r.homeSec > 0) };
};

/**
 * Le radar : une branche par groupe musculaire, la longueur = la PART du temps de travail de la période
 * (le radar montre l'équilibre, pas le volume : deux mois de volumes différents restent comparables).
 * `groups` : { id, label, color } dans l'ordre (les 6 d'origine d'abord, puis les groupes perso).
 * Un groupe perso n'a sa branche que s'il a servi ; au plus 8 branches. Les exercices sans groupe
 * (`_`) ne comptent dans aucune part, `unknownPct` dit à quel point ils pèsent.
 */
export const buildMuscleRadar = (sessions, groups, { now = Date.now(), days = RADAR_DAYS } = {}) => {
  const list = validSessions(sessions, now);
  const cur = periodTotals(list, now - days * DAY_MS, now + DAY_MS);
  const prev = periodTotals(list, now - 2 * days * DAY_MS, now - days * DAY_MS);

  const used = (id) => (cur.total[id] && cur.total[id][1] + cur.total[id][0] > 0) || (prev.total[id] && prev.total[id][1] + prev.total[id][0] > 0);
  const axes = (groups || [])
    .filter((g, i) => i < RADAR_BASE_AXES || used(g.id))
    .slice(0, RADAR_MAX_AXES)
    .map((g) => ({ id: g.id, label: g.label, short: shortGroupLabel(g.label), color: g.color }));

  // Mesure : les secondes de travail ; si aucune séance n'en a (rare), le nombre d'exercices.
  const shares = (period) => {
    const sec = axes.map((a) => (period.total[a.id] ? period.total[a.id][1] : 0));
    const ex = axes.map((a) => (period.total[a.id] ? period.total[a.id][0] : 0));
    const bySeconds = sec.reduce((a, v) => a + v, 0) > 0;
    const raw = bySeconds ? sec : ex;
    const sum = raw.reduce((a, v) => a + v, 0);
    const values = raw.map((v) => (sum > 0 ? v / sum : 0));
    let unknown = 0;
    let known = 0;
    for (const key of Object.keys(period.total)) {
      const v = period.total[key][bySeconds ? 1 : 0];
      if (key === UNKNOWN_GROUP || !axes.some((a) => a.id === key)) unknown += v;
      else known += v;
    }
    return { values, sum, unknownPct: unknown + known > 0 ? pct(unknown / (unknown + known)) : 0 };
  };

  const now30 = shares(cur);
  const before = shares(prev);
  const enough = cur.count >= RADAR_MIN_SESSIONS && now30.sum > 0 && axes.length >= 3;
  const hasPrev = prev.count >= 1 && before.sum > 0;

  const series = [{ id: 'now', label: `${days} derniers jours`, values: now30.values, sessions: cur.count }];
  if (hasPrev) series.push({ id: 'prev', label: `${days} jours d'avant`, values: before.values, sessions: prev.count });

  const maxShare = Math.max(0, ...series.flatMap((s) => s.values));
  const rows = axes.map((a, i) => ({
    id: a.id,
    label: a.label,
    short: a.short,
    color: a.color,
    now: pct(now30.values[i]),
    prev: hasPrev ? pct(before.values[i]) : null,
  }));

  let top = null;
  let neglected = null;
  if (enough) {
    let best = 0;
    now30.values.forEach((v, i) => {
      if (v > now30.values[best]) best = i;
    });
    top = { id: axes[best].id, label: axes[best].label, short: axes[best].short, pct: pct(now30.values[best]) };
    // Un groupe d'origine presque oublié (< 5 %), seulement quand 3 séances donnent du recul.
    if (cur.count >= 3) {
      let low = -1;
      axes.forEach((a, i) => {
        if (i >= RADAR_BASE_AXES) return;
        if (now30.values[i] < 0.05 && (low < 0 || now30.values[i] < now30.values[low])) low = i;
      });
      if (low >= 0) neglected = { id: axes[low].id, label: axes[low].label, short: axes[low].short, pct: pct(now30.values[low]) };
    }
  }

  return {
    enough,
    days,
    axes,
    series,
    rows,
    sessions: cur.count,
    scaleMax: radarScale(maxShare),
    top,
    neglected,
    unknownPct: now30.unknownPct,
  };
};

// Une phrase sous un graphique : le passage entre ** ** est mis en avant à l'écran (le chiffre qui compte).
// `xxxSentence` = le texte nu ; `xxxRemark` = { parts, tone } pour la note affichée ('plus' = un constat
// positif ou neutre, 'nudge' = une invitation douce ; jamais un reproche).
const stripMarks = (t) => String(t || '').replace(/\*\*/g, '');
export const markedToParts = (t) =>
  String(t || '')
    .split('**')
    .map((text, i) => ({ text, strong: i % 2 === 1 }))
    .filter((p) => p.text);
const toRemark = (marked, tone = 'plus') => (marked ? { parts: markedToParts(marked), tone } : null);

const radarMarked = (r) => {
  if (!r || !r.enough || !r.top) return '';
  let text = `Sur ${r.days} jours, tu travailles surtout **${r.top.short.toLowerCase()} (${r.top.pct} %)**.`;
  if (r.neglected && r.neglected.id !== r.top.id) {
    text += ` ${r.neglected.short} est presque absent (${r.neglected.pct} %).`;
  }
  return text;
};
/** La phrase sous le radar : en mots simples, jamais un reproche. */
export const radarSentence = (r) => stripMarks(radarMarked(r));
export const radarRemark = (r) => toRemark(radarMarked(r), r && r.neglected && r.top && r.neglected.id !== r.top.id ? 'nudge' : 'plus');

// ───────────────────────── 2. Cumul de l'année ─────────────────────────

export const CUM_WEEKS = 52;
const CUM_MIN_SESSIONS = 4;
const RATE_WEEKS = 8;

const dayOfYear = (d) =>
  Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / DAY_MS) + 1;

/** Semaine de l'année (1 à 52) : les 7 premiers jours de janvier sont la semaine 1 ; les 1-2 derniers jours se rangent dans la 52. */
export const weekOfYear = (d) => Math.min(CUM_WEEKS, Math.floor((dayOfYear(d) - 1) / 7) + 1);

/**
 * Le cumul : pour chaque année, le total des séances (`metric` 'sessions') ou du temps en minutes ('time')
 * ajouté semaine après semaine. L'année en cours s'arrête à la semaine d'aujourd'hui ; si 4 semaines sont
 * passées et que le rythme est > 0, `projection` prolonge la courbe jusqu'à la semaine 52 au rythme des
 * 8 dernières semaines COMPLÈTES. `compare` : le total de l'année d'avant à la même semaine.
 */
export const buildCumulative = (sessions, { now = Date.now(), metric = 'sessions', maxYears = 3 } = {}) => {
  const list = validSessions(sessions, now);
  const nowDate = new Date(now);
  const curYear = nowDate.getFullYear();
  const nowWeek = weekOfYear(nowDate);
  const valueOf = (s) => (metric === 'time' ? Math.max(0, s.durationSeconds || 0) / 60 : 1);

  const weekly = new Map();
  for (const s of list) {
    const d = new Date(s.date);
    const y = d.getFullYear();
    if (y > curYear) continue;
    if (!weekly.has(y)) weekly.set(y, new Array(CUM_WEEKS).fill(0));
    weekly.get(y)[weekOfYear(d) - 1] += valueOf(s);
  }
  const years = [...weekly.keys()].filter((y) => y !== curYear).sort((a, b) => a - b).slice(-maxYears);
  years.push(curYear);
  if (!weekly.has(curYear)) weekly.set(curYear, new Array(CUM_WEEKS).fill(0));

  const cumulate = (arr, upTo) => {
    const out = [];
    let run = 0;
    for (let w = 0; w < upTo; w++) {
      run += arr[w];
      out.push(Math.round(run * 10) / 10);
    }
    return out;
  };

  const lines = years.map((year) => {
    const isCurrent = year === curYear;
    return { year, current: isCurrent, values: cumulate(weekly.get(year), isCurrent ? nowWeek : CUM_WEEKS) };
  });

  const total = list.length;
  const cur = lines[lines.length - 1];
  const curWeekly = weekly.get(curYear);

  let projection = null;
  if (nowWeek >= 4 && nowWeek < CUM_WEEKS) {
    const span = Math.min(RATE_WEEKS, nowWeek - 1);
    let sum = 0;
    for (let w = nowWeek - 1 - span; w < nowWeek - 1; w++) sum += curWeekly[w];
    const rate = sum / span;
    if (rate > 0) {
      const start = cur.values[cur.values.length - 1];
      const values = [];
      for (let k = 0; k <= CUM_WEEKS - nowWeek; k++) values.push(Math.round((start + rate * k) * 10) / 10);
      projection = { fromWeek: nowWeek, values, rate: Math.round(rate * 10) / 10, endValue: values[values.length - 1] };
    }
  }

  let compare = null;
  const prevLine = lines.find((l) => l.year === curYear - 1);
  if (prevLine && prevLine.values[CUM_WEEKS - 1] > 0 && cur.values.length) {
    const was = prevLine.values[Math.min(nowWeek, CUM_WEEKS) - 1];
    const is = cur.values[cur.values.length - 1];
    compare = { year: curYear - 1, was, is, delta: Math.round((is - was) * 10) / 10 };
  }

  const all = lines.flatMap((l) => l.values).concat(projection ? projection.values : []);
  return {
    enough: total >= CUM_MIN_SESSIONS,
    metric,
    years: lines,
    nowWeek,
    projection,
    compare,
    maxValue: Math.max(0, ...all),
  };
};

const plural = (n, one, many) => (n > 1 ? many : one);

/** Valeur d'un cumul en mots : « 42 séances », « 6h30 ». */
export const formatCumValue = (metric, v) => {
  if (metric === 'time') return formatTimeLabel(Math.round(v * 60));
  const n = Math.round(v);
  return `${n} ${plural(n, 'chrono', 'chronos')}`;
};

const cumulativeMarked = (c) => {
  if (!c || !c.enough) return '';
  const last = c.years[c.years.length - 1].values;
  const now = last[last.length - 1] || 0;
  const parts = [];
  if (c.compare && c.compare.delta > 0) {
    parts.push(`Tu as **${formatCumValue(c.metric, c.compare.delta)} de plus** qu'à la même date en ${c.compare.year}.`);
  } else if (c.compare && c.compare.delta < 0) {
    // Jamais un reproche : les deux chiffres, sans commentaire.
    parts.push(`À la même date en ${c.compare.year}, tu en étais à ${formatCumValue(c.metric, c.compare.was)} ; aujourd'hui, **${formatCumValue(c.metric, c.compare.is)}**.`);
  } else if (c.compare) {
    parts.push(`Tu es exactement au même point qu'à la même date en ${c.compare.year}.`);
  } else {
    parts.push(`Depuis janvier : **${formatCumValue(c.metric, now)}**.`);
  }
  if (c.projection) parts.push(`À ce rythme, tu finis l'année vers **${formatCumValue(c.metric, c.projection.endValue)}**.`);
  return parts.join(' ');
};
export const cumulativeSentence = (c) => stripMarks(cumulativeMarked(c));
export const cumulativeRemark = (c) => toRemark(cumulativeMarked(c), c && c.compare && c.compare.delta < 0 ? 'nudge' : 'plus');

// ───────────────────────── 3. Courbes par format ─────────────────────────

export const FORMAT_WEEKS = 12;
const FORMAT_MIN_UNITS = 4;

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const mondayOf = (d) => {
  const x = startOfDay(d);
  const iso = x.getDay() === 0 ? 7 : x.getDay();
  x.setDate(x.getDate() - (iso - 1));
  return x;
};
const isoWeek = (d) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t - yearStart) / DAY_MS + 1) / 7);
};

/**
 * Une courbe par format (AMRAP, EMOM, TABATA, BASIC, MIX) sur les `weeks` dernières semaines. Même règle
 * que la répartition des formats : un MIX se compte par exercice et se répartit sur les formats de ses blocs.
 * `timers` : { id, name, color }. Seuls les formats utilisés ont leur courbe, le plus pratiqué d'abord.
 */
export const buildFormatWeeks = (sessions, timers, { now = Date.now(), weeks = FORMAT_WEEKS } = {}) => {
  const list = validSessions(sessions, now);
  const modes = (Array.isArray(timers) ? timers : []).filter((t) => t && t.id);
  const thisMonday = mondayOf(new Date(now));
  const starts = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date(thisMonday);
    d.setDate(d.getDate() - 7 * i);
    starts.push(d.getTime());
  }
  const from = starts[0];
  const to = thisMonday.getTime() + 7 * DAY_MS;

  const counts = {};
  for (const m of modes) counts[m.id] = new Array(weeks).fill(0);
  let units = 0;
  for (const s of list) {
    const t = new Date(s.date).getTime();
    if (t < from || t >= to) continue;
    const idx = Math.min(weeks - 1, Math.floor((t - from) / (7 * DAY_MS)));
    const split = sessionFormatUnits(s);
    for (const id of Object.keys(split)) {
      if (!counts[id]) continue;
      counts[id][idx] += split[id];
      units += split[id];
    }
  }

  const series = modes
    .map((m) => ({
      id: m.id,
      label: m.name || m.label || m.id,
      color: m.color,
      values: counts[m.id],
      total: counts[m.id].reduce((a, v) => a + v, 0),
    }))
    .filter((s) => s.total > 0)
    .sort((a, b) => b.total - a.total);

  const activeWeeks = starts.filter((_, i) => series.some((s) => s.values[i] > 0)).length;
  return {
    enough: units >= FORMAT_MIN_UNITS && activeWeeks >= 2,
    weeks,
    labels: starts.map((t) => `S${isoWeek(new Date(t))}`),
    series,
    total: units,
    maxValue: Math.max(0, ...series.flatMap((s) => s.values)),
  };
};

const formatWeeksMarked = (f) => {
  if (!f || !f.enough || !f.series.length) return '';
  const top = f.series[0];
  const share = f.total > 0 ? pct(top.total / f.total) : 0;
  return `Sur ${f.weeks} semaines, ton format n°1 est **${top.label}** : ${share} % de ce que tu fais.`;
};
export const formatWeeksSentence = (f) => stripMarks(formatWeeksMarked(f));
export const formatWeeksRemark = (f) => toRemark(formatWeeksMarked(f));

// ───────────────────────── 4. Nuage de points : durée × effort ─────────────────────────

export const SCATTER_DAYS = 90;
export const SCATTER_MAX_POINTS = 150;
const SCATTER_MIN_POINTS = 5;
const SCATTER_MIN_SECONDS = 180;

/**
 * Chaque séance = un point : en bas la durée totale (en minutes), en haut son effort réel (repos exclus).
 * Un point ne peut pas dépasser la diagonale (l'effort ne dure pas plus que la séance). La droite de
 * tendance dit combien d'effort tient dans une séance longue. `timers` : { id, name, color }.
 */
export const buildEffortScatter = (sessions, timers, { now = Date.now(), days = SCATTER_DAYS } = {}) => {
  const list = validSessions(sessions, now);
  const modes = new Map((Array.isArray(timers) ? timers : []).filter((t) => t && t.id).map((t) => [t.id, t]));
  const since = now - days * DAY_MS;

  const points = [];
  for (const s of list) {
    const t = new Date(s.date).getTime();
    if (t < since || !modes.has(s.timerId)) continue;
    const dur = Math.max(0, s.durationSeconds || 0);
    if (dur < SCATTER_MIN_SECONDS) continue;
    const work = Math.min(dur, sessionWorkSeconds(s));
    points.push({ t, x: dur / 60, y: work / 60, mode: s.timerId });
  }
  points.sort((a, b) => a.t - b.t);
  const shown = points.slice(-SCATTER_MAX_POINTS);

  const sumX = shown.reduce((a, p) => a + p.x, 0);
  const sumY = shown.reduce((a, p) => a + p.y, 0);
  const axis = niceMinutes(Math.max(1, ...shown.map((p) => Math.max(p.x, p.y))));
  const trend = shown.length >= SCATTER_MIN_POINTS ? trendLine(shown) : null;

  const present = [];
  for (const p of shown) if (!present.includes(p.mode)) present.push(p.mode);

  return {
    enough: shown.length >= SCATTER_MIN_POINTS,
    days,
    points: shown.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, mode: p.mode })),
    modes: present.map((id) => ({ id, label: modes.get(id).name || modes.get(id).label || id, color: modes.get(id).color })),
    axisMax: axis.max,
    axisStep: axis.step,
    trend: trend && { slope: trend.slope, intercept: trend.intercept, r2: trend.r2 },
    effortPct: sumX > 0 ? Math.round((sumY / sumX) * 100) : 0,
  };
};

const scatterMarked = (sc) => {
  if (!sc || !sc.enough) return '';
  return `En moyenne, **${sc.effortPct} %** de ton chrono est de l'effort réel : le reste, ce sont les repos et les pauses.`;
};
export const scatterSentence = (sc) => stripMarks(scatterMarked(sc));
export const scatterRemark = (sc) => toRemark(scatterMarked(sc));
