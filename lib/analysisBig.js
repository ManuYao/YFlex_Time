// Les calculs de la page « Analyse avancée » en grand (maquette validée le 15/12/2026).
// PUR : aucun import React Native, testable en Node (E:\ftb\ambiance\tools\test-analysis-big.mjs).
//
// Chaque chapitre rend, à partir des VRAIES données de l'app, tout ce que l'écran affiche : la grande phrase
// d'ouverture, le gros chiffre de chaque carte, la forme des graphiques (chemins SVG prêts à dessiner) et la phrase
// calme du bas. Règles de ton (jamais un reproche) :
//  - `up` ('+') : ça monte ; `flat` ('→') : ça tient ou c'est un simple constat ; `down` ('−') : ça baisse, dit sans jugement ;
//  - une phrase n'est écrite que s'il y a assez de données pour qu'elle dise vrai ; sinon on garde un constat neutre ;
//  - « mieux réparti » = plus de groupes travaillés chaque semaine (jamais des parts égales), conseil indicatif seulement.
// Les passages entre ** ** sont mis en avant à l'écran (`markedToParts`).
import { MUSCLE_SOURCES, markedToParts } from './analysisCurves.js';
import { weekLabel } from './weekLabel.js';
import { UNKNOWN_GROUP, sanitizeMuscle } from './muscleSplitShape.js';
import {
  closedPath,
  formatMinutesAxis,
  labelSide,
  monotonePath,
  niceMax,
  niceMinutes,
  polar,
  radarPoints,
} from './curvePaths.js';

// « Le repos d'abord » (lib/restSignal.js, demande du 10/12/2026) : quand la personne s'est entraînée 6 jours sur 7, aucune
// phrase de cette page ne l'invite à en faire plus (« ton record t'attend », « le prochain chrono remplit cette carte »…) :
// les builders reçoivent `rest` et passent à un constat qui décrit seulement. Le rythme par jour dit même de se reposer.
import { needsRest, restDayCount } from './restSignal.js';

export { markedToParts, needsRest };

const DAY_MS = 86400000;

export const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const MONTH_ABBR = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];
export const WEEKDAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export const WEEKDAY_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

const f1 = (n) => (Math.round(n * 10) / 10).toString();
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const plural = (n, one, many) => (n > 1 ? many : one);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const pct = (ratio) => Math.round(ratio * 100);
const sum = (list) => list.reduce((a, v) => a + v, 0);

// ───────────────────────── Écriture des nombres ─────────────────────────

/**
 * Une durée en mots : « 24 min », « 5 h 25 », « 1 h 05 » (au-delà d'une heure : EN HEURES, jamais « 90 min »).
 * `short` : à partir de 10 h on laisse tomber les minutes (« 30 h »), pour les très gros chiffres.
 */
export const fmtDur = (seconds, { short = false } = {}) => {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s} s`;
  const totalMin = Math.round(s / 60);
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (short && h >= 10) return `${h} h`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
};

/** 1240 → « 1 240 » (espace insécable). */
export const fmtCount = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');

/** Une moyenne : entière au-dessus de 10, une décimale (à virgule) en dessous. */
export const fmtAvg = (x) => (x >= 10 ? String(Math.round(x)) : f1(x).replace('.', ','));

/** Hauteur d'une barre : proportionnelle, jamais plus basse que `minH` (une barre vide reste visible). */
export const barHeight = (value, max, barMax, minH = 6) => (max > 0 ? Math.max(minH, Math.round((barMax * Math.max(0, value)) / max)) : minH);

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
/** Mois (0 à 11) situé `back` mois avant celui de `now`. */
export const monthBack = (now, back) => (((now.getMonth() - back) % 12) + 12) % 12;

/** Avancement du mois : projection de fin de mois au rythme actuel (null si trop tôt, déjà fini, ou rien à projeter). */
export const projectMonth = (value, now) => {
  const day = now.getDate();
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  if (day < 7 || day >= dim || !(value > 0)) return null;
  const p = Math.round((value / day) * dim);
  return p > value ? p : null;
};

// ───────────────────────── Le haut de la page ─────────────────────────

/** L'anneau de 60 graduations : ce mois face à ton meilleur mois, le total au centre, trois repères dessous. */
export const buildTop = (stats, now = new Date()) => {
  const total = (stats.formatBreakdown || []).reduce((s, f) => s + f.count, 0);
  const mc = stats.monthlyCounts || [];
  const cur = mc.length ? mc[mc.length - 1] : 0;
  let best = 0;
  let bestIdx = -1;
  mc.forEach((v, i) => {
    if (v > 0 && v >= best) {
      best = v;
      bestIdx = i;
    }
  });
  const lit = best > 0 ? clamp(Math.round((60 * cur) / best), cur > 0 ? 1 : 0, 60) : 0;
  const isBest = bestIdx === mc.length - 1;
  const bestName = bestIdx >= 0 ? MONTH_NAMES[monthBack(now, mc.length - 1 - bestIdx)] : '';
  const lead = isBest || bestIdx < 0 ? `Ce mois : **${cur}** · ton meilleur mois` : `Ce mois : **${cur}** · ton record : ${best} en ${bestName}`;
  const avg = stats.rhythm ? stats.rhythm.avgSeconds : 0;
  return {
    total,
    lit,
    lead,
    trio: [
      { value: fmtDur(stats.totalSeconds, { short: true }), label: 'TEMPS TOTAL' },
      { value: avg > 0 ? fmtDur(avg, { short: true }) : '—', label: 'CHRONO MOYEN' },
      { value: `${stats.bestStreak || 0} j`, label: 'RECORD STREAK' },
    ],
  };
};

/** Les 60 graduations de l'anneau : `lit` allumées (en or), le reste éteint. Rend deux chemins SVG. */
export const ringTicks = (size, lit, { stroke = 16, count = 60 } = {}) => {
  const cx = size / 2;
  const rOut = size / 2 - 4;
  const rIn = rOut - stroke;
  const on = [];
  const off = [];
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const d = `M${f1(cx + c * rIn)} ${f1(cx + s * rIn)} L${f1(cx + c * rOut)} ${f1(cx + s * rOut)}`;
    (i < lit ? on : off).push(d);
  }
  return { on: on.join(' '), off: off.join(' ') };
};

// ───────────────────────── Chapitre TEMPS ─────────────────────────

/** Le nuage de points « durée × effort » : tout le dessin, en pixels, pour une carte de largeur `W`. */
export const scatterGeometry = (sc, W = 302, H = 240) => {
  const L = 30;
  const R = 10;
  const T = 14;
  const B = 26;
  const pw = W - L - R;
  const ph = H - T - B;
  const points = sc.points || [];
  const xMax = niceMinutes(Math.max(1, ...points.map((p) => p.x)), 4).max;
  const yAxis = niceMinutes(Math.max(1, ...points.map((p) => p.y)), 3);
  const yMax = yAxis.max;
  const xOf = (d) => L + (d / xMax) * pw;
  const yOf = (e) => T + ph - (e / yMax) * ph;
  const dot = (x, y, r) => `M${f1(x - r)} ${f1(y)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;

  const byMode = {};
  for (const p of points) (byMode[p.mode] = byMode[p.mode] || []).push(p);
  const dots = Object.keys(byMode).map((id) => ({ id, d: byMode[id].map((p) => dot(xOf(p.x), yOf(p.y), 4.6)).join(' ') }));
  const halo = (byMode.mix || []).map((p) => dot(xOf(p.x), yOf(p.y), 9)).join(' ');

  const sx = sum(points.map((p) => p.x));
  const sy = sum(points.map((p) => p.y));
  const ratio = sx > 0 ? sy / sx : 0;
  const diagEnd = Math.min(xMax, yMax);
  const trendEnd = ratio > 0 ? Math.min(xMax, yMax / ratio) : 0;
  const yt = [];
  for (let v = yAxis.step; v <= yMax + 1e-9; v += yAxis.step) yt.push({ text: String(v), top: yOf(v) - 6 });

  return {
    W,
    H,
    grid: yt.map((t) => `M${L} ${f1(t.top + 6)} H${W - R}`).join(' '),
    base: `M${L} ${f1(yOf(0))} H${W - R}`,
    diag: `M${f1(xOf(0))} ${f1(yOf(0))} L${f1(xOf(diagEnd))} ${f1(yOf(diagEnd))}`,
    trend: ratio > 0 ? `M${f1(xOf(0))} ${f1(yOf(0))} L${f1(xOf(trendEnd))} ${f1(yOf(trendEnd * ratio))}` : '',
    dots,
    halo,
    yt: yt.map((t) => ({ text: t.text, top: f1(t.top) })),
    xt: [
      { text: '0', left: f1(xOf(0) - 24), align: 'center' },
      { text: formatMinutesAxis(xMax / 2), left: f1(xOf(xMax / 2) - 24), align: 'center' },
      { text: formatMinutesAxis(xMax), left: f1(W - 48), align: 'right' },
    ],
  };
};

