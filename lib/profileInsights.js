// « Ce que je remarque » (Profil, rubrique Moi) : des constats tirés des VRAIES statistiques, jamais
// inventés. Règles PURES, sans React Native (test Node : E:\ftb\ambiance\tools\test-profile-insights.mjs).
//
// Principe (demande du 08/12/2026) :
//  - BEAUCOUP de phrases, pour qu'on découvre toujours quelque chose : chaque constat a plusieurs
//    formulations et la carte change de contenu CHAQUE SEMAINE (pas au hasard : tout est calculé
//    depuis le numéro de semaine, donc stable pendant la semaine, identique à chaque ouverture) ;
//  - des constats qui RESTENT (l'ancre : la durée moyenne, le total) et d'autres qui tournent ;
//  - selon le profil de la personne :
//      new      (< 3 séances)              : que de l'encouragement, jamais de comparaison ;
//      light    (< 2 séances par semaine)  : que du positif et des invitations, JAMAIS un « moins » ;
//      regular  (2 à 3,5 par semaine)      : du positif et des invitations ;
//      assidu   (≥ 3,5 par semaine ou série ≥ 14 j) : des « plus » ET des « moins » (équilibre,
//                                             variété, repos), dits sans reproche.
//  - une situation du moment passe en premier tant qu'elle dure (retour après une pause, séance du
//    jour faite, série à garder aujourd'hui) ;
//  - certaines semaines, un petit CONSEIL qui ne vient pas des statistiques (bien-être ou à découvrir
//    dans l'application) : voir TIPS plus bas.
// Un constat = { id, tone, parts } ; `tone` = 'plus' | 'minus' | 'nudge' ; `parts` = morceaux de
// texte, `strong` pour le passage mis en avant.

import { needsRest, restDayCount, withoutPush } from './restSignal';

const WEEKDAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DAY_PART_NAMES = ['le matin', 'le midi', 'l’après-midi', 'le soir', 'la nuit'];
const MILESTONES = [10, 25, 50, 100, 150, 200, 250, 300, 400, 500, 750, 1000];
const WEEK_MS = 7 * 86400000;
const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
// Mots des saisons dans les phrases : `this` (« cet été »), `the` (« tout l'été »), `of` (« de l'été »).
const SEASON_WORDS = {
  spring: { this: 'ce printemps', the: 'le printemps', of: 'du printemps' },
  summer: { this: 'cet été', the: 'l’été', of: 'de l’été' },
  autumn: { this: 'cet automne', the: 'l’automne', of: 'de l’automne' },
  winter: { this: 'cet hiver', the: 'l’hiver', of: 'de l’hiver' },
};
// Jours depuis la première séance qui méritent un mot (100 jours, 200, 300, 1 an, 2 ans...).
const ANNIVERSARIES = [100, 200, 300, 365, 730, 1095];

/** Nombre de constats gardés à la fois. */
export const WEEKLY_INSIGHTS = 4;

// Au-delà de 60 minutes, une durée s'écrit en heures (« 1 h 05 », règle du 18/11/2026).
export const durationWords = (seconds) => {
  const total = Math.max(0, Math.round((Number(seconds) || 0) / 60));
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};

// « Le MIX », « L'AMRAP » (majuscule) ou « le MIX », « l'AMRAP » (minuscule).
const article = (label, capital = false) => {
  const vowel = /^[aeiouyéèêh]/i.test(String(label));
  let word = vowel ? `l'${label}` : `le ${label}`;
  // Maison n'est pas un mode : « la séance Maison », pas « le MAISON ».
  if (label === 'MAISON') word = 'la séance Maison';
  return capital ? word.charAt(0).toUpperCase() + word.slice(1) : word;
};

const plural = (n, one, many) => (n >= 2 ? many : one);
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

// Numéro de semaine continu depuis un lundi (il passe de 52/53 à 1 sans trou : une vraie suite).
export const weekIndex = (now) =>
  Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(1970, 0, 5)) / WEEK_MS);

const hashId = (id) => Array.from(String(id)).reduce((a, c) => a + c.charCodeAt(0), 0);

// « Un chrono dure {d} en moyenne. » → morceaux, les {mots} en gras.
const fill = (template, values) =>
  String(template)
    .split(/\{(\w+)\}/)
    .map((piece, i) => (i % 2 ? { text: String(values[piece]), strong: true } : { text: piece }))
    .filter((p) => p.text !== '');

// Le profil de la personne (voir l'en-tête).
export const insightSegment = ({ stats, streak = 0 }) => {
  const n = stats?.sessionCount || 0;
  if (n < 3) return 'new';
  const perWeek = (stats?.activity?.sessions28 || 0) / 4;
  // Le rythme décide, pas la série : la série de l'Historique tolère des jours de repos, une
  // personne à 3 séances par semaine peut donc en avoir une longue sans être « assidue ».
  if (perWeek >= 3.5 && n >= 15) return 'assidu';
  return perWeek < 2 ? 'light' : 'regular';
};

const sum = (list) => list.reduce((a, b) => a + b, 0);

