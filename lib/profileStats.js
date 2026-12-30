// Statistiques du Hub Profil, calculées depuis l'historique réel.
// Pur JS, aucune lecture de stockage : on lui passe la liste des séances et
// la liste des timers (testable au `node`). Les séances « en sursis »
// (pendingDelete) ne comptent nulle part, comme dans lib/history.js.
import { computeStreak, computeBestSeries } from './streakShape.js';
import { computeProgress } from './profileProgress.js';
import { analysisFocus } from './analysisTeaserShape.js';
import { HOME_HISTORY_COLOR, HOME_HISTORY_NAME, HOME_TIMER_ID } from './homeWorkoutShape.js';

const DAY_MS = 86400000;

// La séance Maison n'est pas un mode de l'accueil : elle rejoint la répartition par format et par
// temps dès qu'il y en a une (sans ça, ces deux comptes ignoraient les séances Maison).
const HOME_FORMAT = Object.freeze({ id: HOME_TIMER_ID, name: HOME_HISTORY_NAME, color: HOME_HISTORY_COLOR });

const MONTH_SHORT = ['JANV', 'FÉVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC'];
const MONTH_LONG = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

// Lundi 00:00 de la semaine de `d`.
const mondayOf = (d) => {
  const x = startOfDay(d);
  const iso = x.getDay() === 0 ? 7 : x.getDay();
  return addDays(x, -(iso - 1));
};

// Numéro de semaine ISO (1-53).
const isoWeek = (d) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t - yearStart) / DAY_MS + 1) / 7);
};

const dayIndex = (d) => Math.round(startOfDay(d).getTime() / DAY_MS);

// « 18h30 » / « 45min » : même écriture que computeTotals (lib/history.js).
export const formatTimeLabel = (totalSeconds) => {
  const secs = Math.max(0, Math.round(totalSeconds || 0));
  const h = Math.floor(secs / 3600);
  let m = Math.round((secs % 3600) / 60);
  if (secs > 0 && h === 0 && m === 0) m = 1;
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`;
};

// Temps sous tension : au-dessus d'une heure « 6h42 » ; en dessous les
// secondes restent visibles (« 9min 40s ») — arrondi à la minute, la fin de la
// dernière séance (la dernière minute avant « Fin ») se perdait à l'affichage.
export const formatTensionLabel = (totalSeconds) => {
  const secs = Math.max(0, Math.round(totalSeconds || 0));
  if (secs >= 3600) return formatTimeLabel(secs);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}min` : `${m}min ${s}s`;
};

