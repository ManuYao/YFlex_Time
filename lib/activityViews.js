// « Activité » dynamique (Profil › Stats) : au lieu d'un graphique fixe, la carte montre LA vue la plus
// pertinente du moment, et un appui passe à la suivante (même principe que « Ce que je remarque »,
// lib/profileInsights.js). Règles PURES, sans React Native (test Node :
// E:\ftb\ambiance\tools\test-activity-views.mjs).
//
// Principe (demande du 08/12/2026) :
//  - chaque vue est tirée des VRAIES statistiques (jamais inventée) et n'existe que si elle a du sens
//    (pas de « jour fort » sans quelques séances, pas de répartition des formats sans données) ;
//  - l'ordre dépend de la personne et du moment : la semaine en cours passe devant en fin de semaine,
//    le reste tourne chaque semaine (calculé depuis le numéro de semaine : stable pendant la semaine,
//    identique à chaque ouverture) ;
//  - un nouveau (< 3 séances) ne voit que le volume et sa semaine : jamais de comparaison creuse ;
//  - les vues Premium s'ajoutent pour un abonné ; un non-abonné n'en voit AUCUNE trace ici (la section
//    « Analyse avancée » de la page se charge de la proposition) ;
//  - chaque vue porte une phrase (`reason`) qui dit pourquoi elle est intéressante, avec le même repère
//    « + » / « → » que « Ce que je remarque ».
// Une vue = { id, premium, kind, title, subtitle, rightLabel, rightValue, tone, reason, chart | heat | rows }.

import { insightSegment, durationWords, weekIndex } from './profileInsights';
import { needsRest, restDayCount } from './restSignal';

const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const WEEKDAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DAY_PART_LABELS = ['Matin', 'Midi', 'Après-m.', 'Soir', 'Nuit'];
const DAY_PART_WORDS = ['le matin', 'le midi', 'l’après-midi', 'le soir', 'la nuit'];

const sum = (list) => list.reduce((a, b) => a + b, 0);
const decimal = (x) => (Math.round(x * 10) / 10).toFixed(1).replace('.', ',');
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const plural = (n, one, many) => (n >= 2 ? many : one);
const hashId = (id) => Array.from(String(id)).reduce((a, c) => a + c.charCodeAt(0), 0);
const argMax = (list) => list.reduce((best, v, i) => (v > list[best] ? i : best), 0);

// « L'AMRAP » / « Le MIX » (majuscule en tête de phrase).
const article = (label, capital = true) => {
  // Maison n'est pas un mode : « la séance Maison », pas « le MAISON ».
  let word = /^[aeiouyéèêh]/i.test(String(label)) ? `l'${label}` : `le ${label}`;
  if (label === 'MAISON') word = 'la séance Maison';
  return capital ? cap(word) : word;
};

// Ordre de départ de chaque vue (plus c'est haut, plus elle passe tôt) : le volume reste l'ancre.
const BASE_SCORE = {
  volume: 62,
  weekDays: 56,
  duration: 52,
  calendar: 54,
  weekday: 50,
  activeDays: 48,
  formats: 46,
  dayPart: 44,
  monthly: 42,
};

/** Ids de toutes les vues (le reste du code n'en connaît pas d'autres). */
export const ACTIVITY_VIEW_IDS = Object.keys(BASE_SCORE);

/** Réglage d'affichage : une vue à la fois (dynamique) ou tout d'un coup (général). */
export const ACTIVITY_MODES = ['dynamic', 'all'];
export const DEFAULT_ACTIVITY_MODE = 'dynamic';
export const sanitizeActivityMode = (v) => (ACTIVITY_MODES.includes(v) ? v : DEFAULT_ACTIVITY_MODE);

// ---------------------------------------------------------------------------------------------
// Les vues : chacune rend `null` quand elle n'a pas de sens pour cette personne.
// ---------------------------------------------------------------------------------------------