/** La phrase sous le nuage : ce que deviennent les longs chronos par rapport aux courts. */
export const scatterNote = (sc) => {
  if (!sc || !sc.enough) return null;
  const points = sc.points;
  const long = points.filter((p) => p.x >= 30);
  const short = points.filter((p) => p.x < 30);
  const ratio = (list) => {
    const x = sum(list.map((p) => p.x));
    return x > 0 ? sum(list.map((p) => p.y)) / x : null;
  };
  if (long.length >= 3 && short.length >= 3) {
    const rl = ratio(long);
    const rs = ratio(short);
    if (rl !== null && rs !== null) {
      // Le format qui domine les longs chronos, nommé seulement s'il en fait l'essentiel (60 % ou plus).
      const counts = {};
      long.forEach((p) => (counts[p.mode] = (counts[p.mode] || 0) + 1));
      const topId = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      const topLabel = counts[topId] / long.length >= 0.6 ? (sc.modes.find((m) => m.id === topId) || {}).label : null;
      if (rl >= rs - 0.05) {
        return {
          tone: 'up',
          text: topLabel
            ? `Tes longs **${topLabel}** gardent **${pct(rl)} %** d'effort : ils ne ralentissent pas avec la durée.`
            : `Tes chronos longs gardent **${pct(rl)} %** d'effort : ils ne ralentissent pas avec la durée.`,
        };
      }
      return {
        tone: 'flat',
        text: `Plus un chrono est long, plus il compte de repos : **${pct(rl)} %** d'effort au-delà de 30 min, ${pct(rs)} % sur les courts.`,
      };
    }
  }
  return { tone: 'flat', text: `En moyenne, **${sc.effortPct} %** de ton chrono est de l'effort réel : le reste, ce sont les repos et les pauses.` };
};

