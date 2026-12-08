// Style « Ta couleur » du Profil (choisi par l'utilisateur le 08/12/2026, maquette B) : le
// Profil prend la couleur du mode le plus joué, et raconte la semaine et quelques constats tirés
// des vraies séances. Règles PURES, sans React Native (test Node :
// E:\ftb\ambiance\tools\test-profile-look.mjs).
import { XP_PER_SESSION, XP_PER_FIVE_MINUTES, MAX_MINUTES_SCORED } from './levelShape';

// Sans aucune séance : pas de couleur à soi, le Profil reste blanc.
export const PROFILE_NEUTRAL = Object.freeze({ id: null, label: null, color: '#FFFFFF' });

// Texte posé SUR la couleur du Profil : toujours sombre. Les 5 couleurs de mode sont claires
// (contraste ≥ 5:1 avec ce noir), le blanc de secours aussi.
export const ON_ACCENT = '#0B0B0E';

/**
 * Le mode le plus joué d'après la répartition par format (lib/profileStats.js,
 * `formatBreakdown` : un MIX y compte chacun de ses exercices). Ex æquo : le premier de la
 * liste (ordre des modes de l'app), pour que la couleur ne saute pas d'une ouverture à l'autre.
 */
export const pickProfileAccent = (formatBreakdown) => {
  const list = Array.isArray(formatBreakdown) ? formatBreakdown : [];
  let best = null;
  for (const f of list) {
    if (!f || !(Number(f.count) > 0) || !/^#[0-9a-f]{6}$/i.test(String(f.color))) continue;
    if (!best || f.count > best.count) best = f;
  }
  return best ? { id: best.id, label: best.label, color: best.color } : PROFILE_NEUTRAL;
};

/** `#9575FF` + 0.3 → `rgba(149,117,255,0.3)` (pour les vues ; dans un SVG, préférer l'opacité). */
export const withAlpha = (hex, alpha) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ''));
  const v = m ? parseInt(m[1], 16) : 0xffffff;
  const a = Math.max(0, Math.min(1, Number(alpha) || 0));
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
};

/**
 * « Encore N séances » avant le niveau suivant : XP manquants divisés par ce que rapporte une
 * séance de durée moyenne (lib/levelShape.js). Sans le bonus de semaine : une estimation
 * prudente, affichée avec « environ ».
 */
export const sessionsToNextLevel = (into, need, avgSeconds) => {
  const remaining = Math.max(0, (Number(need) || 0) - (Number(into) || 0));
  if (remaining <= 0) return 0;
  const minutes = Math.min(MAX_MINUTES_SCORED, Math.max(0, (Number(avgSeconds) || 0) / 60));
  const perSession = XP_PER_SESSION + Math.floor(minutes / 5) * XP_PER_FIVE_MINUTES;
  return Math.max(1, Math.ceil(remaining / perSession));
};

const DAY_MS = 24 * 60 * 60 * 1000;
const RHYTHM_DAYS = 28;
export const WEEK_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const counted = (sessions) =>
  (Array.isArray(sessions) ? sessions : []).filter(
    (s) => s && !s.pendingDelete && !Number.isNaN(new Date(s.date).getTime())
  );

/**
 * La semaine en cours (lundi → dimanche) : minutes par jour et état de chaque jour
 * (`done` séance faite, `rest` jour passé sans séance, `today` aujourd'hui sans séance,
 * `future`). `target` = le rythme habituel (jours d'entraînement par semaine sur les 28 derniers
 * jours, au moins 1) ; `done` = jours d'entraînement de cette semaine.
 */
export const buildWeek = (sessions, now = new Date()) => {
  const list = counted(sessions);
  const today = startOfDay(now);
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));

  const minutesByDay = new Map();
  for (const s of list) {
    const k = startOfDay(s.date).getTime();
    minutesByDay.set(k, (minutesByDay.get(k) || 0) + Math.max(0, Number(s.durationSeconds) || 0) / 60);
  }

  const days = WEEK_LETTERS.map((letter, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    const t = day.getTime();
    const has = minutesByDay.has(t);
    const minutes = Math.round(minutesByDay.get(t) || 0);
    let state = 'future';
    if (t < today.getTime()) state = has ? 'done' : 'rest';
    else if (t === today.getTime()) state = has ? 'done' : 'today';
    return { letter, minutes, state, isToday: t === today.getTime() };
  });

  const peak = Math.max(60, ...days.map((d) => d.minutes));
  for (const d of days) d.ratio = d.state === 'done' ? Math.max(0.18, d.minutes / peak) : 0;

  const from = today.getTime() - (RHYTHM_DAYS - 1) * DAY_MS;
  const trainingDays = new Set();
  for (const k of minutesByDay.keys()) if (k >= from && k <= today.getTime()) trainingDays.add(k);
  const target = Math.max(1, Math.round(trainingDays.size / (RHYTHM_DAYS / 7)));

  return { days, done: days.filter((d) => d.state === 'done').length, target };
};

const WEEKDAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

// « le MIX », « l'AMRAP », « l'EMOM »…
const withArticle = (label) => (/^[aeiouyéèêh]/i.test(String(label)) ? `L'${label}` : `Le ${label}`);