const volumeView = ({ stats }) => {
  const data = stats.weeklyVolume || [];
  if (!data.length || sum(data) <= 0) return null;
  const labels = stats.weeklyLabels || [];
  const last = data.length - 1;
  const before = data.slice(0, last);
  const bestBefore = before.length ? Math.max(...before) : 0;
  const bestIdx = before.indexOf(bestBefore);
  let reason;
  let tone = 'plus';
  if (data[last] > 0 && data[last] >= bestBefore && bestBefore > 0) {
    reason = 'La semaine en cours est déjà ta plus chargée des 8 dernières.';
  } else if (bestBefore >= 5) {
    reason = `La semaine ${String(labels[bestIdx] || '').replace(/^S/, '')} reste ta plus chargée : ${bestBefore} exercices.`;
  } else {
    reason = 'Chaque barre est une semaine : la dernière est celle en cours.';
    tone = 'nudge';
  }
  return {
    id: 'volume',
    premium: false,
    kind: 'bars',
    title: 'Volume de chronos',
    subtitle: '8 dernières semaines',
    rightLabel: 'MOY.',
    rightValue: `${decimal(sum(data) / data.length)}/sem.`,
    tone,
    reason,
    chart: { data, labels, highlight: last },
  };
};

const weekDaysView = ({ stats }) => {
  const t = stats.trends;
  if (!t) return null;
  const now = sum(t.thisWeekDays);
  const prevAll = sum(t.lastWeekDays);
  if (now + prevAll <= 0) return null;
  // On compare au MÊME jour de la semaine précédente : le lundi, une semaine est forcément « en retard ».
  const prevSame = sum(t.lastWeekDays.slice(0, t.todayIndex + 1));
  const pct = prevSame > 0 ? Math.round(((now - prevSame) / prevSame) * 100) : null;
  let reason;
  let tone = 'plus';
  // Le repos d'abord (lib/restSignal.js) : après 6 jours sur 7 d'entraînement, une semaine « en retrait »
  // n'est pas un retard à rattraper, c'est de la récupération. On ne dit jamais « fais-en plus » ici.
  const rest = needsRest(stats);
  const k = restDayCount(stats);
  if (now === 0) {
    reason = rest
      ? `Rien encore cette semaine, et c’est normal après ${k} jours d’entraînement sur 7 : profite de la récupération.`
      : 'Rien encore cette semaine : un chrono et la première barre se lève.';
    tone = 'nudge';
  } else if (pct !== null && pct >= 15) {
    reason = `Au même jour, tu as fait ${pct} % d’exercices de plus que la semaine dernière.`;
  } else if (pct !== null && pct <= -15) {
    reason = rest
      ? `Un peu en retrait de la semaine dernière à ce stade : après ${k} jours d’entraînement sur 7, ce repos fait partie du progrès.`
      : 'Un peu en retrait de la semaine dernière à ce stade : un chrono peut te remettre à niveau.';
    tone = 'nudge';
  } else {
    reason = 'Ta semaine est au niveau de la précédente, jour pour jour.';
  }
  return {
    id: 'weekDays',
    premium: false,
    kind: 'bars',
    title: 'Cette semaine, jour par jour',
    subtitle: 'Exercices par jour · semaine en cours',
    rightLabel: 'VS S-1',
    rightValue: pct === null ? '—' : `${pct > 0 ? '+' : ''}${pct} %`,
    tone,
    reason,
    chart: { data: t.thisWeekDays, labels: DAY_LETTERS, highlight: t.todayIndex },
  };
};

const calendarView = ({ stats }) => {
  const weeks = stats.heatmapWeeks;
  const t = stats.trends;
  if (!weeks || !weeks.length || (stats.sessionCount || 0) < 3 || !t) return null;
  // Les cases d'après aujourd'hui valent 0 comme un jour sans séance : on ne les compte pas.
  const total = (weeks.length - 1) * 7 + t.todayIndex + 1;
  const active = weeks.flat().filter((v) => v > 0).length;
  const ratio = total ? active / total : 0;
  return {
    id: 'calendar',
    premium: false,
    kind: 'heat',
    title: 'Calendrier d’entraînement',
    subtitle: 'Une case = un jour · plus c’est clair, plus tu t’es entraîné',
    rightLabel: 'JOURS ACTIFS',
    rightValue: `${active}/${total}`,
    tone: ratio >= 0.5 ? 'plus' : 'nudge',
    reason:
      ratio >= 0.5
        ? `${active} jours actifs sur les ${total} derniers : belle régularité.`
        : needsRest(stats)
          ? 'Les cases sombres sont des jours de repos : ils font partie du progrès.'
          : 'Chaque case sombre est une occasion de plus : un chrono, même court, l’éclaire.',
    heat: { weeks, dayLabels: DAY_LETTERS },
  };
};