/** Le chapitre Temps : grande phrase, temps sous tension (4 semaines), temps par format. */
export const buildTime = (stats, now = new Date()) => {
  const total = stats.totalSeconds || 0;
  const modes = (stats.modeTimes || []).filter((m) => m.seconds > 0).sort((a, b) => b.seconds - a.seconds);
  const top = modes[0] || null;
  const t = stats.tension || { seconds: 0, totalSeconds: 0, weekly: [0, 0, 0, 0], deltaPct: null, prevSeconds: 0 };
  const effortPct = total > 0 ? Math.min(100, Math.round((t.totalSeconds / total) * 100)) : 0;

  const intro = {
    kick: 'TEMPS',
    big: total > 0 ? `${fmtDur(total, { short: true }).toUpperCase()} DE CHRONO` : 'TON TEMPS',
    lead: top
      ? `Dont **${fmtDur(top.seconds)}** ${top.id === 'home' ? 'à la maison' : `en ${top.label}`}. Ton effort réel, repos exclus : **${effortPct} %**.`
      : 'Dès ton premier chrono, ton temps se dessine ici.',
  };

  // Temps sous tension : 4 semaines, la semaine en cours en or.
  const monday = mondayOf(now);
  const weekly = (t.weekly || []).slice(-4);
  const bars = weekly.map((min, i) => {
    const last = i === weekly.length - 1;
    const d = new Date(monday);
    d.setDate(d.getDate() - 7 * (weekly.length - 1 - i));
    const label = last ? 'EN COURS' : weekLabel(d);
    return { key: `w${i}`, value: min, text: fmtDur(min * 60), label, kind: last ? 'hot' : 'dim' };
  });
  const monthName = MONTH_NAMES[now.getMonth()];
  const prevName = MONTH_NAMES[monthBack(now, 1)];
  let delta = null;
  if (t.deltaPct !== null && t.deltaPct !== undefined) {
    const d = t.deltaPct;
    delta = {
      text: `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)} %`,
      tone: d > 0 ? 'up' : d < 0 ? 'down' : 'flat',
      caption: `vs ${prevName}, mois entier`,
    };
  }
  const proj = projectMonth(t.seconds, now);
  const prev = t.prevSeconds || 0;
  let note;
  if (!(t.seconds > 0)) {
    note = {
      tone: 'flat',
      text: needsRest(stats) ? 'Pas d\'effort mesuré ce mois-ci pour l\'instant.' : 'Pas encore d\'effort mesuré ce mois-ci : le prochain chrono remplit cette carte.',
    };
  } else if (proj && prev > 0) {
    note = {
      tone: proj >= prev ? 'up' : 'flat',
      text: `À ce rythme, ${monthName} finit vers **${fmtDur(proj, { short: true })}**, ${proj >= prev ? 'au-dessus de' : 'un peu sous'} ${prevName} (${fmtDur(prev)}).`,
    };
  } else {
    note = { tone: 'flat', text: `Ce mois-ci, tu as passé **${fmtDur(t.seconds)}** en effort réel.` };
  }
  // Les deux mois côte à côte (deux tuiles, forme du Profil) : le mois en cours projeté, le précédent entier.
  const months =
    t.seconds > 0 && proj && prev > 0
      ? {
          now: { label: cap(monthName), value: `~${fmtDur(proj, { short: true })}`, sub: 'prévu à ce rythme' },
          prev: { label: cap(prevName), value: fmtDur(prev), sub: 'mois entier' },
        }
      : null;
  const tension = { hero: fmtDur(t.seconds), delta, bars, note, months, max: Math.max(1, ...weekly) };

  // Temps par format : une barre par mode, la plus longue pleine (`share` = la part du total, en %).
  const maxSec = modes.length ? modes[0].seconds : 1;
  const sumSec = sum(modes.map((m) => m.seconds));
  const rows = modes.map((m) => ({
    id: m.id,
    label: m.label,
    color: m.color,
    text: fmtDur(m.seconds),
    w: Math.max(2, (m.seconds / maxSec) * 100),
    share: sumSec > 0 ? (m.seconds / sumSec) * 100 : 0,
  }));
  let formatNote = null;
  if (modes.length >= 2) {
    formatNote = { tone: 'flat', text: `**${modes[0].label}** et **${modes[1].label}** font **${pct((modes[0].seconds + modes[1].seconds) / sumSec)} %** de ton temps.` };
  } else if (modes.length === 1) {
    formatNote = { tone: 'flat', text: `Tout ton temps est en **${modes[0].label}**.` };
  }
  const perFormat = { hero: fmtDur(total, { short: true }), rows, note: formatNote };

  return { intro, tension, perFormat };
};

// ───────────────────────── Chapitre FORMATS ─────────────────────────

const FORMAT_TAGLINES = { basic: 'TON TERRAIN', emom: 'TA CADENCE', tabata: 'TON INTENSITÉ', amrap: 'TON DÉFI', mix: 'TON ENCHAÎNEMENT' };

/** Les arcs d'un anneau de parts : un arc par format, un petit vide entre deux. */
export const donutArcs = (rows, { cx = 115, cy = 115, r = 96, gap = 0.03 } = {}) => {
  const total = sum(rows.map((x) => x.count));
  if (!(total > 0)) return [];
  if (rows.length === 1) {
    return [{ id: rows[0].id, color: rows[0].color, d: `M${f1(cx + r)} ${f1(cy)} A${r} ${r} 0 1 1 ${f1(cx - r)} ${f1(cy)} A${r} ${r} 0 1 1 ${f1(cx + r)} ${f1(cy)}` }];
  }
  const out = [];
  let start = -Math.PI / 2;
  for (const row of rows) {
    const span = (row.count / total) * Math.PI * 2;
    let a0 = start + gap;
    let a1 = start + span - gap;
    if (a1 <= a0) {
      a0 = start;
      a1 = start + Math.max(span, 0.001);
    }
    const large = a1 - a0 > Math.PI ? 1 : 0;
    out.push({
      id: row.id,
      color: row.color,
      d: `M${f1(cx + Math.cos(a0) * r)} ${f1(cy + Math.sin(a0) * r)} A${r} ${r} 0 ${large} 1 ${f1(cx + Math.cos(a1) * r)} ${f1(cy + Math.sin(a1) * r)}`,
    });
    start += span;
  }
  return out;
};

