// Série de jours : UNE SEULE règle pour toute l'app (Historique, Menu, Profil Moi, Stats,
// profil public). Pur (aucun import React Native) pour être testé sous Node.
//
// Série selon le rythme de la personne (décision du 07/12) :
// jours SANS séance tolérés = ceil(7 / rythme) + 1 (rythme = séances par semaine
// sur les 4 dernières semaines), plancher 2. Pas assez de données : 3 jours.
// La série tombe quand le trou atteint la tolérance (3 par semaine → 4 jours).

const DAY_MS = 86400000;
const RHYTHM_WINDOW_DAYS = 28;
const GRACE_DEFAULT = 3;
const GRACE_MIN = 2;
const GRACE_MAX = 14;
const NEW_USER_DAYS = 14;

const isCounted = (s) => !s?.pendingDelete;

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export const streakGraceDays = (sessions, now = new Date()) => {
  const today = startOfDay(now).getTime();
  const all = sessions
    .filter(isCounted)
    .map((s) => startOfDay(new Date(s.date)).getTime())
    .filter((t) => t <= today);
  if (all.length === 0) return GRACE_DEFAULT;
  const oldest = Math.min(...all);
  // Nouvel utilisateur : pas encore de recul, tolérance fixe.
  if ((today - oldest) / DAY_MS < NEW_USER_DAYS) return GRACE_DEFAULT;
  const inWindow = new Set(
    all.filter((t) => t > today - RHYTHM_WINDOW_DAYS * DAY_MS)
  ).size;
  // Aucune séance depuis 4 semaines : tolérance maximale.
  if (inWindow === 0) return GRACE_MAX;
  const perWeek = inWindow / (RHYTHM_WINDOW_DAYS / 7);
  return Math.min(GRACE_MAX, Math.max(GRACE_MIN, Math.ceil(7 / perWeek) + 1));
};

export const computeStreak = (sessions, now = new Date()) => {
  const counted = sessions.filter(isCounted);
  if (counted.length === 0) return 0;
  const days = [
    ...new Set(counted.map((s) => startOfDay(new Date(s.date)).getTime())),
  ]
    .filter((t) => t <= startOfDay(now).getTime())
    .sort((a, b) => b - a);
  if (days.length === 0) return 0;
  const grace = streakGraceDays(sessions, now);
  const today = startOfDay(now).getTime();
  // Trou depuis la dernière séance : la série tient tant qu'il reste sous la tolérance.
  if ((today - days[0]) / DAY_MS >= grace) return 0;
  let streak = 1;
  for (let i = 1; i < days.length; i += 1) {
    const gap = (days[i - 1] - days[i]) / DAY_MS - 1;
    if (gap >= grace) break;
    streak += 1;
  }
  return streak;
};

// Record : la plus longue série de tout l'historique, avec la MÊME tolérance que la série
// en cours (donc jamais plus petit qu'elle).
export const computeBestSeries = (sessions, now = new Date()) => {
  const today = startOfDay(now).getTime();
  const days = [
    ...new Set(
      sessions.filter(isCounted).map((s) => startOfDay(new Date(s.date)).getTime())
    ),
  ]
    .filter((t) => t <= today)
    .sort((a, b) => a - b);
  if (days.length === 0) return 0;
  const grace = streakGraceDays(sessions, now);
  let best = 1;
  let run = 1;
  for (let i = 1; i < days.length; i += 1) {
    const gap = (days[i] - days[i - 1]) / DAY_MS - 1;
    run = gap >= grace ? 1 : run + 1;
    if (run > best) best = run;
  }
  return Math.max(best, computeStreak(sessions, now));
};

// Jours restants avant que la série tombe (affichage « il te reste X j »).
// Aujourd'hui fait ou pas, la série ne tombe qu'à la tolérance.
export const streakRemainingDays = (sessions, now = new Date()) => {
  const today = startOfDay(now).getTime();
  const days = sessions
    .filter(isCounted)
    .map((s) => startOfDay(new Date(s.date)).getTime())
    .filter((t) => t <= today);
  if (days.length === 0) return 0;
  const since = Math.round((today - Math.max(...days)) / DAY_MS);
  return Math.max(0, streakGraceDays(sessions, now) - since);
};