const weekdayView = ({ stats }) => {
  const r = stats.rhythm;
  const fav = r?.favoriteWeekday;
  if (!Number.isInteger(fav) || fav < 0 || fav > 6) return null;
  const counts = r.weekdayCounts;
  const k = counts[fav];
  return {
    id: 'weekday',
    premium: false,
    kind: 'bars',
    title: 'Ton jour fort',
    subtitle: 'Chronos par jour de la semaine',
    rightLabel: 'LE PLUS ACTIF',
    rightValue: cap(WEEKDAY_NAMES[fav]),
    tone: 'plus',
    reason: `Le ${WEEKDAY_NAMES[fav]}, tu es souvent au rendez-vous : ${k} ${plural(k, 'chrono', 'chronos')}.`,
    chart: { data: counts, labels: DAY_LETTERS, highlight: fav },
  };
};

const dayPartView = ({ stats }) => {
  const parts = stats.activity?.dayParts;
  if (!Array.isArray(parts) || (stats.sessionCount || 0) < 8) return null;
  const total = sum(parts);
  const best = argMax(parts);
  if (!total || parts[best] / total < 0.4 || parts.filter((c) => c === parts[best]).length > 1) return null;
  const pct = Math.round((parts[best] / total) * 100);
  return {
    id: 'dayPart',
    premium: false,
    kind: 'bars',
    title: 'Ton moment préféré',
    subtitle: 'À quel moment de la journée tu t’entraînes',
    rightLabel: 'SURTOUT',
    rightValue: cap(DAY_PART_WORDS[best]),
    tone: 'plus',
    reason: `${pct} % de tes chronos ont lieu ${DAY_PART_WORDS[best]}.`,
    chart: { data: parts, labels: DAY_PART_LABELS, highlight: best },
  };
};

const activeDaysView = ({ stats, seg }) => {
  const data = stats.trends?.weeklyActiveDays;
  if (!data || sum(data) <= 0 || (stats.sessionCount || 0) < 3) return null;
  const avg = sum(data) / data.length;
  const lastFull = data[data.length - 2] || 0;
  let reason;
  let tone = 'plus';
  if (needsRest(stats)) {
    reason = `Tu t’es entraîné ${restDayCount(stats)} jours sur les 7 derniers : pense aussi à te reposer.`;
    tone = 'nudge';
  } else if (seg === 'assidu' && avg >= 5.5) {
    reason = `Tu t’entraînes ${decimal(avg)} jours par semaine : pense aussi à te reposer.`;
    tone = 'nudge';
  } else if (lastFull >= 1) {
    reason = `La semaine dernière, tu t’es entraîné ${lastFull} ${plural(lastFull, 'jour', 'jours')}.`;
  } else {
    reason = 'Ce sont les jours où tu viens qui comptent, pas leur nombre de chronos.';
  }
  return {
    id: 'activeDays',
    premium: false,
    kind: 'bars',
    title: 'Jours actifs par semaine',
    subtitle: '8 dernières semaines',
    rightLabel: 'MOY.',
    rightValue: `${decimal(avg)} j/sem.`,
    tone,
    reason,
    chart: { data, labels: stats.weeklyLabels || [], highlight: data.length - 1 },
  };
};

// --- Vues Premium -------------------------------------------------------------------------------