/** Les courbes par format sur 12 semaines : le format `activeId` en vedette (trait épais, aire, pic), les autres en retrait. */
export const lineChartGeometry = (f, activeId, W = 302, H = 230) => {
  const L = 26;
  const R = 14;
  const T = 34;
  const B = 22;
  const pw = W - L - R;
  const ph = H - T - B;
  const n = f.labels.length;
  const axis = niceMax(Math.max(1, f.maxValue), 2);
  const xOf = (i) => L + (n > 1 ? (i / (n - 1)) * pw : pw / 2);
  const yOf = (v) => T + ph - (v / axis.max) * ph;
  const baseY = yOf(0);
  const dot = (x, y, r) => `M${f1(x - r)} ${f1(y)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const pathOf = (s) => monotonePath(s.values.map((v, i) => ({ x: xOf(i), y: yOf(v) })));

  const active = f.series.find((s) => s.id === activeId) || f.series[0];
  const others = f.series.filter((s) => s !== active).map((s) => ({ id: s.id, color: s.color, d: pathOf(s) }));
  let peakIdx = 0;
  active.values.forEach((v, i) => {
    if (v > active.values[peakIdx]) peakIdx = i;
  });
  const px = xOf(peakIdx);
  const py = yOf(active.values[peakIdx]);
  const d = pathOf(active);
  const yt = [];
  for (let v = axis.step; v <= axis.max + 1e-9; v += axis.step) yt.push({ text: String(v), top: f1(yOf(v) - 6) });
  const ticks = [];
  for (let i = 0; i < n; i += 3) ticks.push(i);
  if (ticks[ticks.length - 1] !== n - 1 && n - 1 - ticks[ticks.length - 1] >= 2) ticks.push(n - 1);
  if (!ticks.some((i) => Math.abs(i - peakIdx) <= 1)) ticks.push(peakIdx);

  return {
    W,
    H,
    grid: yt.map((t) => `M${L} ${f1(Number(t.top) + 6)} H${W - R}`).join(' '),
    base: `M${L} ${f1(baseY)} H${W - R}`,
    others,
    active: {
      id: active.id,
      color: active.color,
      label: active.label,
      d,
      area: `${d} L${f1(xOf(n - 1))} ${f1(baseY)} L${f1(xOf(0))} ${f1(baseY)} Z`,
      peakIdx,
      peakValue: active.values[peakIdx],
      peakLabel: f.labels[peakIdx],
      halo: dot(px, py, 10),
      peak: dot(px, py, 5),
    },
    pill: { left: f1(clamp(px - 22, 0, W - 44)), top: f1(py - 36 < 0 ? py + 12 : py - 36) },
    yt,
    // Centré sous son point (largeur 48), sans sortir du dessin.
    xt: ticks.map((i) => ({ text: f.labels[i], left: f1(clamp(xOf(i) - 24, 0, W - 48)), hot: i === peakIdx })),
  };
};

/** La phrase du graphique par format : les 6 dernières semaines face aux 6 d'avant, pour le format en vedette. */
export const formatTrendNote = (series) => {
  if (!series || !series.values || series.values.length < 8) return null;
  const v = series.values;
  const half = Math.min(6, Math.floor(v.length / 2));
  const recent = sum(v.slice(-half)) / half;
  const earlier = sum(v.slice(-2 * half, -half)) / half;
  const name = series.label;
  if (!(recent > 0) && !(earlier > 0)) return null;
  if (!(earlier > 0)) {
    return { tone: 'up', text: `**${name}** est apparu dans tes semaines récemment : **${fmtAvg(recent)}** par semaine en moyenne.` };
  }
  const ratio = recent / earlier;
  if (ratio >= 2) return { tone: 'up', text: `Ces ${half} dernières semaines, tu fais **${Math.round(ratio)} fois plus** de ${name} par semaine qu'avant.` };
  if (ratio >= 1.15) return { tone: 'up', text: `Ces ${half} dernières semaines, tu fais **${Math.round((ratio - 1) * 100)} % de plus** de ${name} par semaine qu'avant.` };
  if (ratio <= 0.85) return { tone: 'flat', text: `Ces ${half} dernières semaines : **${fmtAvg(recent)}** ${name} par semaine, contre ${fmtAvg(earlier)} avant.` };
  return { tone: 'flat', text: `Un rythme stable : environ **${fmtAvg(recent)}** ${name} par semaine.` };
};

/** Le chapitre Formats : grande phrase + répartition en anneau. (Les courbes viennent de buildFormatWeeks.) */
export const buildFormats = (stats) => {
  const rows = (stats.formatBreakdown || []).filter((f) => f.count > 0).sort((a, b) => b.count - a.count);
  const total = sum(rows.map((r) => r.count));
  const top = rows[0] || null;
  let lead = 'Dès ton premier chrono, la répartition de tes formats se dessine ici.';
  if (top) {
    lead = `**${pct(top.count / total)} %** de tes chronos.`;
    if (rows.length >= 3 && Math.abs(rows[1].count - rows[2].count) <= Math.max(2, Math.round(rows[1].count * 0.2))) {
      lead += ` Puis ${rows[1].label} et ${rows[2].label}, presque à égalité.`;
    } else if (rows.length >= 2) {
      lead += ` Puis ${rows[1].label}.`;
    }
  }
  const intro = {
    kick: 'FORMATS',
    big: top ? `${top.label.toUpperCase()}, ${FORMAT_TAGLINES[top.id] || 'TON FORMAT'}` : 'TES FORMATS',
    lead,
  };
  return {
    intro,
    total,
    rows: rows.map((r) => ({ id: r.id, label: r.label, color: r.color, count: r.count, pct: pct(r.count / total) })),
    arcs: donutArcs(rows),
  };
};

// ───────────────────────── Chapitre RYTHME ─────────────────────────