// Au-delà de 60 minutes, une durée s'écrit en heures (« 1 h 05 », règle du 18/11/2026).
export const durationWords = (seconds) => {
  const total = Math.max(0, Math.round((Number(seconds) || 0) / 60));
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};

// Numéro de semaine ISO : il change chaque lundi, et c'est lui qui fait tourner les constats.
const isoWeekNumber = (now) => {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
};

// Nombre de constats gardés à la fois : la fenêtre glisse d'une semaine à l'autre.
const WEEKLY_INSIGHTS = 4;

/**
 * « Ce que je remarque » : quelques constats tirés des VRAIES statistiques
 * (computeProfileStats), jamais inventés. Chaque constat = morceaux de texte, `strong` pour le
 * passage mis en avant. Liste vide = la carte ne s'affiche pas.
 */
export const buildInsights = (stats, now = new Date()) => {
  const out = [];
  if (!stats || !stats.hasData) return out;
  const fav = stats.rhythm?.favoriteWeekday;
  if (Number.isInteger(fav) && fav >= 0 && fav < 7) {
    out.push([{ text: 'Le ' }, { text: WEEKDAY_NAMES[fav], strong: true }, { text: ' est ton jour fort.' }]);
  }
  const formats = (stats.formatBreakdown || []).filter((f) => f && f.count > 0);
  const units = formats.reduce((a, f) => a + f.count, 0);
  if (units >= 5) {
    const top = formats.reduce((a, f) => (f.count > a.count ? f : a));
    const pct = Math.round((top.count / units) * 100);
    out.push([
      { text: `${withArticle(top.label)} fait ` },
      { text: `${pct} %`, strong: true },
      { text: ' de ton entraînement : c\'est ton format préféré.' },
    ]);
  }
  if ((stats.sessionCount || 0) >= 3 && stats.rhythm?.avgSeconds > 0) {
    out.push([
      { text: 'Une séance dure ' },
      { text: durationWords(stats.rhythm.avgSeconds), strong: true },
      { text: ' en moyenne.' },
    ]);
  }
  if ((stats.bestStreak || 0) >= 3) {
    // bestStreak = jours d'affilée SANS trou (lib/profileStats.js), à ne pas confondre avec la
    // série de l'Historique qui tolère des jours de repos : on le dit en toutes lettres.
    out.push([
      { text: 'Ton record : ' },
      { text: `${stats.bestStreak} jours d'affilée`, strong: true },
      { text: ' avec une séance.' },
    ]);
  }

  const weekly = stats.weeklyVolume || [];
  const thisWeek = weekly[weekly.length - 1] || 0;
  const lastWeek = weekly[weekly.length - 2] || 0;
  if (lastWeek > 0 && thisWeek > 0 && Math.abs(thisWeek - lastWeek) / lastWeek >= 0.2) {
    const pct = Math.round((Math.abs(thisWeek - lastWeek) / lastWeek) * 100);
    out.push([
      { text: 'Cette semaine, tu as fait ' },
      { text: `${pct} %`, strong: true },
      { text: thisWeek > lastWeek ? ' d’exercices de plus que la semaine dernière.' : ' d’exercices de moins que la semaine dernière.' },
    ]);
  }

  const sessions = stats.sessionCount || 0;
  if (sessions >= 6 && stats.oldestSessionDate) {
    const weeks = (now - new Date(stats.oldestSessionDate)) / (7 * 86400000);
    if (weeks >= 3) {
      // Arrondi au dixième ; le pluriel commence à 2 (« 1,9 séance », « 2,3 séances »).
      const perWeek = Math.round((sessions / weeks) * 10) / 10;
      out.push([
        { text: 'Depuis ton premier entraînement, tu fais en moyenne ' },
        { text: perWeek.toFixed(1).replace('.', ','), strong: true },
        { text: perWeek >= 2 ? ' séances par semaine.' : ' séance par semaine.' },
      ]);
    }
  }

  const longest = stats.rhythm?.longestSeconds || 0;
  if (sessions >= 3 && longest >= 1800) {
    out.push([
      { text: 'Ta plus longue séance dure ' },
      { text: durationWords(longest), strong: true },
      { text: '.' },
    ]);
  }

  const tension = stats.tension;
  if (tension && Number.isFinite(tension.deltaPct) && Math.abs(tension.deltaPct) >= 10 && tension.seconds > 0) {
    out.push([
      { text: 'Ce mois-ci, ton temps d’effort ' },
      { text: `${tension.deltaPct > 0 ? 'augmente' : 'baisse'} de ${Math.abs(tension.deltaPct)} %`, strong: true },
      { text: ' par rapport au mois dernier.' },
    ]);
  }

  const modes = stats.formatBreakdown || [];
  const untried = modes.filter((f) => f && f.count === 0);
  if (sessions >= 3 && untried.length && untried.length < modes.length) {
    out.push([
      { text: 'Tu n’as pas encore lancé le mode ' },
      { text: untried[0].label, strong: true },
      { text: '. Ça vaut un essai.' },
    ]);
  }

  if (!out.length) return out;
  // Une fenêtre de constats différente chaque semaine (numéro de semaine ISO), toujours dans le
  // même ordre : le premier affiché change tous les lundis, les autres suivent par appui.
  const start = isoWeekNumber(now) % out.length;
  return [...out.slice(start), ...out.slice(0, start)].slice(0, WEEKLY_INSIGHTS);
};