const durationView = ({ stats }) => {
  const data = stats.trends?.weeklyAvgMinutes;
  const avg = stats.rhythm?.avgSeconds || 0;
  if (!data || sum(data) <= 0 || (stats.sessionCount || 0) < 3 || avg <= 0) return null;
  // Tout ce que la carte écrit parle de CE QUE MONTRE LE GRAPHIQUE (une barre = la durée moyenne d'une séance
  // cette semaine-là, en minutes). Avant, « MOY. 7 min » (toutes les séances) et « ta plus longue séance
  // dure 1 h 16 » (un record) se lisaient à côté d'une barre à 28 min : trois durées sans lien visible.
  // Maintenant : MOY. = la moyenne des barres, et la phrase compare la semaine en cours aux précédentes.
  const mins = (m) => durationWords(Math.round(m * 60));
  const active = data.filter((v) => v > 0);
  const mean = active.length ? sum(active) / active.length : 0;
  const last = data[data.length - 1] || 0;
  const before = data.slice(0, -1).filter((v) => v > 0);
  const beforeMean = before.length ? sum(before) / before.length : 0;
  let reason = `Une barre = la durée moyenne d’un chrono cette semaine-là : tu es autour de ${mins(mean)}.`;
  let tone = 'plus';
  if (last > 0 && beforeMean > 0 && last >= beforeMean * 1.3 && last - beforeMean >= 3) {
    reason = `Cette semaine, un chrono dure ${mins(last)} en moyenne, contre ${mins(beforeMean)} les semaines d’avant.`;
  } else if (last > 0 && beforeMean > 0 && last <= beforeMean * 0.7 && beforeMean - last >= 3) {
    reason = `Cette semaine, tes chronos sont plus courts : ${mins(last)} en moyenne, contre ${mins(beforeMean)} d’habitude. Un rythme plus doux, c’est bien aussi.`;
    tone = 'nudge';
  }
  return {
    id: 'duration',
    premium: true,
    kind: 'bars',
    title: 'Durée d’un chrono',
    subtitle: 'Durée moyenne d’un chrono, semaine par semaine',
    rightLabel: 'MOY.',
    rightValue: mins(mean),
    tone,
    reason,
    chart: { data, labels: stats.weeklyLabels || [], highlight: data.length - 1, valueFormat: 'duration' },
  };
};

const formatsView = ({ stats }) => {
  const rows = (stats.formatBreakdown || []).filter((f) => f && f.count > 0);
  const total = sum(rows.map((f) => f.count));
  if (total < 5 || rows.length < 1) return null;
  const sorted = [...rows].sort((a, b) => b.count - a.count);
  const topPct = Math.round((sorted[0].count / total) * 100);
  return {
    id: 'formats',
    premium: true,
    kind: 'rows',
    title: 'Répartition des formats',
    subtitle: 'Tout ton historique, exercice par exercice',
    rightLabel: 'EXERCICES',
    rightValue: String(total),
    tone: topPct >= 70 && sorted.length > 1 ? 'nudge' : 'plus',
    reason:
      topPct >= 70 && sorted.length > 1
        ? `${article(sorted[0].label)} fait ${topPct} % de ton entraînement : varier les modes ménage le corps.`
        : `${article(sorted[0].label)} fait ${topPct} % de ton entraînement : c’est ton format préféré.`,
    rows: sorted.map((f) => ({
      id: f.id,
      label: f.label,
      color: f.color,
      count: f.count,
      pct: Math.round((f.count / total) * 100),
    })),
  };
};

const monthlyView = ({ stats }) => {
  const data = stats.monthlyCounts || [];
  if (data.filter((v) => v > 0).length < 2) return null;
  const labels = stats.monthlyLabels || [];
  const best = argMax(data);
  const last = data.length - 1;
  return {
    id: 'monthly',
    premium: true,
    kind: 'bars',
    title: 'Comparatif mensuel',
    subtitle: '6 derniers mois',
    rightLabel: 'MOY.',
    rightValue: `${Math.round(sum(data) / data.length)}/mois`,
    tone: 'plus',
    reason:
      best === last
        ? 'Ce mois-ci est déjà ton meilleur des 6 derniers.'
        : `${cap(String(labels[best] || '').toLowerCase())} reste ton meilleur mois : ${data[best]} exercices.`,
    chart: { data, labels, highlight: last },
  };
};

const BUILDERS = [
  volumeView,
  weekDaysView,
  calendarView,
  weekdayView,
  dayPartView,
  activeDaysView,
  durationView,
  formatsView,
  monthlyView,
];

// Un coup de pouce du moment : la semaine en cours passe devant quand elle a du contenu.
const situation = (id, ctx) => {
  const { stats, now } = ctx;
  const t = stats.trends;
  if (id === 'weekDays' && t) {
    const done = sum(t.thisWeekDays);
    if (done > 0 && t.todayIndex >= 3) return 24;
    if (stats.activity?.sessionsToday > 0) return 18;
    if (done === 0 && t.todayIndex === 0) return -30;
  }
  // Le repos d'abord : le message de repos (jours actifs) passe devant quand on s'est beaucoup entraîné.
  if (id === 'activeDays' && needsRest(stats)) return 40;
  if (id === 'calendar' && (stats.sessionCount || 0) >= 20) return 6;
  if (id === 'monthly' && now.getDate() >= 25) return 14;
  return 0;
};