/** Le comparatif mensuel (6 mois), le jour fort de la semaine et les trois repères de durée. */
export const buildRhythm = (stats, now = new Date()) => {
  const mc = stats.monthlyCounts || [];
  const labels = stats.monthlyLabels || [];
  const n = mc.length;
  const cur = n ? mc[n - 1] : 0;
  const past = mc.slice(0, -1);
  let prevBest = 0;
  let prevBestIdx = -1;
  past.forEach((v, i) => {
    if (v > 0 && v >= prevBest) {
      prevBest = v;
      prevBestIdx = i;
    }
  });
  const avg = n ? Math.round(sum(mc) / n) : 0;
  const proj = projectMonth(cur, now);
  const monthName = MONTH_NAMES[now.getMonth()];
  const bestName = prevBestIdx >= 0 ? MONTH_NAMES[monthBack(now, n - 1 - prevBestIdx)] : '';
  const rhythm = stats.rhythm || { weekdayCounts: [0, 0, 0, 0, 0, 0, 0], favoriteWeekday: null, avgSeconds: 0, longestSeconds: 0 };
  const fav = rhythm.favoriteWeekday;

  const total = sum(rhythm.weekdayCounts);
  const intro = { kick: 'RYTHME', big: fav !== null && fav !== undefined ? `LE ${WEEKDAY_NAMES[fav].toUpperCase()}, C'EST TON JOUR` : 'TON RYTHME', lead: '' };
  if (proj && prevBest > 0 && proj > prevBest) intro.lead = `Et ${monthName} est parti pour battre ton record de ${bestName}.`;
  else if (prevBest > 0 && cur > prevBest) intro.lead = `${cap(monthName)} bat déjà ton record de ${bestName}.`;
  else intro.lead = `**${cur}** ${plural(cur, 'chrono', 'chronos')} ce mois-ci, **${avg}** par mois en moyenne.`;

  // Comparatif mensuel : le mois en cours (avec sa projection en pointillé), le record en blanc, les autres en retrait.
  const projected = proj && proj > cur ? proj : null;
  const scaleMax = Math.max(1, ...mc, projected || 0);
  const months = mc.map((v, i) => {
    const now_ = i === n - 1;
    const rec = !now_ && i === prevBestIdx;
    return {
      key: `m${i}`,
      value: v,
      ghost: now_ && projected ? projected : null,
      text: now_ && projected ? `≈ ${projected}` : String(v),
      label: labels[i] || '',
      kind: now_ ? 'hot' : rec ? 'record' : 'dim',
    };
  });
  let monthlyNote;
  if (projected && prevBest > 0 && projected > prevBest) {
    monthlyNote = { tone: 'up', text: `À ce rythme, ${monthName} finit vers **${projected}** chronos : un nouveau record.` };
  } else if (prevBest > 0 && cur > prevBest) {
    monthlyNote = { tone: 'up', text: `${cap(monthName)} est déjà ton meilleur mois : **${cur}** chronos.` };
  } else if (projected) {
    monthlyNote = {
      tone: projected >= avg ? 'up' : 'flat',
      text: `À ce rythme, ${monthName} finit vers **${projected}** chronos${projected >= avg ? `, au-dessus de ta moyenne (${avg})` : ''}.`,
    };
  } else {
    monthlyNote = { tone: 'flat', text: `**${cur}** ${plural(cur, 'chrono', 'chronos')} ce mois-ci, pour une moyenne de **${avg}** par mois.` };
  }
  const monthly = {
    hero: String(cur),
    unit: `CE MOIS · AU ${now.getDate()} ${MONTH_ABBR[now.getMonth()]}`,
    bars: months,
    scaleMax,
    avg,
    note: monthlyNote,
  };

  // Jours de la semaine : le jour fort en or.
  const counts = rhythm.weekdayCounts;
  const dayMax = Math.max(1, ...counts);
  const days = counts.map((v, i) => ({ key: `d${i}`, value: v, text: String(v), label: WEEKDAY_INITIALS[i], kind: fav === i ? 'hot' : 'dim', strong: fav === i }));
  let dayNote = null;
  if (needsRest(stats)) {
    dayNote = { tone: 'flat', text: `Tu t'es entraîné **${restDayCount(stats)} jours sur 7** : le repos fait partie du progrès.` };
  } else if (total >= 5) {
    const min = Math.min(...counts);
    const calm = counts.map((v, i) => (v === min ? i : -1)).filter((i) => i >= 0);
    if (min < dayMax) {
      if (calm.length === 1) dayNote = { tone: 'flat', text: `${cap(WEEKDAY_NAMES[calm[0]])} est ton jour calme : **${min}** ${plural(min, 'chrono', 'chronos')}.` };
      else if (calm.length === 2) dayNote = { tone: 'flat', text: `${cap(WEEKDAY_NAMES[calm[0]])} et ${WEEKDAY_NAMES[calm[1]]} sont tes jours calmes : **${min}** ${plural(min, 'chrono', 'chronos')} chacun.` };
      else dayNote = { tone: 'flat', text: `Tes jours les plus calmes : ${calm.slice(0, 3).map((i) => WEEKDAY_NAMES[i]).join(', ')}.` };
    }
  }
  const weekday = {
    heroText: fav !== null && fav !== undefined ? WEEKDAY_NAMES[fav].toUpperCase() : String(total),
    unit: fav !== null && fav !== undefined ? `TON JOUR FORT · ${counts[fav]} ${plural(counts[fav], 'CHRONO', 'CHRONOS')}` : total > 0 ? 'CHRONOS AU TOTAL · AUCUN JOUR NE SE DÉTACHE' : 'AUCUN CHRONO POUR L\'INSTANT',
    bars: days,
    max: dayMax,
    trio: [
      { value: rhythm.avgSeconds > 0 ? fmtDur(rhythm.avgSeconds, { short: true }) : '—', label: 'CHRONO MOYEN' },
      { value: rhythm.longestSeconds > 0 ? fmtDur(rhythm.longestSeconds, { short: true }) : '—', label: 'PLUS LONG' },
      { value: `${stats.bestStreak || 0} j`, label: 'RECORD STREAK' },
    ],
    note: dayNote,
  };

  return { intro, monthly, weekday };
};