// Tous les constats possibles aujourd'hui, pas encore choisis. `variants` = formulations ({mot} en gras).
const collectFacts = (ctx) => {
  const { stats, now, streak, margin, week, seg } = ctx;
  const n = stats.sessionCount || 0;
  const act = stats.activity || {};
  const rhythm = stats.rhythm || {};
  const avg = rhythm.avgSeconds || 0;
  const weekly = stats.weeklyVolume || [];
  const facts = [];
  const add = (id, group, tone, variants, values, minSeg) => {
    facts.push({ id, group, tone, variants, values, minSeg });
  };

  // ---- Situations du moment : elles passent en premier.
  if (n >= 3 && act.daysSinceLast >= 6) {
    const m = durationWords(Math.min(30 * 60, Math.max(5 * 60, avg || 600)));
    add('welcomeBack', 'situ', 'nudge', [
      'Ton corps a bien récupéré : c’est le bon moment pour un chrono de {m}.',
      'Un chrono de {m} suffirait pour te remettre en route.',
      'Reprendre ne demande qu’un chrono : même {m}, ça compte.',
    ], { m });
  }
  if (streak > 0 && margin === 0 && !(act.sessionsToday > 0)) {
    add('streakEdge', 'situ', 'nudge', [
      'Ta série de {s} jours tient aujourd’hui : un chrono suffit pour la garder.',
      '{s} jours de série : un chrono aujourd’hui et elle continue.',
    ], { s: streak });
  }
  if (act.sessionsToday > 0) {
    add('todayDone', 'situ', 'plus', [
      'Chrono du jour fait : bien joué.',
      'Aujourd’hui, c’est déjà fait. Profite de la récupération.',
      'Un chrono de plus aujourd’hui : {n} au total.',
    ], { n });
  }

  // ---- Débutant : de l'encouragement, rien d'autre.
  if (n === 1) {
    add('first', 'pool', 'plus', [
      'Premier chrono terminé : {x}.',
      'Un chrono au compteur. {y}',
    ], { x: 'le plus dur, c’est de commencer, et c’est fait', y: 'Tout le monde commence par là.' }, 'new');
  }
  if (n === 2) {
    add('second', 'pool', 'plus', [
      'Déjà {n} chronos : une habitude est en train de naître.',
      '{n} chronos : tu as passé le cap du début.',
    ], { n }, 'new');
  }

  // ---- Les ancres : elles restent d'une semaine à l'autre (la formulation, elle, change).
  if (n >= 3 && avg > 0) {
    const d = durationWords(avg);
    const variants = [
      'Un chrono dure {d} en moyenne.',
      '{d} par chrono en moyenne : c’est ton rythme.',
      'Tes chronos tournent autour de {d}.',
    ];
    if (avg <= 15 * 60) variants.push('{d} en moyenne par chrono : court, mais tu reviens.');
    add('avgDuration', 'anchor', 'plus', variants, { d });
  }
  if (n >= 3) {
    const variants = ['Déjà {n} chronos au compteur.', '{n} chronos depuis le début : ça s’accumule.', 'Tu en es à {n} chronos.'];
    if (n >= 10 && stats.totalSeconds > 0) variants.push('{n} chronos, {t} d’effort : ça compte.');
    add('sessionsTotal', 'anchor', 'plus', variants, { n, t: durationWords(stats.totalSeconds) });
  }

  // ---- Le reste tourne chaque semaine : positif pour tout le monde.
  const fav = rhythm.favoriteWeekday;
  if (Number.isInteger(fav) && fav >= 0 && fav < 7) {
    add('favWeekday', 'pool', 'plus', [
      'Le {j} est ton jour fort.',
      'C’est le {j} que tu t’entraînes le plus souvent.',
      'Le {j}, tu es souvent au rendez-vous.',
    ], { j: WEEKDAY_NAMES[fav] });
  }
  const formats = (stats.formatBreakdown || []).filter((f) => f && f.count > 0);
  const units = sum(formats.map((f) => f.count));
  const top = formats.length ? formats.reduce((a, f) => (f.count > a.count ? f : a)) : null;
  const topPct = top && units ? Math.round((top.count / units) * 100) : 0;
  if (units >= 5 && top) {
    add('favFormat', 'pool', 'plus', [
      `${article(top.label, true)} fait {p} % de ton entraînement : c'est ton format préféré.`,
      `Ton format préféré : ${article(top.label)}, avec {p} % de ton entraînement.`,
      `${article(top.label, true)} revient le plus souvent : {p} % de ton entraînement.`,
    ], { p: topPct });
  }
  const longest = rhythm.longestSeconds || 0;
  if (n >= 3 && longest >= 1200) {
    add('longest', 'pool', 'plus', [
      'Ton plus long chrono dure {d}.',
      'Ton record de durée : {d} sur un seul chrono.',
      'Tu as déjà tenu {d} d’une traite.',
    ], { d: durationWords(longest) });
  }
  if ((stats.bestStreak || 0) >= 3) {
    // bestStreak = le record de série (lib/profileStats.js ; selon la version de la règle, avec ou
    // sans jours de repos tolérés) : on parle toujours de « série », jamais de « d'affilée ».
    add('bestStreak', 'pool', 'plus', [
      'Ton record : {j} de série.',
      'Tu as déjà tenu une série de {j}.',
      '{j} de série : c’est ton plus beau record.',
    ], { j: `${stats.bestStreak} jours` });
  }
  if (stats.oldestSessionDate) {
    const days = (now - new Date(stats.oldestSessionDate)) / 86400000;
    if (days >= 14) {
      const w = days < 63 ? `${Math.floor(days / 7)} semaines` : days < 700
        ? `${Math.floor(days / 30.4)} mois` : `${Math.floor(days / 365)} ${Math.floor(days / 365) >= 2 ? 'ans' : 'an'}`;
      add('since', 'pool', 'plus', [
        'Ça fait {w} que tu t’entraînes avec Flex Timer.',
        'Ton premier entraînement date d’il y a {w}. Tu es toujours là.',
      ], { w });
    }
  }
  if (stats.totalSeconds >= 3600) {
    const variants = [
      '{t} d’effort depuis ton premier entraînement.',
      'Tu as déjà passé {t} à t’entraîner.',
      '{t} au total : ça fait une belle somme.',
    ];
    if (stats.totalSeconds >= 24 * 3600) variants.push('{t} d’entraînement : plus d’une journée entière.');
    add('totalTime', 'pool', 'plus', variants, { t: durationWords(stats.totalSeconds) });
  }
  if (stats.tension?.totalSeconds >= 1800) {
    add('pureEffort', 'pool', 'plus', [
      '{t} de vrai effort, repos exclu : ça compte.',
      'Sans les repos, tu as déjà travaillé {t}.',
    ], { t: durationWords(stats.tension.totalSeconds) });
  }
  if (streak >= 5 && margin !== 0) {
    add('streak', 'pool', 'plus', [
      '{s} jours de série : ça ne tombe pas du ciel.',
      'Ta série de {s} jours montre que tu as pris le pli.',
      'Tu tiens une série de {s} jours : continue comme ça.',
    ], { s: streak });
  }
  const bestWeekUnits = Math.max(0, ...weekly.slice(0, -1));
  if (weekly.length >= 8 && bestWeekUnits >= 5 && (weekly[weekly.length - 2] || 0) >= bestWeekUnits) {
    add('bestWeek', 'pool', 'plus', [
      'La semaine dernière, c’est ta meilleure des 8 dernières semaines : {k} exercices.',
      'Ta semaine la plus chargée récemment : {k} exercices, c’était la semaine dernière.',
    ], { k: bestWeekUnits });
  }
  const timeModes = (stats.modeTimes || []).filter((m) => m && m.seconds > 0);
  if (timeModes.length >= 2 && n >= 5) {
    const topTime = timeModes.reduce((a, m) => (m.seconds > a.seconds ? m : a));
    add('topTimeMode', 'pool', 'plus', [
      `C'est ${topTime.id === 'home' ? 'à la maison' : `en ${topTime.label}`} que tu passes le plus de temps : {t}.`,
      `${article(topTime.label, true)} te prend le plus de temps : {t} au total.`,
    ], { t: durationWords(topTime.seconds) });
  }
  if (seg !== 'light' && seg !== 'new' && n >= 6 && stats.oldestSessionDate) {
    const weeks = (now - new Date(stats.oldestSessionDate)) / WEEK_MS;
    if (weeks >= 3) {
      const perWeek = Math.round((n / weeks) * 10) / 10;
      if (perWeek >= 2) {
        add('perWeek', 'pool', 'plus', [
          'Depuis ton premier entraînement, tu fais en moyenne {x} chronos par semaine.',
          'Ton rythme moyen : {x} chronos par semaine.',
        ], { x: perWeek.toFixed(1).replace('.', ',') });
      }
    }
  }
  if (week && week.done >= 1) {
    if (week.done >= week.target) {
      // « 1 sur 1 » ne dit rien : on laisse la place à un autre constat.
      if (week.target >= 2) {
        add('weekGoal', 'pool', 'plus', [
          'Ton rythme de la semaine est atteint : {k} sur {t}.',
          '{k} sur {t} cette semaine : c’est dans la boîte.',
        ], { k: week.done, t: week.target });
      }
    } else {
      const r = week.target - week.done;
      add('weekToGo', 'pool', 'nudge', [
        `Plus que {r} ${plural(r, 'chrono', 'chronos')} pour atteindre ton rythme de la semaine.`,
        `Encore {r} ${plural(r, 'chrono', 'chronos')} cette semaine et ton rythme est tenu.`,
      ], { r });
    }
  }
  // « N modes sur 5 » ne parle que des modes : la séance Maison n'en est pas un.
  const modes = (stats.formatBreakdown || []).filter((f) => f && f.id !== 'home');
  const triedCount = modes.filter((f) => f.count > 0).length;
  if (triedCount >= 3) {
    add('modesTried', 'pool', 'plus', [
      'Tu as déjà essayé {u} modes sur {m}.',
      '{u} modes sur {m} testés : tu aimes varier.',
    ], { u: triedCount, m: modes.length });
  }
  const untried = modes.filter((f) => f && f.count === 0);
  if (n >= 3 && untried.length && untried.length < modes.length) {
    const f = untried[ctx.week_index % untried.length].label;
    add('untriedMode', 'pool', 'nudge', [
      'Tu n’as pas encore lancé le mode {f}. Ça vaut un essai.',
      'Le mode {f} t’attend : tu ne l’as pas encore essayé.',
      'Pas encore de chrono en {f} ? Un petit, pour voir.',
    ], { f });
  }
  // Trois semaines complètes contre les trois d'avant (la semaine en cours n'est pas finie).
  if (weekly.length >= 7) {
    const recent3 = sum(weekly.slice(weekly.length - 4, weekly.length - 1));
    const prev3 = sum(weekly.slice(weekly.length - 7, weekly.length - 4));
    if (prev3 > 0 && recent3 / prev3 >= 1.15) {
      add('growth', 'pool', 'plus', [
        'Sur 3 semaines, tu fais {p} % d’exercices de plus qu’avant.',
        '{p} % de plus que les 3 semaines d’avant : ça progresse.',
      ], { p: Math.round((recent3 / prev3 - 1) * 100) });
    } else if (prev3 > 0 && recent3 / prev3 <= 0.85 && seg === 'assidu') {
      add('decline', 'pool', 'minus', [
        'Sur 3 semaines, tu fais {p} % d’exercices de moins qu’avant : un petit coup de frais, peut-être ?',
        '{p} % de moins que les 3 semaines d’avant : tu peux reprendre le rythme quand tu veux.',
      ], { p: Math.round((1 - recent3 / prev3) * 100) });
    }
  }
  const thisWeek = weekly[weekly.length - 1] || 0;
  const lastWeek = weekly[weekly.length - 2] || 0;
  if (lastWeek > 0 && thisWeek > 0) {
    const change = (thisWeek - lastWeek) / lastWeek;
    if (change >= 0.2) {
      add('weekUp', 'pool', 'plus', [
        'Cette semaine, tu as fait {p} % d’exercices de plus que la semaine dernière.',
        '{p} % de plus que la semaine dernière : belle semaine.',
      ], { p: Math.round(change * 100) });
    } else if (change <= -0.2 && seg === 'assidu' && ((now.getDay() + 6) % 7) >= 4) {
      // Une semaine n'est comparable qu'en fin de semaine : le lundi elle est forcément « en retard ».
      add('weekDown', 'pool', 'minus', [
        'Cette semaine, tu as fait {p} % d’exercices de moins que la semaine dernière.',
        'Cette semaine est {p} % en dessous de la précédente : un chrono peut la rattraper.',
      ], { p: Math.round(-change * 100) });
    }
  }
  const tension = stats.tension;
  if (tension && Number.isFinite(tension.deltaPct) && tension.seconds > 0) {
    if (tension.deltaPct >= 10) {
      add('tensionUp', 'pool', 'plus', [
        'Ce mois-ci, ton temps d’effort augmente de {p} % par rapport au mois dernier.',
        '{p} % d’effort en plus ce mois-ci que le mois dernier.',
      ], { p: Math.abs(tension.deltaPct) });
    } else if (tension.deltaPct <= -10 && seg === 'assidu' && now.getDate() >= 15) {
      add('tensionDown', 'pool', 'minus', [
        'Ce mois-ci, ton temps d’effort baisse de {p} % par rapport au mois dernier.',
        'Ton temps d’effort est {p} % plus bas que le mois dernier : il reste du temps ce mois-ci.',
      ], { p: Math.abs(tension.deltaPct) });
    }
  }
  const parts = act.dayParts;
  if (Array.isArray(parts) && n >= 8) {
    const total = sum(parts);
    const best = Math.max(...parts);
    if (total > 0 && best / total >= 0.45 && parts.filter((c) => c === best).length === 1) {
      const p = DAY_PART_NAMES[parts.indexOf(best)];
      add('dayPart', 'pool', 'plus', [
        'Tu t’entraînes surtout {p}.',
        '{P} : c’est ton moment préféré pour t’entraîner.',
      ], { p, P: cap(p) });
    }
  }
  const next = MILESTONES.find((m) => m > n);
  if (n >= 3 && next && (next - n <= 15 || (next - n) / next <= 0.2)) {
    const r = next - n;
    add('milestone', 'pool', 'nudge', [
      `Plus que {r} ${plural(r, 'chrono', 'chronos')} avant d’atteindre les {m} chronos.`,
      `Encore {r} ${plural(r, 'chrono', 'chronos')} et tu passes la barre des {m} chronos.`,
    ], { r, m: next });
  }
  if ((seg === 'light' || seg === 'new') && n >= 3 && avg > 0 && avg <= 25 * 60) {
    add('shortCounts', 'pool', 'nudge', [
      'Même {d}, ça compte : c’est la régularité qui fait la différence.',
      'Pas besoin de longs chronos : {d} suffisent pour garder le fil.',
    ], { d: durationWords(avg) });
  }

  // ---- Progression (demande du 10/12/2026) : ce qui CHANGE dans le temps. Tout vient de
  // stats.progress (lib/profileProgress.js). Que du positif : on ne dit jamais « moins qu'avant » ici
  // (les baisses, pour une personne assidue, sont déjà plus haut : decline, weekDown, tensionDown).
  const pr = stats.progress;
  const daysSinceStart = stats.oldestSessionDate ? (now - new Date(stats.oldestSessionDate)) / 86400000 : 0;
  if (pr && daysSinceStart >= 56) {
    const { recent, previous } = pr.compare;
    if (previous.sessions >= 3 && recent.sessions >= previous.sessions + 2 && recent.sessions >= previous.sessions * 1.2) {
      add('sessionsUp', 'pool', 'plus', [
        '{r} chronos ces 4 dernières semaines, contre {p} les 4 d’avant.',
        'Tu es passé de {p} à {r} chronos sur 4 semaines : tu as pris de l’élan.',
      ], { r: recent.sessions, p: previous.sessions });
    }
    if (recent.sessions >= 4 && previous.sessions >= 4) {
      const aRecent = recent.seconds / recent.sessions;
      const aPrevious = previous.seconds / previous.sessions;
      if (aPrevious > 0 && aRecent - aPrevious >= 180 && aRecent / aPrevious >= 1.15) {
        add('avgDurationUp', 'pool', 'plus', [
          'Tes chronos durent {d} de plus qu’il y a un mois.',
          'En moyenne, tu t’entraînes {d} de plus par chrono qu’il y a 4 semaines.',
        ], { d: durationWords(aRecent - aPrevious) });
      }
    }
    if (previous.sessions >= 3 && recent.activeDays >= previous.activeDays + 2) {
      add('activeDaysUp', 'pool', 'plus', [
        'Tu t’es entraîné sur {a} jours ces 4 dernières semaines, contre {b} les 4 d’avant.',
        '{a} jours d’entraînement sur les 4 dernières semaines, contre {b} avant : tu reviens plus souvent.',
      ], { a: recent.activeDays, b: previous.activeDays });
    }
  }
  if (pr && pr.weeksStreak >= 3) {
    add('weeksStreak', 'pool', 'plus', [
      '{k} semaines de suite avec au moins 2 chronos.',
      'Cela fait {k} semaines que tu tiens ton rythme : au moins 2 chronos chaque semaine.',
    ], { k: pr.weeksStreak });
  }
  if (pr) {
    const { bestWeekBefore, thisWeekSessions, bestMonth, monthsWithSessions } = pr.records;
    if (bestWeekBefore >= 2 && thisWeekSessions > bestWeekBefore && thisWeekSessions >= 3) {
      add('recordWeekNow', 'pool', 'plus', [
        'Nouveau record : {k} chronos en une semaine, et elle n’est pas finie.',
        '{k} chronos cette semaine : tu bats ton record de la semaine.',
      ], { k: thisWeekSessions });
    } else if (bestWeekBefore >= 4) {
      add('recordWeek', 'pool', 'plus', [
        'Ton record : {k} chronos en une seule semaine.',
        'Ta meilleure semaine : {k} chronos.',
      ], { k: bestWeekBefore });
    }
    if (bestMonth && monthsWithSessions >= 3 && bestMonth.count >= 8) {
      const isNow = bestMonth.year === now.getFullYear() && bestMonth.month === now.getMonth();
      const name = MONTH_NAMES[bestMonth.month];
      add('bestMonth', 'pool', 'plus', isNow ? [
        'Ce mois-ci, c’est déjà ton meilleur : {k} chronos.',
        '{k} chronos ce mois-ci : c’est ton mois record.',
      ] : [
        'Ton meilleur mois : {m} {y}, avec {k} chronos.',
        `${cap(name)} {y} reste ton mois record : {k} chronos.`,
      ], { m: name, y: bestMonth.year, k: bestMonth.count });
    }
  }
  if (pr && pr.seasons) {
    const { current, previous: before } = pr.seasons;
    const cur = SEASON_WORDS[current.season];
    const prev = SEASON_WORDS[before.season];
    if (current.daysIn >= 14 && current.count >= 4) {
      if (before.count >= 4 && current.count > before.count) {
        add('seasonBeat', 'pool', 'plus', [
          `Déjà {k} chronos ${cur.this} : plus que pendant tout ${prev.the} ({p}).`,
          `${cap(cur.this)}, tu en es à {k} chronos : tu as déjà dépassé ${prev.the} ({p}).`,
        ], { k: current.count, p: before.count });
      } else {
        add('seasonSoFar', 'pool', 'plus', [
          `${cap(cur.this)} : {k} chronos depuis le début de la saison.`,
          `Depuis le début ${cur.of}, tu as fait {k} chronos.`,
        ], { k: current.count });
      }
    }
  }
  // Un anniversaire (100 jours, 200, un an…) : montré environ deux semaines après la date, derrière les
  // autres situations du moment.
  if (n >= 5 && daysSinceStart >= ANNIVERSARIES[0]) {
    const m = [...ANNIVERSARIES].reverse().find((d) => d <= daysSinceStart);
    if (m !== undefined && daysSinceStart - m <= 14) {
      const years = m % 365 === 0 ? m / 365 : 0;
      add('anniversary', 'situ', 'plus', years ? [
        `${years === 1 ? 'Un an' : `${years} ans`} que tu as commencé avec Flex Timer : bravo d’être toujours là.`,
      ] : [
        'Ça fait {m} jours que tu as commencé : tu es toujours là.',
        '{m} jours depuis ton premier chrono : bravo pour ta constance.',
      ], years ? {} : { m });
    }
  }

  // ---- Le repos d'abord (lib/restSignal.js) : 6 jours sur 7 d'entraînement. On le dit (il tourne avec les
  // autres constats, il n'est pas répété chaque semaine) et plus AUCUN constat ne pousse à en faire plus
  // (le filtre est à la fin de cette fonction). Pour une personne assidue c'est un « moins » doux (« − »).
  if (needsRest(stats)) {
    const k = restDayCount(stats);
    add('rest', 'pool', seg === 'assidu' ? 'minus' : 'nudge', [
      'Tu t’es entraîné {k} jours sur les 7 derniers : pense à laisser un jour de repos.',
      '{k} jours d’entraînement sur 7 : le repos fait aussi partie du progrès.',
    ], { k });
    add('recover', 'pool', 'plus', [
      'Avec {k} jours d’entraînement sur 7, ton corps travaille aussi quand tu te reposes.',
      'Un jour calme après {k} jours sur 7 : c’est là que le corps assimile le travail.',
      '{k} jours sur 7, beaucoup d’énergie dépensée : la récupération fait partie de la séance.',
    ], { k });
  }

  // ---- Les « moins » : seulement pour une personne assidue, dits sans reproche.
  if (seg === 'assidu') {
    const zeros = rhythm.weekdayCounts ? rhythm.weekdayCounts.map((c, i) => (c === 0 ? i : -1)).filter((i) => i >= 0) : [];
    if (n >= 20 && zeros.length) {
      const j = WEEKDAY_NAMES[zeros[ctx.week_index % zeros.length]];
      add('gapWeekday', 'pool', 'minus', [
        'Tu ne t’es jamais entraîné un {j} : un petit chrono pourrait changer ça.',
        'Le {j} reste ton jour le plus calme : aucun chrono à ce jour.',
      ], { j });
    }
    if (units >= 30 && topPct >= 70) {
      add('imbalance', 'pool', 'minus', [
        `${article(top.label, true)} fait {p} % de ton entraînement : les autres modes restent peu utilisés.`,
        `Tout ou presque passe par ${article(top.label)} ({p} %) : varier les modes ménage le corps.`,
      ], { p: topPct });
    }
    if (n >= 30 && avg > 0 && avg < 12 * 60) {
      add('shortSessions', 'pool', 'minus', [
        'Tes chronos restent courts ({d} en moyenne) : un plus long, de temps en temps, ferait varier.',
        'Avec {d} par chrono en moyenne, un chrono plus long ferait un bon changement.',
      ], { d: durationWords(avg) });
    }
  }
  // Le « moins » sur l'équilibre des modes contredit « ton format préféré » : un seul des deux.
  const kept = facts.some((f) => f.id === 'imbalance') ? facts.filter((f) => f.id !== 'favFormat') : facts;
  // Jamais « fais-en plus » à quelqu'un qui doit se reposer (lib/restSignal.js).
  return needsRest(stats) ? withoutPush(kept) : kept;
};