/**
 * Les vues d'« Activité », de la plus pertinente à la moins pertinente.
 * @param {object}  stats        computeProfileStats (avec `trends` et `activity`)
 * @param {Date}    now
 * @param {object}  options      { isPremium, streak } : un non-abonné ne reçoit aucune vue Premium
 * @returns {Array}  liste vide quand il n'y a encore aucune séance (la carte ne s'affiche pas)
 */
export const buildActivityViews = (stats, now = new Date(), { isPremium = false, streak = 0 } = {}) => {
  if (!stats || !stats.hasData) return [];
  const seg = insightSegment({ stats, streak });
  const wk = weekIndex(now);
  const ctx = { stats, now, seg };
  let views = BUILDERS.map((build) => build(ctx)).filter(Boolean);
  if (!isPremium) views = views.filter((v) => !v.premium);
  // Un nouveau ne reçoit que de quoi se repérer : son volume et sa semaine.
  if (seg === 'new') views = views.filter((v) => v.id === 'volume' || v.id === 'weekDays');
  // Une personne qui s'entraîne peu n'a pas besoin du détail de ses horaires.
  if (seg === 'light') views = views.filter((v) => v.id !== 'dayPart');
  return views
    .map((v) => ({
      v,
      score: BASE_SCORE[v.id] + situation(v.id, ctx) + ((hashId(v.id) + wk * 3) % 17),
    }))
    .sort((a, b) => b.score - a.score || BASE_SCORE[b.v.id] - BASE_SCORE[a.v.id])
    .map((x) => x.v);
};

/**
 * La vue suivante d'une case, en tournant. Quand deux cartes sont affichées, on saute celle que
 * l'autre montre déjà (jamais deux fois la même vue à l'écran). Id inchangé s'il n'y a pas d'autre choix.
 * `step` = -1 : la vue précédente (appui à gauche de la carte), en tournant aussi.
 */
export const nextViewId = (views, currentId, otherId = null, step = 1) => {
  const ids = views.map((v) => v.id);
  if (ids.length < 2) return ids[0] ?? null;
  const dir = step < 0 ? -1 : 1;
  let i = ids.indexOf(currentId);
  if (i < 0 && dir < 0) i = 0;
  for (let k = 0; k < ids.length; k++) {
    i = (i + dir + ids.length) % ids.length;
    if (ids[i] !== otherId && ids[i] !== currentId) return ids[i];
  }
  return currentId;
};

/** Nombre maximum de vues dans une carte (la carte du haut, puis celle de « Voir plus »). */
export const ACTIVITY_GROUP_MAX = 5;

/**
 * Répartit les vues déjà classées en deux groupes, comme « Ce que je remarque » ne montre pas tout :
 * la carte du haut cycle sur la moitié la plus pertinente (5 au plus), « Voir plus » ouvre une seconde
 * carte avec la suite (5 au plus). 9 vues → 5 + 4 ; 6 vues → 3 + 3 ; 4 vues → 2 + 2 ; 1 vue → 1 + 0.
 * Les vues au-delà de 10 ne se voient qu'avec « Tout afficher ». Le classement change chaque semaine,
 * donc le contenu de chaque groupe aussi.
 */
export const splitActivityViews = (views, max = ACTIVITY_GROUP_MAX) => {
  const list = Array.isArray(views) ? views : [];
  const mainCount = Math.min(max, Math.ceil(list.length / 2));
  return { main: list.slice(0, mainCount), more: list.slice(mainCount, mainCount + max) };
};

/** La vue d'un groupe à partir de l'id mémorisé ; id disparu ou inconnu → la première du groupe. */
export const pickView = (list, id) => list.find((v) => v.id === id) || list[0] || null;

/**
 * Vues affichées dans les deux cases à partir des choix mémorisés : un id disparu (vue devenue sans
 * objet, abonnement terminé) retombe sur la première vue libre. La case B est toujours différente de A.
 */
export const resolveSlots = (views, a, b) => {
  const find = (id) => views.find((v) => v.id === id) || null;
  const first = find(a) || views[0] || null;
  let second = find(b);
  if (!second || second === first) second = views.find((v) => v !== first) || null;
  return { first, second };
};