/** Le cumul de l'année en cours, tout le dessin en pixels (null s'il n'y a pas assez de séances). */
export const buildCumulativeView = (cum, stats, now = new Date(), W = 302, H = 220) => {
  if (!cum || !cum.enough || !cum.years || !cum.years.length) return null;
  const metric = cum.metric;
  const curLine = cum.years[cum.years.length - 1];
  const vals = curLine.values;
  const year = curLine.year;
  const total = vals.length ? vals[vals.length - 1] : 0;
  const fmtVal = (v) => (metric === 'time' ? fmtDur(v * 60, { short: true }) : String(Math.round(v)));
  const proj = cum.projection;

  const L = 32;
  const R = 14;
  const T = 30;
  const B = 22;
  const pw = W - L - R;
  const ph = H - T - B;
  const firstIdx = vals.findIndex((v) => v > 0);
  const wStart = Math.max(0, firstIdx - 1);
  const span = Math.max(1, 51 - wStart);
  const xOf = (w) => L + ((w - wStart) / span) * pw;
  const axis = niceMax(Math.max(1, total, proj ? proj.endValue : 0), 2);
  const yOf = (v) => T + ph - (v / axis.max) * ph;
  const baseY = yOf(0);
  const dot = (x, y, r) => `M${f1(x - r)} ${f1(y)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;

  const pts = [];
  for (let w = wStart; w < vals.length; w++) pts.push({ x: xOf(w), y: yOf(vals[w]) });
  const line = pts.length >= 2 ? monotonePath(pts) : pts.length === 1 ? `M${f1(pts[0].x)} ${f1(pts[0].y)}` : '';
  const end = pts.length ? pts[pts.length - 1] : { x: xOf(wStart), y: baseY };
  const yt = [];
  for (let v = axis.step; v <= axis.max + 1e-9; v += axis.step) yt.push({ text: metric === 'time' ? fmtDur(v * 60, { short: true }) : String(Math.round(v)), top: f1(yOf(v) - 6) });

  const xt = [];
  for (let m = 0; m < 12; m++) {
    const center = Math.min(51, Math.floor((new Date(year, m, 15).getTime() - new Date(year, 0, 1).getTime()) / DAY_MS / 7));
    if (center < wStart) continue;
    xt.push({ text: MONTH_INITIALS[m], left: f1(xOf(center) - 12), hot: m === now.getMonth() });
  }

  // Phrase du bas : la même date l'an dernier, sinon le mois record face aux mois d'avant.
  let note = null;
  if (cum.compare && cum.compare.delta > 0) {
    note = { tone: 'up', text: `Tu as **${fmtCumNote(metric, cum.compare.delta)} de plus** qu'à la même date en ${cum.compare.year}.` };
  } else if (cum.compare && cum.compare.delta < 0) {
    note = { tone: 'flat', text: `À la même date en ${cum.compare.year}, tu en étais à ${fmtCumNote(metric, cum.compare.was)} ; aujourd'hui, **${fmtCumNote(metric, cum.compare.is)}**.` };
  } else if (cum.compare) {
    note = { tone: 'flat', text: `Tu es exactement au même point qu'à la même date en ${cum.compare.year}.` };
  } else if (metric === 'sessions' && stats && stats.monthlyCounts && stats.monthlyCounts.length >= 3) {
    const mc = stats.monthlyCounts.slice(0, -1);
    let bi = -1;
    mc.forEach((v, i) => {
      if (v > 0 && (bi < 0 || v >= mc[bi])) bi = i;
    });
    const before = bi > 0 ? sum(mc.slice(0, bi)) : 0;
    if (bi > 0 && before > 0 && mc[bi] > before) {
      const name = MONTH_NAMES[monthBack(now, mc.length - bi)];
      note = { tone: 'up', text: `${cap(name)} a fait plus que les ${bi} mois d'avant réunis : **${mc[bi]}** contre ${before}.` };
    }
  }
  if (!note) note = { tone: 'flat', text: `Depuis janvier : **${fmtCumNote(metric, total)}**.` };

  return {
    W,
    H,
    metric,
    hero: fmtVal(total),
    unit: `${metric === 'time' ? 'DE CHRONO' : 'CHRONOS'} EN ${year}`,
    sub: proj ? `≈ ${fmtVal(proj.endValue)} au 31 décembre, à ce rythme` : `Depuis le 1er janvier ${year}`,
    grid: yt.map((t) => `M${L} ${f1(Number(t.top) + 6)} H${W - R}`).join(' '),
    base: `M${L} ${f1(baseY)} H${W - R}`,
    line,
    area: line ? `${line} L${f1(end.x)} ${f1(baseY)} L${f1(pts.length ? pts[0].x : end.x)} ${f1(baseY)} Z` : '',
    proj: proj ? `M${f1(end.x)} ${f1(end.y)} L${f1(xOf(51))} ${f1(yOf(proj.endValue))}` : '',
    halo: dot(end.x, end.y, 10),
    end: dot(end.x, end.y, 5),
    projEnd: proj ? dot(xOf(51), yOf(proj.endValue), 4) : '',
    pill: { left: f1(Math.max(L, end.x - 46 - 14)), top: f1(end.y - 11), text: fmtVal(total) },
    projLabel: proj ? { text: `≈ ${fmtVal(proj.endValue)}`, top: f1(Math.max(0, yOf(proj.endValue) - 22)) } : null,
    yt,
    xt,
    note,
  };
};

const fmtCumNote = (metric, v) => (metric === 'time' ? fmtDur(v * 60) : `${Math.round(v)} ${plural(Math.round(v), 'chrono', 'chronos')}`);

// ───────────────────────── Chapitre CORPS ─────────────────────────

/** « PECS / TRICEPS » → « Pecs / Triceps ». */
export const niceGroupLabel = (label) =>
  String(label || '')
    .split('/')
    .map((p) => cap(p.trim().toLowerCase()))
    .join(' / ');

/**
 * Combien de groupes de muscu (le cardio se compte à part) tu travailles par semaine : les 28 derniers jours face aux
 * 28 d'avant, semaine par semaine (une semaine sans MIX ni Maison ne compte pas). `ok` seulement avec 3 séances sur la
 * période et au moins 14 jours de recul : jamais une phrase sur trop peu de données.
 */
