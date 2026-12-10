// Chiffres de PROGRESSION du Profil (« Ce que je remarque », lib/profileInsights.js) : ce qui change dans
// le temps, calculé depuis les séances réelles. Pur JS, aucune lecture de stockage, testable au `node`
// (E:\ftb\ambiance\tools\test-profile-progress.mjs).
//
// `list` = les séances déjà filtrées par computeProfileStats (sans celles en sursis). Chaque séance
// compte pour UNE séance ici (le volume par exercice d'un MIX est un autre chiffre, déjà dans les
// statistiques).
//
// Rend :
//   compare     les 28 derniers jours contre les 28 d'avant : séances, temps d'effort, jours actifs ;
//   records     la meilleure semaine (jusqu'à la semaine dernière), la semaine en cours, le meilleur mois ;
//   weeksStreak le nombre de semaines de suite avec au moins 2 séances (la semaine en cours compte
//               si elle y est déjà, sans casser la suite si elle n'y est pas encore) ;
//   seasons     la saison civile en cours et la précédente (séances, jours écoulés).

const DAY_MS = 86400000;

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const dayIndex = (d) => Math.round(startOfDay(d).getTime() / DAY_MS);
// Lundi (en numéro de jour) de la semaine de `d`.
const mondayIndex = (d) => {
  const x = startOfDay(d);
  const iso = x.getDay() === 0 ? 7 : x.getDay();
  return dayIndex(x) - (iso - 1);
};

/** Séances par semaine (clé = numéro de jour du lundi). */
const countByWeek = (list) => {
  const map = new Map();
  for (const s of list) {
    const k = mondayIndex(new Date(s.date));
    map.set(k, (map.get(k) || 0) + 1);
  }
  return map;
};

// Saison civile : 'winter' déc→fév (clé = année de décembre), 'spring' mars→mai, 'summer' juin→août,
// 'autumn' sept→nov. Même découpage que les conseils (lib/profileInsights.js, tipSeason).
const SEASON_ORDER = ['winter', 'spring', 'summer', 'autumn'];
const seasonOf = (date) => {
  const m = date.getMonth();
  const y = date.getFullYear();
  if (m === 11) return { season: 'winter', year: y };
  if (m <= 1) return { season: 'winter', year: y - 1 };
  if (m <= 4) return { season: 'spring', year: y };
  if (m <= 7) return { season: 'summer', year: y };
  return { season: 'autumn', year: y };
};
const seasonKey = ({ season, year }) => `${year}-${season}`;
// Premier jour d'une saison (pour compter les jours écoulés).
const seasonStart = ({ season, year }) => {
  const month = { winter: 11, spring: 2, summer: 5, autumn: 8 }[season];
  return new Date(year, month, 1);
};
const previousSeason = ({ season, year }) => {
  const i = SEASON_ORDER.indexOf(season);
  if (i === 0) return { season: 'autumn', year }; // l'automne qui précède l'hiver commencé en décembre `year`
  if (season === 'spring') return { season: 'winter', year: year - 1 }; // l'hiver de décembre de l'an dernier
  return { season: SEASON_ORDER[i - 1], year };
};

export const computeProgress = (list, now = new Date()) => {
  const sessions = Array.isArray(list) ? list : [];
  const today = dayIndex(now);

  // --- 28 derniers jours contre les 28 d'avant.
  const win = (from, to) => {
    let seconds = 0;
    let count = 0;
    const days = new Set();
    for (const s of sessions) {
      const k = dayIndex(new Date(s.date));
      if (k >= from && k < to) {
        count += 1;
        seconds += s.durationSeconds || 0;
        days.add(k);
      }
    }
    return { sessions: count, seconds, activeDays: days.size };
  };
  const compare = {
    recent: win(today - 27, today + 1),
    previous: win(today - 55, today - 27),
  };

  // --- Semaines.
  const weeks = countByWeek(sessions);
  const thisMonday = mondayIndex(now);
  let bestWeekBefore = 0;
  for (const [k, n] of weeks) if (k < thisMonday) bestWeekBefore = Math.max(bestWeekBefore, n);
  const thisWeekSessions = weeks.get(thisMonday) || 0;

  let weeksStreak = 0;
  let w = thisMonday;
  if ((weeks.get(w) || 0) >= 2) weeksStreak += 1;
  w -= 7;
  while ((weeks.get(w) || 0) >= 2) {
    weeksStreak += 1;
    w -= 7;
  }

  // --- Meilleur mois (tous les mois COMPLETS, le mois en cours ne compte que s'il dépasse déjà le record).
  const months = new Map();
  for (const s of sessions) {
    const d = new Date(s.date);
    const key = d.getFullYear() * 12 + d.getMonth();
    months.set(key, (months.get(key) || 0) + 1);
  }
  let bestMonth = null;
  for (const [key, count] of months) {
    if (!bestMonth || count > bestMonth.count) {
      bestMonth = { year: Math.floor(key / 12), month: key % 12, count };
    }
  }
  const monthsWithSessions = months.size;

  // --- Saisons.
  const current = seasonOf(now);
  const prev = previousSeason(current);
  const bySeason = new Map();
  for (const s of sessions) {
    const k = seasonKey(seasonOf(new Date(s.date)));
    bySeason.set(k, (bySeason.get(k) || 0) + 1);
  }
  const seasons = {
    current: {
      season: current.season,
      count: bySeason.get(seasonKey(current)) || 0,
      daysIn: Math.max(0, today - dayIndex(seasonStart(current))) + 1,
    },
    previous: { season: prev.season, count: bySeason.get(seasonKey(prev)) || 0 },
  };

  return {
    compare,
    records: {
      bestWeekBefore,
      thisWeekSessions,
      bestMonth,
      monthsWithSessions,
      thisMonthSessions: months.get(now.getFullYear() * 12 + now.getMonth()) || 0,
    },
    weeksStreak,
    seasons,
  };
};