// ─── Petits conseils (demande du 10/12/2026) ──────────────────────────────────
// Des rappels qui ne viennent PAS des statistiques : du bien-être (écouter son corps, boire, dormir…)
// et des invitations à découvrir le reste de l'application (jeux, Planning, Mix, fil public…). Ils
// donnent plus de matière à la carte sans la remplir : UN SEUL conseil par semaine, et pas toutes les
// semaines (voir TIP_HIDDEN_WEEK). Jamais un ordre ni un reproche : on n'est pas là pour forcer
// quelqu'un, ce sont de simples rappels, dits calmement. Le ton est celui de l'invitation « → ».
// Chaque fait a `kind` : 'care' (bien-être) ou 'find' (à découvrir) ; la semaine alterne les deux.
// `minN` = nombre minimum de séances (une invitation qui demande un compte ou un peu d'habitude
// n'a pas de sens pour qui vient de commencer).
const TIPS = [
  { id: 'careBody', kind: 'care', variants: [
    '**Une brûlure dans le muscle**, c’est l’effort. Une douleur vive ou qui dure, c’est le moment de ralentir.',
    '**Écoute ton corps** : un muscle qui chauffe, c’est normal ; une douleur qui pique, on s’arrête.',
  ], note: 'Conseil général, pas un avis médical' },
  { id: 'careWarmup', kind: 'care', variants: [
    '**Quelques minutes d’échauffement** avant de commencer, et le corps te dit merci.',
    '**Un petit échauffement** avant la séance, c’est moins de raideurs après.',
  ], w: { winter: 3, summer: 1 }, seasonal: { winter: [
    'Quand il fait froid, **rallonge ton échauffement** : les muscles mettent plus de temps à chauffer.',
    'Par temps froid, **échauffe-toi un peu plus longtemps** avant de commencer.',
  ] } },
  { id: 'careWater', kind: 'care', variants: [
    'Pense à **boire un peu d’eau** pendant les repos.',
    '**Une petite gorgée d’eau** pendant la séance, ça aide à tenir.',
  ], w: { summer: 4, spring: 2, autumn: 1, winter: 1 }, seasonal: {
    summer: [
      'Avec la chaleur, **bois avant, pendant et après** la séance : le corps perd beaucoup d’eau.',
      'Il fait chaud : **bois un peu plus que d’habitude**, par petites gorgées.',
    ],
    winter: [
      'Même quand il fait froid, on transpire : **pense à boire** un peu d’eau.',
    ],
  } },
  // Conseils d'une saison seulement (poids 0 ailleurs = jamais proposés).
  { id: 'careSun', kind: 'care', variants: [
    'Si tu t’entraînes dehors quand il fait chaud, **évite les heures les plus chaudes**.',
    'Dehors par forte chaleur : **cherche l’ombre** et ralentis si tu te sens mal.',
  ], w: { summer: 3, spring: 1, autumn: 0, winter: 0 } },
  { id: 'careCold', kind: 'care', variants: [
    'Dehors par temps froid, **couvre-toi bien** et change-toi vite si tu es mouillé.',
    'Quand il fait froid, **garde tes vêtements secs** après l’effort : le corps refroidit vite.',
  ], w: { winter: 3, autumn: 1, spring: 0, summer: 0 } },
  { id: 'careSleep', kind: 'care', variants: [
    '**Le sommeil** fait aussi partie de l’entraînement : c’est là que le corps se reconstruit.',
    '**Une bonne nuit**, c’est la meilleure des récupérations.',
  ] },
  { id: 'careBreath', kind: 'care', variants: [
    '**Respirer longuement** pendant un repos aide le cœur à se calmer plus vite.',
    'Pendant les repos, **souffle lentement** : tu repars plus frais.',
  ] },
  { id: 'careStretch', kind: 'care', variants: [
    '**Quelques étirements doux** après la séance aident à relâcher les muscles.',
    'Après l’effort, prends **deux minutes pour t’étirer** doucement.',
  ] },
  { id: 'findGames', kind: 'find', variants: [
    'Il y a **des jeux dans le menu** : le chef d’orchestre, la pyramide, le combo. Un petit essai ?',
    'As-tu essayé **les jeux du menu** ? Des défis courts pour changer de rythme.',
  ] },
  { id: 'findPlanning', kind: 'find', variants: [
    '**Le Planning** te permet de préparer ta semaine, jour par jour. Il est gratuit.',
    'As-tu préparé ta semaine dans **le Planning** ? Ça se fait en quelques minutes.',
  ] },
  { id: 'findMix', kind: 'find', variants: [
    'Tu peux construire ton propre enchaînement dans **le menu Mix** : exercices, pauses, à ta façon.',
    '**Un Mix**, c’est ta séance sur mesure : tu choisis les blocs et les pauses.',
  ] },
  { id: 'findShare', kind: 'find', variants: [
    '**Un Mix peut s’envoyer à un ami** par un lien : il le reçoit sans avoir besoin de compte.',
    'Tu as un Mix qui te plaît ? **Envoie-le à un ami**, il pourra le lancer tout de suite.',
  ], minN: 3 },
  { id: 'findFeed', kind: 'find', variants: [
    '**Le fil public** réunit des séances créées par d’autres sportifs : tu peux les tester sans compte.',
    'Va voir **le fil public** : d’autres sportifs y partagent leurs séances.',
  ], minN: 3 },
  { id: 'findPeople', kind: 'find', variants: [
    'Avec un compte, tu peux **trouver d’autres sportifs** et les suivre depuis ton profil.',
    '**Ton profil peut devenir public** : d’autres sportifs pourront te trouver et te suivre.',
  ], minN: 5 },
  { id: 'findTrophies', kind: 'find', variants: [
    'Il y a **des trophées à débloquer** : tu les retrouves dans ton profil.',
    'Certains trophées sont **secrets** : continue, tu en croiseras.',
  ], minN: 3 },
  { id: 'findWeight', kind: 'find', variants: [
    'Tu peux **suivre ton poids** dans les statistiques du profil. Il reste sur ton téléphone.',
    '**Une pesée par jour** suffit pour voir la tendance : c’est dans les statistiques de ton profil.',
  ], minN: 3 },
  { id: 'findCoach', kind: 'find', variants: [
    '**Le coach vocal** peut te dire le temps qui reste sans que tu regardes l’écran, téléphone dans la poche.',
    'Avec **le coach vocal**, tu entends où tu en es sans sortir ton téléphone.',
  ] },
  { id: 'findSeasons', kind: 'find', variants: [
    'L’application **change d’ambiance selon la saison**. Tu peux la régler, ou la couper, dans les paramètres.',
    '**L’ambiance de la saison** est un décor léger : elle se règle dans les paramètres.',
  ] },
  { id: 'findTutorial', kind: 'find', variants: [
    '**Le tutoriel** se rouvre quand tu veux depuis les paramètres, dans « À propos ».',
    'Un doute sur une fonction ? **Le tutoriel** est dans les paramètres, rubrique « À propos ».',
  ], minN: 3 },
];