const formatClock = (totalSeconds) => {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

// Effort réel d'une séance (repos exclu) = son temps sous tension. Anciennes
// séances sans le détail : on retombe sur la durée totale moins le repos connu.
//
// EMOM : pas de repos, tout le temps passé EST du travail, jusqu'à l'appui sur
// « Fin ». Les séances EMOM enregistrées avant la correction du 01/10/2026
// n'avaient gardé que les minutes entières dans `workTotal` (la minute entamée
// au moment de l'appui manquait) : on relit donc leur durée, ce qui les remet
// d'aplomb sans rien migrer.
export const sessionWorkSeconds = (s) => {
  if (!s) return 0;
  if (s.timerId === 'emom' && Number.isFinite(s.durationSeconds)) return Math.max(0, s.durationSeconds);
  if (Number.isFinite(s.workTotal)) {
    // Garde-fou : le travail ne dépasse jamais la durée moins le repos. Les MIX
    // à plusieurs BASIC enregistrés avant la correction du 12/11/2026 avaient un
    // `workTotal` gonflé (2 h 25 pour 52 min).
    const cap = Number.isFinite(s.durationSeconds)
      ? Math.max(0, s.durationSeconds - (Number.isFinite(s.restTotal) ? s.restTotal : 0))
      : Infinity;
    return Math.min(Math.max(0, s.workTotal), cap);
  }
  return Math.max(0, (s.durationSeconds || 0) - (Number.isFinite(s.restTotal) ? s.restTotal : 0));
};
const workSecondsOf = sessionWorkSeconds;

// Unités de volume d'une séance : 1, sauf un MIX qui compte ses exercices
// (hors repos) — 20 exercices enchaînés ne pèsent pas autant qu'un seul chrono.
// Les anciens MIX sans le détail comptent pour 1, comme avant.
export const volumeUnits = (s) =>
  s.timerId === 'mix' && Number.isFinite(s.exerciseCount) ? Math.max(1, s.exerciseCount) : 1;

// Unités d'une séance PAR FORMAT : un MIX se répartit selon sa composition
// ({ tabata: 3, basic: 5, emom: 1 }), toute autre séance compte 1 pour son
// propre format. Un ancien MIX sans le détail reste une unité « mix ».
// ⚠️ Réservé aux STATISTIQUES : les trophées gardent le comptage brut
// (badgeCounts) — un MIX ne doit jamais faire monter les paliers des autres modes.
export const sessionFormatUnits = (s) => {
  const b = s?.timerId === 'mix' ? s.blockBreakdown : null;
  if (b && typeof b === 'object') {
    const out = {};
    for (const [fmt, n] of Object.entries(b)) {
      if (Number.isFinite(n) && n > 0) out[fmt] = n;
    }
    if (Object.keys(out).length) return out;
  }
  return { [s.timerId]: volumeUnits(s) };
};

/** Plus longue suite de jours consécutifs avec au moins une séance. */
export const computeBestStreak = (sessions) => {
  const days = [...new Set(sessions.map((s) => dayIndex(new Date(s.date))))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of days) {
    run = prev !== null && d === prev + 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  return best;
};

/** Série en cours : jours d'affilée jusqu'à aujourd'hui (0 si rien aujourd'hui). */
export const computeCurrentStreak = (sessions, now = new Date()) => {
  const days = new Set(sessions.map((s) => dayIndex(new Date(s.date))));
  let streak = 0;
  let cursor = dayIndex(now);
  while (days.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
};

const relativeDayLabel = (date, now) => {
  const diff = dayIndex(now) - dayIndex(date);
  if (diff <= 0) return 'Aujourd’hui';
  if (diff === 1) return 'Hier';
  return `${date.getDate()} ${MONTH_LONG[date.getMonth()]}`;
};

/**
 * Toutes les statistiques du Profil en un seul passage.
 * @param {Array} sessions  historique brut (flexTimer_history)
 * @param {Array} timers    liste des timers { id, name, color }
 */
export const computeProfileStats = (sessions, timers, now = new Date()) => {
  const list = (Array.isArray(sessions) ? sessions : []).filter(
    (s) => s && !s.pendingDelete && !Number.isNaN(new Date(s.date).getTime())
  );
  const modes = Array.isArray(timers) ? timers : [];
  const timerList = list.some((s) => s.timerId === HOME_TIMER_ID) ? [...modes, HOME_FORMAT] : modes;

  const totalSeconds = list.reduce((a, s) => a + (s.durationSeconds || 0), 0);

  // --- Régularité
  // Même règle que l'Historique et la carte Série du Profil (lib/streakShape.js) : une seule série.
  const streak = computeStreak(list, now);
  const bestStreak = computeBestSeries(list, now);

  // --- 8 dernières semaines (la plus récente en dernier)
  const thisMonday = mondayOf(now);
  const weeklyVolume = [];
  const weeklyLabels = [];
  for (let i = 7; i >= 0; i--) {
    const from = addDays(thisMonday, -7 * i).getTime();
    const to = from + 7 * DAY_MS;
    weeklyVolume.push(list.reduce((a, s) => {
      const t = new Date(s.date).getTime();
      return t >= from && t < to ? a + volumeUnits(s) : a;
    }, 0));
    weeklyLabels.push(`S${isoWeek(new Date(from))}`);
  }

  // --- Heatmap : 6 semaines × 7 jours (lun → dim), intensité 0-3
  const perDay = new Map();
  for (const s of list) {
    const k = dayIndex(new Date(s.date));
    // Un MIX de 19 exercices éclaire la case du jour à fond (plafond à 3).
    perDay.set(k, (perDay.get(k) || 0) + volumeUnits(s));
  }
  const today = dayIndex(now);
  const heatmapWeeks = [];
  for (let w = 5; w >= 0; w--) {
    const monday = addDays(thisMonday, -7 * w);
    const col = [];
    for (let d = 0; d < 7; d++) {
      const k = dayIndex(addDays(monday, d));
      col.push(k > today ? 0 : Math.min(3, perDay.get(k) || 0));
    }
    heatmapWeeks.push(col);
  }

  // --- 6 derniers mois (le plus récent en dernier)
  const monthlyCounts = [];
  const monthlyLabels = [];
  for (let i = 5; i >= 0; i--) {
    const first = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    monthlyCounts.push(list.reduce((a, s) => {
      const t = new Date(s.date).getTime();
      return t >= first.getTime() && t < next.getTime() ? a + volumeUnits(s) : a;
    }, 0));
    monthlyLabels.push(MONTH_SHORT[first.getMonth()]);
  }

  // --- Temps sous tension : mois en cours, comparé au mois précédent
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  let tutNow = 0;
  let tutPrev = 0;
  let tutTotal = 0;
  for (const s of list) {
    const t = new Date(s.date).getTime();
    tutTotal += workSecondsOf(s);
    if (t >= monthStart) tutNow += workSecondsOf(s);
    else if (t >= prevMonthStart) tutPrev += workSecondsOf(s);
  }
  const tensionWeekly = [];
  for (let i = 3; i >= 0; i--) {
    const from = addDays(thisMonday, -7 * i).getTime();
    const to = from + 7 * DAY_MS;
    let sum = 0;
    for (const s of list) {
      const t = new Date(s.date).getTime();
      if (t >= from && t < to) sum += workSecondsOf(s);
    }
    // Une semaine avec un peu d'effort ne s'affiche jamais comme « 0 ».
    tensionWeekly.push(sum > 0 ? Math.max(1, Math.round(sum / 60)) : 0);
  }

  // --- Répartition par format + compteurs de badges
  // `counts` = comptage BRUT par timer (trophées, via badgeCounts : un MIX = 1
  // séance MIX). `formatCounts` = répartition réelle pour les graphiques.
  const counts = {};
  const formatCounts = {};
  const seconds = {};
  let hasSegmentedMix = false;
  for (const s of list) {
    counts[s.timerId] = (counts[s.timerId] || 0) + 1;
    seconds[s.timerId] = (seconds[s.timerId] || 0) + (s.durationSeconds || 0);
    const units = sessionFormatUnits(s);
    if (s.timerId === 'mix' && !('mix' in units)) hasSegmentedMix = true;
    for (const [fmt, n] of Object.entries(units)) {
      formatCounts[fmt] = (formatCounts[fmt] || 0) + n;
    }
  }
  // Une part « MIX » vide n'a plus de sens quand les MIX sont répartis par format.
  const formatBreakdown = timerList
    .filter((t) => !(t.id === 'mix' && hasSegmentedMix && !formatCounts.mix))
    .map((t) => ({
      id: t.id,
      label: t.name,
      color: t.color,
      count: formatCounts[t.id] || 0,
    }));
  const modeTimeLabels = {};
  for (const t of timerList) modeTimeLabels[t.id] = formatTimeLabel(seconds[t.id] || 0);
  const modeSeconds = { ...seconds };
  // Temps passé dans chaque mode (page « Analyse avancée ») : durées réelles des
  // séances, un MIX restant un MIX (son temps ne se répartit pas par bloc).
  const modeTimes = timerList.map((t) => ({
    id: t.id,
    label: t.name,
    color: t.color,
    seconds: seconds[t.id] || 0,
    timeLabel: formatTimeLabel(seconds[t.id] || 0),
  }));

  // --- Rythme (page « Analyse avancée ») : durée moyenne et plus longue séance,
  // et le jour de la semaine où l'on s'entraîne le plus (lundi = 0).
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  let longestSeconds = 0;
  for (const s of list) {
    weekdayCounts[(new Date(s.date).getDay() + 6) % 7] += 1;
    longestSeconds = Math.max(longestSeconds, s.durationSeconds || 0);
  }
  const busiest = Math.max(...weekdayCounts);
  const rhythm = {
    avgSeconds: list.length ? Math.round(totalSeconds / list.length) : 0,
    longestSeconds,
    weekdayCounts,
    // Un jour « favori » n'a de sens qu'avec quelques séances, et sans ex æquo net.
    favoriteWeekday:
      list.length >= 5 && weekdayCounts.filter((c) => c === busiest).length === 1
        ? weekdayCounts.indexOf(busiest)
        : null,
  };

  // --- Dernière séance
  let last = null;
  for (const s of list) {
    if (!last || new Date(s.date) > new Date(last.date)) last = s;
  }
  const lastSession = last
    ? {
        timerId: last.timerId,
        name: last.name || (timerList.find((t) => t.id === last.timerId)?.name ?? ''),
        duration: formatClock(last.durationSeconds),
        rounds: last.completedRounds || 0,
        dateLabel: relativeDayLabel(new Date(last.date), now),
      }
    : null;

  const oldest = list.reduce((min, s) => (!min || new Date(s.date) < new Date(min) ? s.date : min), null);

  // --- Activité récente (« Ce que je remarque », lib/profileInsights.js) : le rythme des 28 derniers
  // jours, les jours actifs des 7 derniers, le temps écoulé depuis la dernière séance et le moment
  // de la journée (matin, midi, après-midi, soir, nuit) où l'on s'entraîne.
  let sessions7 = 0;
  let sessions28 = 0;
  let sessionsToday = 0;
  let lastDay = null;
  const days7 = new Set();
  const dayParts = [0, 0, 0, 0, 0];
  for (const s of list) {
    const d = new Date(s.date);
    const k = dayIndex(d);
    const ago = today - k;
    if (ago >= 0 && ago < 7) {
      sessions7 += 1;
      days7.add(k);
    }
    if (ago >= 0 && ago < 28) sessions28 += 1;
    if (ago === 0) sessionsToday += 1;
    if (lastDay === null || k > lastDay) lastDay = k;
    const h = d.getHours();
    dayParts[h >= 5 && h < 11 ? 0 : h >= 11 && h < 14 ? 1 : h >= 14 && h < 18 ? 2 : h >= 18 && h < 23 ? 3 : 4] += 1;
  }
  const activity = {
    sessions7,
    sessions28,
    activeDays7: days7.size,
    sessionsToday,
    daysSinceLast: lastDay === null ? null : Math.max(0, today - lastDay),
    dayParts,
  };

  // --- Tendances (Profil › Stats › « Activité » dynamique, lib/activityViews.js) : la semaine en
  // cours et la précédente jour par jour (exercices), la durée moyenne d'une séance et le nombre
  // de jours actifs sur chacune des 8 dernières semaines (la plus récente en dernier).
  const weekDays = (monday) => {
    const out = [];
    for (let d = 0; d < 7; d++) out.push(perDay.get(dayIndex(addDays(monday, d))) || 0);
    return out;
  };
  const weeklyAvgMinutes = [];
  const weeklyActiveDays = [];
  for (let i = 7; i >= 0; i--) {
    const from = dayIndex(addDays(thisMonday, -7 * i));
    let secs = 0;
    let count = 0;
    let active = 0;
    for (let k = from; k < from + 7; k++) if (perDay.has(k)) active += 1;
    for (const s of list) {
      const k = dayIndex(new Date(s.date));
      if (k >= from && k < from + 7) {
        secs += s.durationSeconds || 0;
        count += 1;
      }
    }
    weeklyAvgMinutes.push(count ? Math.round(secs / count / 60) : 0);
    weeklyActiveDays.push(active);
  }
  const trends = {
    thisWeekDays: weekDays(thisMonday),
    lastWeekDays: weekDays(addDays(thisMonday, -7)),
    todayIndex: (now.getDay() + 6) % 7,
    weeklyAvgMinutes,
    weeklyActiveDays,
  };

  // --- Progression (« Ce que je remarque ») : 28 jours contre 28, records, semaines de suite, saisons.
  const progress = computeProgress(list, now);

  return {
    progress,
    analysisFocus: analysisFocus(list, now),
    hasData: list.length > 0,
    sessionCount: list.length,
    totalSeconds,
    timeLabel: formatTimeLabel(totalSeconds),
    oldestSessionDate: oldest,
    streak,
    bestStreak,
    weeklyVolume,
    weeklyLabels,
    heatmapWeeks,
    monthlyCounts,
    monthlyLabels,
    tension: {
      label: formatTensionLabel(tutNow),
      seconds: tutNow,
      prevSeconds: tutPrev,
      totalSeconds: tutTotal,
      totalLabel: formatTimeLabel(tutTotal),
      deltaPct: tutPrev > 0 ? Math.round(((tutNow - tutPrev) / tutPrev) * 100) : null,
      weekly: tensionWeekly,
    },
    formatBreakdown,
    badgeCounts: counts,
    modeTimeLabels,
    modeSeconds,
    modeTimes,
    rhythm,
    activity,
    trends,
    lastSession,
  };
};