export const buildCoverage = (sessions, { now = Date.now() } = {}) => {
  const list = (Array.isArray(sessions) ? sessions : []).filter(
    (s) => s && !s.pendingDelete && MUSCLE_SOURCES.includes(s.timerId) && Number.isFinite(new Date(s.date).getTime())
  );
  const cur = [new Set(), new Set(), new Set(), new Set()];
  const prev = [new Set(), new Set(), new Set(), new Set()];
  let sessionsNow = 0;
  let first = Infinity;
  for (const s of list) {
    const m = sanitizeMuscle(s.muscle);
    if (!m) continue;
    const t = new Date(s.date).getTime();
    first = Math.min(first, t);
    const age = Math.max(0, Math.floor((now - t) / DAY_MS));
    let bucket = null;
    if (age < 28) {
      bucket = cur[Math.floor(age / 7)];
      sessionsNow += 1;
    } else if (age < 56) bucket = prev[Math.floor((age - 28) / 7)];
    if (!bucket) continue;
    for (const key of Object.keys(m)) {
      if (key === UNKNOWN_GROUP || key === 'cardio') continue;
      if (m[key][0] + m[key][1] > 0) bucket.add(key);
    }
  }
  const avg = (buckets) => {
    const sizes = buckets.map((b) => b.size).filter((n) => n > 0);
    return sizes.length ? sum(sizes) / sizes.length : null;
  };
  const a = avg(cur);
  const b = avg(prev);
  const ok = sessionsNow >= 3 && a !== null && now - first >= 14 * DAY_MS;
  return { ok, now: a, prev: b, sessions: sessionsNow };
};

/** La phrase d'équilibre (plus de groupes par semaine = mieux réparti) ou null s'il y a trop peu de données. */
export const coverageNote = (cov) => {
  if (!cov || !cov.ok) return null;
  const now = cov.now;
  const label = (v) => `**${fmtAvg(v)} ${plural(v, 'groupe', 'groupes')}**`;
  if (cov.prev !== null && now - cov.prev >= 0.5) {
    return { tone: 'up', text: `Ce mois-ci, tu travailles en moyenne ${label(now)} de muscu par semaine, contre ${fmtAvg(cov.prev)} avant.` };
  }
  return { tone: 'flat', text: `Tu travailles en moyenne ${label(now)} de muscu par semaine.` };
};

/** Le radar des groupes musculaires, en pixels (`radar` vient de buildMuscleRadar). */
export const radarGeometry = (radar, W = 302, H = 270) => {
  const cx = W / 2;
  const cy = 145;
  const r = 92;
  const n = radar.axes.length;
  const scale = radar.scaleMax;
  const ring = (k) => closedPath(radarPoints(new Array(n).fill(scale * k), cx, cy, r, scale));
  const dot = (x, y, rad) => `M${f1(x - rad)} ${f1(y)} a${rad} ${rad} 0 1 0 ${2 * rad} 0 a${rad} ${rad} 0 1 0 ${-2 * rad} 0`;
  const [nowS, beforeS] = radar.series;
  const nowPts = radarPoints(nowS.values, cx, cy, r, scale);
  const labelW = 70;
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
    spokes: radar.axes.map((a, i) => {
      const p = polar(cx, cy, r, i, n);
      return `M${f1(cx)} ${f1(cy)} L${f1(p.x)} ${f1(p.y)}`;
    }).join(' '),
    now: closedPath(nowPts),
    before: beforeS ? closedPath(radarPoints(beforeS.values, cx, cy, r, scale)) : '',
    dots: nowPts.map((p) => dot(p.x, p.y, 3.6)).join(' '),
    labels,
  };
};

/** Le chapitre Corps : grande phrase, gros chiffre et lignes par groupe (les dessins viennent de `radarGeometry`). */
export const buildBody = (radar, sessions, { now = Date.now() } = {}) => {
  if (!radar || !radar.enough) {
    return {
      enough: false,
      intro: {
        kick: 'CORPS',
        big: 'TON ÉQUILIBRE MUSCULAIRE',
        lead: radar && radar.sessions > 0
          ? `Il faut au moins 2 séances MIX ou Maison avec des exercices rangés par groupe : tu en as **${radar.sessions}** sur les ${radar.days} derniers jours.`
          : 'Dès 2 séances MIX ou Maison avec des exercices rangés par groupe, ton équilibre se dessine ici.',
      },
    };
  }
  const rows = radar.rows.map((r) => ({
    id: r.id,
    name: niceGroupLabel(r.label),
    short: r.short,
    color: r.color,
    now: r.now,
    delta: r.prev === null ? null : r.now - r.prev,
  }));
  let gain = null;
  rows.forEach((r) => {
    if (r.delta !== null && r.delta >= 3 && (!gain || r.delta > gain.delta)) gain = r;
  });
  const top = radar.top;
  const worked = rows.filter((r) => r.now > 0).length;
  const hero = gain
    ? { text: `+${gain.delta}`, unit: `POINTS DE PLUS · ${gain.short.toUpperCase()}` }
    : { text: `${top.pct} %`, unit: `DE TON TEMPS · ${top.short.toUpperCase()}` };
  return {
    enough: true,
    intro: {
      kick: 'CORPS',
      big: gain ? `${gain.short.toUpperCase()}, EN HAUSSE` : `${top.short.toUpperCase()}, TON GROUPE N°1`,
      lead: `**${worked} ${plural(worked, 'groupe', 'groupes')}** travaillés sur ${radar.days} jours, avec **${top.short} (${top.pct} %)** en tête.`,
    },
    hero,
    rows,
    hasPrev: radar.series.length > 1,
    note: coverageNote(buildCoverage(sessions, { now })),
    unknownPct: radar.unknownPct,
  };
};

// ── La carte « Corps travaillé » : MIX et Maison réunis (quand il y a des séances Maison) ──

const HEAT_BASE = '#3A3A48';