/** Semaine sur 3 où aucun conseil n'est affiché : la carte ne devient pas un panneau de recommandations. */
export const TIP_HIDDEN_WEEK = 1;

/** Tous les conseils possibles pour cette personne (sans le choix de la semaine). */
export const tipFacts = ({ n = 0, season = null } = {}) =>
  TIPS.filter((t) => (!t.minN || n >= t.minN) && tipWeight(t, season) > 0).map((t) => {
    // Le passage entre ** ** est mis en gras (comme les {mots} des autres constats).
    // Une saison peut avoir ses propres formulations (l'eau en été : « il fait chaud »).
    const source = (season && t.seasonal?.[season]) || t.variants;
    const values = {};
    const variants = source.map((v, i) =>
      v.replace(/\*\*(.+?)\*\*/, (_, bold) => {
        values[`b${i}`] = bold;
        return `{b${i}}`;
      })
    );
    return { id: t.id, group: 'tip', kind: t.kind, tone: 'nudge', variants, values, weight: tipWeight(t, season), note: t.note };
  });

/**
 * Saison civile d'une date (pas celle de l'ambiance) : 'spring' mars→mai, 'summer' juin→août,
 * 'autumn' sept→nov, 'winter' déc→fév. Les conseils s'y adaptent : de l'eau surtout l'été, de
 * l'échauffement surtout l'hiver, etc.
 */
