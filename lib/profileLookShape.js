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
    if (f.id === 'home') continue; // la couleur du Profil reste celle d'un mode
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

// « Ce que je remarque » et les durées écrites : lib/profileInsights.js (règles pures, rotation chaque semaine).
export { buildInsights, durationWords } from './profileInsights';