/** `from` vers `to` (#RRGGBB), part `k` de 0 à 1. Rend un hex : react-native-svg ignore l'alpha. */
export const blendHex = (from, to, k) => {
  const read = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = read(from);
  const b = read(to);
  const t = Math.max(0, Math.min(1, k));
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

/**
 * `worked` = buildWorkedGroups() : le corps d'autant plus vif qu'un groupe a travaillé, et une ligne par
 * groupe (MIX plein, Maison en clair). null tant qu'aucune séance Maison n'a compté.
 */
export const buildWorkedBody = (worked) => {
  if (!worked || !worked.hasHome) return null;
  const fills = {};
  const rows = worked.rows.map((r) => {
    fills[r.id] = blendHex(HEAT_BASE, r.color, 0.35 + 0.65 * (r.total / worked.max));
    return {
      id: r.id,
      name: niceGroupLabel(r.label),
      color: r.color,
      light: blendHex(r.color, '#FFFFFF', 0.65),
      mixSec: r.mixSec,
      homeSec: r.homeSec,
      restSec: worked.max - r.total,
      value: fmtDur(r.total),
    };
  });
  return { rows, fills };
};

// ───────────────────────── Chapitre JEUX ─────────────────────────

const WORD_REPS = (n) => plural(n, 'répétition', 'répétitions');

/** La carte d'un jeu : record, 10 dernières parties, trio, phrase (`rest` : voir « le repos d'abord » en tête de fichier). */
export const buildGameCard = (game, { rest = false } = {}) => {
  const s = game.main.series;
  const n = s.length;
  const last = n ? s[n - 1] : 0;
  const best = game.best.value;
  const delta = game.main.delta;
  const max = Math.max(1, ...s, game.avg);
  const bars = s.map((v, i) => ({ key: `g${i}`, value: v, text: i === n - 1 ? String(v) : '', label: '', kind: i === n - 1 ? 'hot' : 'dim' }));
  let note;
  if (n >= 2 && last === best && delta > 0) {
    note = { tone: 'up', text: `Ta dernière partie est ton record : **${last}** répétitions, ${delta} de plus qu'il y a ${n} parties.` };
  } else if (n >= 2 && last === best) {
    note = { tone: 'up', text: `Ta dernière partie est ton record : **${last}** ${WORD_REPS(last)}.` };
  } else if (delta > 0) {
    note = { tone: 'up', text: `Tu as gagné **${delta}** ${WORD_REPS(delta)} sur tes ${n} dernières parties.` };
  } else if (delta < 0) {
    note = { tone: 'flat', text: `Ton record reste à **${best}** ${WORD_REPS(best)}${rest ? '.' : " : il t'attend."}` };
  } else if (n >= 2) {
    note = { tone: 'flat', text: `Très régulier : **${last}** ${WORD_REPS(last)}, comme au début de la série.` };
  } else {
    note = { tone: 'flat', text: `Une partie jouée : **${last}** ${WORD_REPS(last)}.${rest ? '' : ' Rejoue pour voir ta progression.'}` };
  }
  return {
    id: game.id,
    label: game.label,
    color: game.color,
    sub: `${game.main.label} · ${game.main.plays} ${plural(game.main.plays, 'partie', 'parties')}`,
    record: String(best),
    bars,
    max,
    avg: game.avg,
    seriesTitle: `TES ${n} DERNIÈRES PARTIES`,
    delta: n >= 2 && delta ? { text: `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`, up: delta > 0 } : null,
    trio: [
      { value: String(game.plays), label: 'PARTIES' },
      { value: String(game.avg), label: 'MOYENNE' },
      game.finishedPct !== null
        ? { value: `${game.finishedPct} %`, label: 'AU BOUT' }
        : { value: String(game.recordsBroken), label: plural(game.recordsBroken, 'RECORD', 'RECORDS') },
    ],
    note,
  };
};

/** Le chapitre Jeux (`gs` vient de computeGameStats). */
export const buildGamesView = (gs, { rest = false } = {}) => {
  const games = gs.games || [];
  const fav = gs.favorite;
  const wp = gs.weeklyPlays || [];
  const wl = gs.weeklyLabels || [];
  const big = games.length === 1 ? `${games[0].label.toUpperCase()}, TON JEU` : fav ? `${fav.label.toUpperCase()}, TON FAVORI` : 'TES JEUX';
  const rec = gs.recordsBroken || 0;
  const lead =
    rec > 0
      ? `**${gs.plays}** ${plural(gs.plays, 'partie', 'parties')}, et **${rec}** ${plural(rec, 'record battu', 'records battus')}.`
      : `**${gs.plays}** ${plural(gs.plays, 'partie', 'parties')}.${rest ? '' : " Ton premier record t'attend."}`;

  const n = wp.length;
  let streak = 0;
  let i = n - 1;
  if (i >= 0 && wp[i] === 0) i -= 1;
  while (i >= 0 && wp[i] > 0) {
    streak += 1;
    i -= 1;
  }
  let note;
  if (streak >= 3) {
    const end = wp[n - 1] === 0 ? n - 1 : n; // la semaine qui vient de commencer, encore vide, ne casse pas la suite
    const win = wp.slice(end - streak, end);
    const h = Math.floor(win.length / 2);
    const more = win.length >= 4 && sum(win.slice(-h)) / h > sum(win.slice(0, h)) / h;
    note = { tone: 'up', text: `Tu joues chaque semaine depuis **${streak} semaines**${more ? ', et de plus en plus souvent' : ''}.` };
  } else if (n && wp[n - 1] > 0) {
    note = { tone: 'flat', text: `**${wp[n - 1]}** ${plural(wp[n - 1], 'partie', 'parties')} cette semaine.` };
  } else {
    note = { tone: 'flat', text: rest ? 'Pas de partie cette semaine.' : 'Pas de partie cette semaine : ton prochain record t\'attend.' };
  }
  const wmax = Math.max(1, ...wp);
  return {
    intro: { kick: 'JEUX', big, lead },
    overview: {
      hero: String(gs.plays),
      unit: plural(gs.plays, 'PARTIE', 'PARTIES'),
      trio: [
        { value: fmtCount(gs.totalReps), label: 'RÉPÉTITIONS' },
        { value: String(rec), label: plural(rec, 'RECORD', 'RECORDS') },
        { value: `${gs.activeDays} j`, label: 'DE JEU' },
      ],
      bars: wp.map((v, k) => ({ key: `p${k}`, value: v, text: String(v), label: wl[k] || '', kind: k === n - 1 ? 'hot' : 'dim' })),
      max: wmax,
      showBars: gs.plays >= 2,
      note,
    },
    cards: games.map((g) => buildGameCard(g, { rest })),
    defaultOpen: (fav && fav.id) || (games[0] && games[0].id) || null,
  };
};