export const tipSeason = (now) => {
  const m = now.getMonth();
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'autumn';
  return 'winter';
};

// Poids d'un conseil dans une saison : 2 par défaut ; 0 = jamais proposé cette saison ; plus il est
// haut, plus le conseil revient souvent (l'eau : 4 l'été, 1 l'hiver : proposée toute l'année mais bien
// moins souvent quand il fait froid).
const DEFAULT_WEIGHT = 2;
const tipWeight = (t, season) => (season && t.w && season in t.w ? t.w[season] : DEFAULT_WEIGHT);

// Liste « pondérée » : on distribue les conseils par tours (tous ceux de poids ≥ 1, puis ceux de poids
// ≥ 2…), de sorte qu'un conseil de poids fort revient souvent SANS jamais se répéter d'affilée.
const weightedOrder = (list) => {
  const max = Math.max(1, ...list.map((t) => t.weight));
  const out = [];
  for (let round = 1; round <= max; round++) {
    list.forEach((t) => { if (t.weight >= round) out.push(t); });
  }
  return out.filter((t, i) => i === 0 || t.id !== out[i - 1].id);
};

// Le conseil de la semaine (ou rien) : le genre alterne d'une semaine à l'autre, puis la liste du genre tourne.
const pickTip = (n, wk, now) => {
  // Les premières séances : de l'encouragement seulement (règle de l'en-tête).
  if (n < 3 || wk % 3 === TIP_HIDDEN_WEEK) return null;
  const all = tipFacts({ n, season: tipSeason(now) });
  if (!all.length) return null;
  const wanted = wk % 2 === 0 ? 'care' : 'find';
  const list = all.filter((t) => t.kind === wanted);
  const from = weightedOrder(list.length ? list : all);
  // Rang du conseil : on compte les semaines où un conseil de CE genre s'affiche, bloc de 6 semaines
  // après bloc de 6 (2 conseils de chaque genre par bloc). Un simple « semaine / 2 » tomberait toujours
  // sur les mêmes positions de la liste (les semaines sans conseil sont régulières) et certains
  // conseils ne sortiraient jamais.
  const blockStart = wk - (wk % 6);
  let before = 0;
  for (let w = blockStart; w < wk; w++) {
    if (w % 3 !== TIP_HIDDEN_WEEK && w % 2 === wk % 2) before += 1;
  }
  return from[(Math.floor(wk / 6) * 2 + before) % from.length];
};

// `count` éléments de `list` à partir de `offset`, en tournant, sans doublon.
const takeWindow = (list, count, offset) => {
  const out = [];
  for (let i = 0; i < Math.min(count, list.length); i++) out.push(list[(offset + i) % list.length]);
  return out;
};

/**
 * Les constats de la semaine. Liste vide = la carte ne s'affiche pas.
 * @param {object} stats    computeProfileStats (avec `activity`)
 * @param {Date}   now
 * @param {object} extra    { streak, margin, week } : la série de l'Historique, sa marge et la
 *                          semaine en cours (déjà calculées par la rubrique Moi)
 */
export const buildInsights = (stats, now = new Date(), extra = {}) => {
  if (!stats || !stats.hasData) return [];
  const streak = extra.streak || 0;
  const seg = insightSegment({ stats, streak });
  const wk = weekIndex(now);
  const facts = collectFacts({
    stats, now, streak, margin: extra.margin ?? null, week: extra.week || null, seg, week_index: wk,
  }).filter((f) => !f.minSeg || f.minSeg === seg);

  const toInsight = (f) => ({
    id: f.id,
    tone: f.tone,
    // Mention discrète sous le texte (ex. « Conseil général, pas un avis médical »), jamais dans la phrase.
    ...(f.note ? { note: f.note } : {}),
    parts: fill(f.variants[(wk + hashId(f.id)) % f.variants.length], f.values),
  });

  const situ = facts.filter((f) => f.group === 'situ').slice(0, 1);
  const anchor = facts.filter((f) => f.group === 'anchor').slice(0, 1);
  const pool = facts.filter((f) => f.group === 'pool');
  const plusPool = pool.filter((f) => f.tone !== 'minus');
  const minusPool = pool.filter((f) => f.tone === 'minus');

  const fixed = situ.length + anchor.length;
  const room = Math.max(0, WEEKLY_INSIGHTS - fixed);
  const minusCount = room >= 2 && minusPool.length ? 1 : 0;
  // Un petit conseil certaines semaines : il ne prend la place d'un constat que s'il en reste au moins un.
  const tip = pickTip(stats.sessionCount || 0, wk, now);
  let tipCount = tip ? 1 : 0;
  if (tipCount && plusPool.length && room - minusCount - 1 < 1) tipCount = 0;
  if (room - minusCount - tipCount < 0) tipCount = 0;
  // La fenêtre avance de 2 par semaine : 2 constats changent, les autres restent.
  const chosen = [
    ...situ,
    ...anchor,
    ...takeWindow(plusPool, room - minusCount - tipCount, wk * 2),
    ...(tipCount ? [tip] : []),
    ...takeWindow(minusPool, minusCount, wk),
  ];
  if (!chosen.length) return [];

  // Pour une personne assidue, le « moins » vient après un « plus », jamais en tête.
  const ordered = chosen.map(toInsight);
  const minus = ordered.filter((i) => i.tone === 'minus');
  const rest = ordered.filter((i) => i.tone !== 'minus');
  if (minus.length && rest.length >= 2) rest.splice(2, 0, ...minus);
  else rest.push(...minus);

  // Sans situation du moment, le premier constat affiché change chaque semaine.
  let base = rest;
  if (!situ.length && rest.length > 1) {
    let start = wk % rest.length;
    while (rest[start].tone === 'minus') start = (start + 1) % rest.length;
    base = [...rest.slice(start), ...rest.slice(0, start)];
  }
  if (!extra.withExtras) return base;

  // Remarques EN PLUS (lib/extraRemarksShape.js : le niveau donne le droit d'en demander) : ce qui reste
  // de la réserve de la semaine, jamais un constat déjà affiché, jamais un « moins », en alternant
  // constat et conseil. Elles sont marquées `extra: true` ; l'écran n'en montre que celles demandées.
  const shown = new Set(chosen.map((f) => f.id));
  const spare = plusPool.filter((f) => !shown.has(f.id));
  const spareTips = (stats.sessionCount || 0) >= 3
    ? weightedOrder(tipFacts({ n: stats.sessionCount || 0, season: tipSeason(now) }).filter((t) => !shown.has(t.id)))
    : [];
  const tipStart = spareTips.length ? wk % spareTips.length : 0;
  const tipsRotated = [...spareTips.slice(tipStart), ...spareTips.slice(0, tipStart)];
  const extras = [];
  const seen = new Set();
  for (let i = 0; i < Math.max(spare.length, tipsRotated.length); i++) {
    for (const f of [spare[i], tipsRotated[i]]) {
      if (f && !seen.has(f.id)) {
        seen.add(f.id);
        extras.push({ ...toInsight(f), extra: true });
      }
    }
  }
  return [...base, ...extras.slice(0, MAX_EXTRA_REMARKS)];
};

/** Plus de remarques en plus qu'aucun niveau n'en donne : inutile d'en préparer davantage. */
const MAX_EXTRA_REMARKS = 3;
