// « Ce que je remarque » SOUS les graphiques de l'Analyse avancée (demande du 10/12/2026). Chaque graphique
// reçoit une petite note qui fait trois choses :
//   1. EXPLIQUER ce qu'on voit (« une barre = … ») : tout le monde ne lit pas un graphique pareil ;
//   2. dire une chose tirée des VRAIES statistiques de la personne (jamais inventée), qui parle de CE
//      graphique-là : pas de durée « record » à côté d'une barre qui n'a rien à voir ;
//   3. certaines semaines, un petit conseil général (bien-être ou « à découvrir ») : la bibliothèque de
//      trucs et astuces, qui grossira avec les autres écrans (un écran = une entrée dans CHARTS).
//
// Roulement (même principe que lib/profileInsights.js) : tout vient du numéro de demi-semaine (le constat change
// le lundi et le jeudi ; le conseil, lui, change chaque semaine), donc la note est STABLE entre deux changements
// et identique à chaque ouverture ; elle ne répète jamais le constat précédent (tant qu'il y en a un autre à
// dire) ; un constat déjà vu peut revenir plus tard. L'idée : pousser à lire SES propres chiffres, pas à lire
// un texte qui ne change pas. Des constats « − » honnêtes (jamais un reproche) côtoient les « + ».
//
// Le repos d'abord (lib/restSignal.js) : quand la personne s'est entraînée 6 jours sur 7, rien ne pousse à en
// faire plus, et le message de repos passe devant.
//
// Règles PURES, sans React Native (test Node : E:\ftb\ambiance\tools\test-analysis-notes.mjs).
// Sortie : { chart, explain, remark, tip } ; `remark` = { id, tone, parts } ou null ; `tip` = { id, kind,
// parts, note? } ou null ; `parts` = morceaux de texte, `strong` pour le passage mis en avant.

import { insightSegment, durationWords, weekIndex } from './profileInsights';
import { needsRest, restDayCount, withoutPush } from './restSignal';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MEDICAL_NOTE = 'Conseil général, pas un avis médical';

const sum = (list) => list.reduce((a, b) => a + b, 0);
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const argMax = (list) => list.reduce((best, v, i) => (v > list[best] ? i : best), 0);
const hashId = (id) => Array.from(String(id)).reduce((a, c) => a + c.charCodeAt(0), 0);
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

// « Il y a {mot} » → morceaux de texte, les {mots} en gras.
const fill = (template, values) =>
  String(template)
    .split(/\{(\w+)\}/)
    .map((piece, i) => (i % 2 ? { text: String(values[piece]), strong: true } : { text: piece }))
    .filter((p) => p.text !== '');

// Le passage entre ** ** d'un conseil est mis en gras.
const fillTip = (template) =>
  String(template)
    .split(/\*\*(.+?)\*\*/)
    .map((piece, i) => (i % 2 ? { text: piece, strong: true } : { text: piece }))
    .filter((p) => p.text !== '');

// ─── Ce qu'on voit : une phrase par graphique ─────────────────────────────────

const EXPLAIN = {
  // Une phrase courte par graphique (retour du 10/12 : « trop verbeux ») ; le détail va dans les conseils.
  monthly: 'Une barre = tes séances d’un mois. Touche-la pour lire son chiffre.',
  rhythm: 'Une barre = un jour de la semaine : plus elle est haute, plus tu t’entraînes ce jour-là.',
};

// ─── Les constats : des « cases » dans un ordre FIXE (null = pas applicable aujourd'hui) ───────────────
// Une case = { id, tone, variants, values, push? }. `push` : invite à s'entraîner davantage (retiré
// quand la personne doit se reposer : lib/restSignal.js).

const monthlySlots = ({ stats, now }) => {
  const counts = stats.monthlyCounts || [];
  if (counts.length !== 6 || sum(counts) <= 0) return [];
  const total = sum(counts);
  const cur = counts[5];
  const prev = counts[4];
  const prev2 = counts[3];
  const avg = Math.round(total / 6); // le « MOY. » affiché dans l'en-tête de la carte
  const day = now.getDate();
  const left = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - day;
  const monthAt = (i) => (now.getMonth() - (5 - i) + 24) % 12;
  const curName = MONTHS[monthAt(5)];
  const best = argMax(counts);
  const bestBefore = Math.max(...counts.slice(0, 5));
  const active = counts.filter((c) => c > 0).length;
  const positive = counts.map((c, i) => (c > 0 ? i : -1)).filter((i) => i >= 0);
  const low = positive.reduce((b, i) => (counts[i] < counts[b] ? i : b), positive[0]);

  // Des phrases COURTES (retour du 10/12) : une idée, quelques mots.
  return [
    cur > 0 && avg > 0 && cur >= avg * 1.1 && cur - avg >= 2
      ? { id: 'aboveAvg', tone: 'plus', variants: ['{M} dépasse déjà ta moyenne : {c} contre {a}.', 'Déjà {c} séances en {m}, ta moyenne est de {a}.'], values: { m: curName, M: cap(curName), c: cur, a: avg } }
      : null,
    best === 5 && cur > 0 && cur > bestBefore
      ? { id: 'bestMonth', tone: 'plus', variants: ['{M} est déjà ton meilleur mois : {c} séances.'], values: { M: cap(curName), c: cur } }
      : best !== 5 && counts[best] >= 5
        ? { id: 'bestMonth', tone: 'plus', variants: ['{M} reste ton mois record : {k} séances.'], values: { M: cap(MONTHS[monthAt(best)]), k: counts[best] } }
        : null,
    active === 6
      ? { id: 'steady', tone: 'plus', variants: ['Des séances chacun des 6 derniers mois.'], values: {} }
      : active >= 4
        ? { id: 'steady', tone: 'plus', variants: ['Des séances dans {a} des 6 derniers mois.'], values: { a: active } }
        : null,
    avg >= 2
      ? { id: 'perWeek', tone: 'plus', variants: ['Environ {w} séances par semaine en moyenne.'], values: { w: Math.max(1, Math.round(avg / 4.3)) } }
      : null,
    prev > 0 && prev2 > 0 && prev >= prev2 * 1.2 && prev - prev2 >= 3
      ? { id: 'prevGrowth', tone: 'plus', variants: ['{P} a dépassé {Q} : {p} séances contre {q}.'], values: { P: cap(MONTHS[monthAt(4)]), Q: MONTHS[monthAt(3)], p: prev, q: prev2 } }
      : null,
    total >= 10
      ? { id: 'total6', tone: 'plus', variants: ['En 6 mois : {t} séances.'], values: { t: total } }
      : null,
    avg > 0 && counts[best] >= avg * 1.5
      ? { id: 'bestVsAvg', tone: 'plus', variants: ['Ton meilleur mois vaut {x} fois ta moyenne.'], values: { x: (counts[best] / avg).toFixed(1).replace('.', ',') } }
      : null,
    counts[2] > 0 && counts[2] < counts[3] && counts[3] < counts[4]
      ? { id: 'threeUp', tone: 'plus', variants: ['Trois mois de hausse d’affilée jusqu’en {P}.'], values: { P: MONTHS[monthAt(4)] } }
      : null,
    total >= 20 && sum(counts.slice(3)) / total >= 0.5
      ? { id: 'recentHeavy', tone: 'plus', variants: ['Les 3 derniers mois pèsent {p} % de tes séances.'], values: { p: pct(sum(counts.slice(3)), total) } }
      : null,
    // Les constats « − » : honnêtes, jamais durs. Ceux qui invitent à s'entraîner davantage portent
    // `push` et sont retirés quand la personne doit se reposer.
    total >= 20 && counts[best] / total >= 0.55
      ? { id: 'oneMonthHeavy', tone: 'minus', variants: ['{M} pèse {p} % de tes 6 derniers mois.'], values: { M: cap(MONTHS[monthAt(best)]), p: pct(counts[best], total) } }
      : null,
    prev > 0 && prev2 > 0 && prev <= prev2 * 0.8 && prev2 - prev >= 3
      ? { id: 'prevDrop', tone: 'minus', variants: ['{P} a reculé : {p} séances contre {q}.'], values: { P: cap(MONTHS[monthAt(4)]), p: prev, q: prev2 } }
      : null,
    active >= 3 && positive.length > 1 && low !== 5
      ? { id: 'lowMonth', tone: 'minus', variants: ['Ton mois le plus calme : {m}, {k} séances.'], values: { m: MONTHS[monthAt(low)], k: counts[low] } }
      : null,
    best !== 5 && cur > 0 && cur < counts[best] * 0.6
      ? { id: 'curVsBest', tone: 'minus', variants: ['{M} est à {p} % de ton meilleur mois.'], values: { M: cap(curName), p: pct(cur, counts[best]) } }
      : null,
    day >= 15 && left > 0 && avg > 0 && cur <= avg * 0.8
      ? { id: 'belowAvg', tone: 'minus', push: true, variants: ['Sous ta moyenne ce mois-ci : {c} contre {a}.'], values: { c: cur, a: avg } }
      : null,
    day >= 20 && left > 0 && prev >= 5 && cur > 0 && cur < prev * 0.7
      ? { id: 'behindPrev', tone: 'minus', push: true, variants: ['{M} reste derrière {q} : {c} contre {p}.'], values: { M: cap(curName), q: MONTHS[monthAt(4)], c: cur, p: prev } }
      : null,
    cur === 0 && day >= 3 && sum(counts.slice(0, 5)) > 0
      ? { id: 'emptyMonth', tone: 'minus', push: true, variants: ['Pas encore de séance en {m}.'], values: { m: curName } }
      : null,
    active >= 2 && active <= 4
      ? { id: 'quietMonths', tone: 'minus', push: true, variants: ['{z} sans séance sur les 6 derniers mois.'], values: { z: `${6 - active} mois` } }
      : null,

    // ── Encore des constats (demande du 10/12 : « tous les possibles »), sans dépendre du jour du mois.
    positive.length >= 2
      ? { id: 'secondBest', tone: 'plus', variants: ['Ton deuxième meilleur mois : {m}, {k} séances.'], values: { m: MONTHS[monthAt([...positive].sort((a, b) => counts[b] - counts[a])[1])], k: counts[[...positive].sort((a, b) => counts[b] - counts[a])[1]] } }
      : null,
    prev > 0 && cur + prev > 0
      ? { id: 'lastTwo', tone: 'plus', variants: ['{n} séances sur les 2 derniers mois.'], values: { n: cur + prev } }
      : null,
    prev > 0 && cur > prev
      ? { id: 'curBeatsPrev', tone: 'plus', variants: ['{M} dépasse déjà {Q} : {c} contre {p}.'], values: { M: cap(curName), Q: MONTHS[monthAt(4)], c: cur, p: prev } }
      : null,
    sum(counts.slice(0, 5)) > 0
      ? { id: 'avgBefore', tone: 'plus', variants: ['Avant {m}, tu faisais {a} séances par mois.'], values: { m: curName, a: Math.round(sum(counts.slice(0, 5)) / 5) } }
      : null,
    sum(counts.slice(0, 3)) > 0 && sum(counts.slice(3)) >= sum(counts.slice(0, 3)) * 1.5
      ? { id: 'halfGrowth', tone: 'plus', variants: ['Les 3 derniers mois valent {x} fois les 3 précédents.'], values: { x: (sum(counts.slice(3)) / sum(counts.slice(0, 3))).toFixed(1).replace('.', ',') } }
      : null,
    counts.filter((c) => avg > 0 && c >= avg).length >= 3
      ? { id: 'monthsAbove', tone: 'plus', variants: ['{k} mois sur 6 au-dessus de ta moyenne.'], values: { k: counts.filter((c) => c >= avg).length } }
      : counts.filter((c) => avg > 0 && c >= avg).length <= 1 && total >= 20
        ? { id: 'monthsAbove', tone: 'minus', variants: ['Un seul mois dépasse ta moyenne de {a}.'], values: { a: avg } }
        : null,
    prev > 0
      ? { id: 'prevPerWeek', tone: 'plus', variants: ['{M} : environ {w} séances par semaine.'], values: { M: cap(MONTHS[monthAt(4)]), w: Math.max(1, Math.round(prev / 4.3)) } }
      : null,
    (stats.sessionCount || 0) >= 20
      ? { id: 'sinceStartM', tone: 'plus', variants: ['{n} séances depuis le début.'], values: { n: stats.sessionCount } }
      : null,
    (stats.totalSeconds || 0) >= 3600
      ? { id: 'timeTotalM', tone: 'plus', variants: ['{d} d’entraînement au total.'], values: { d: durationWords(stats.totalSeconds) } }
      : null,
    positive.length >= 3 && Math.max(...positive.map((i) => counts[i])) <= Math.min(...positive.map((i) => counts[i])) * 1.5
      ? { id: 'evenMonths', tone: 'plus', variants: ['Des mois qui se ressemblent : belle régularité.'], values: {} }
      : positive.length >= 3 && Math.max(...positive.map((i) => counts[i])) >= Math.min(...positive.map((i) => counts[i])) * 5
        ? { id: 'bigGaps', tone: 'minus', variants: ['Gros écarts d’un mois à l’autre.'], values: {} }
        : null,
    cur === 0 && counts[4] > 0
      ? { id: 'freshMonth', tone: 'nudge', variants: ['{M} vient de commencer : {Q} a fini à {p}.'], values: { M: cap(curName), Q: MONTHS[monthAt(4)], p: prev } }
      : null,
    counts[0] > 0 && counts[5] > counts[0] * 3
      ? { id: 'sixMonthGrowth', tone: 'plus', variants: ['Depuis {m}, tes séances ont été multipliées par {x}.'], values: { m: MONTHS[monthAt(0)], x: Math.round(counts[5] / counts[0]) } }
      : null,
    cur > 0 && cur < counts[best] * 0.6 && best !== 5
      ? { id: 'roomLeft', tone: 'minus', push: true, variants: ['{M} peut encore monter : ton record est à {k}.'], values: { M: cap(curName), k: counts[best] } }
      : null,

    // ── Troisième lot (« ajoute plus de tous »).
    counts[best] >= 5
      ? { id: 'recordDate', tone: 'plus', variants: ['Ton record de {k} séances date de {m}.'], values: { k: counts[best], m: MONTHS[monthAt(best)] } }
      : null,
    counts[4] >= avg && counts[3] >= avg && avg > 0
      ? { id: 'twoAbove', tone: 'plus', variants: ['Deux mois d’affilée au-dessus de ta moyenne.'], values: {} }
      : null,
    counts[3] > 0 && counts[4] > 0 && counts[5] > 0
      ? { id: 'threeRow', tone: 'plus', variants: ['Trois mois de suite avec des séances.'], values: {} }
      : null,
    counts[3] > 0 && counts[4] >= counts[3] * 2
      ? { id: 'doubled', tone: 'plus', variants: ['{P} a doublé par rapport à {Q}.'], values: { P: cap(MONTHS[monthAt(4)]), Q: MONTHS[monthAt(3)] } }
      : null,
    total >= 20 && pct(prev, total) >= 25
      ? { id: 'prevShare', tone: 'plus', variants: ['{P} pèse {p} % de tes 6 derniers mois.'], values: { P: cap(MONTHS[monthAt(4)]), p: pct(prev, total) } }
      : null,
    avg > 0
      ? { id: 'avgOnlyM', tone: 'plus', variants: ['Ta moyenne mensuelle : {a} séances.'], values: { a: avg } }
      : null,
    avg >= 2
      ? { id: 'everyXDays', tone: 'plus', variants: ['En moyenne, une séance tous les {x} jours.'], values: { x: (30 / avg).toFixed(1).replace('.', ',') } }
      : null,
    total >= 26
      ? { id: 'perWeekSix', tone: 'plus', variants: ['{x} séances par semaine sur 6 mois.'], values: { x: (total / 26).toFixed(1).replace('.', ',') } }
      : null,
    counts[0] > 0
      ? { id: 'activeSince', tone: 'plus', variants: ['Déjà actif en {m} : {k} séances.'], values: { m: MONTHS[monthAt(0)], k: counts[0] } }
      : null,
    prev > 0 && prev < avg * 0.6
      ? { id: 'prevBelow', tone: 'minus', variants: ['{P} était sous ta moyenne : {p} contre {a}.'], values: { P: cap(MONTHS[monthAt(4)]), p: prev, a: avg } }
      : null,
    best <= 1 && counts[best] >= 5 && prev < counts[best] * 0.5
      ? { id: 'peakPast', tone: 'minus', variants: ['Ton pic date de {m} : depuis, c’est plus calme.'], values: { m: MONTHS[monthAt(best)] } }
      : null,
    avg > 0 && avg <= counts[best] * 0.4
      ? { id: 'avgFarFromBest', tone: 'minus', variants: ['Ta moyenne ({a}) reste loin de ton record ({k}).'], values: { a: avg, k: counts[best] } }
      : null,
    avg > 0 && counts[4] < avg && counts[3] < avg
      ? { id: 'twoBelow', tone: 'minus', variants: ['Deux mois sous ta moyenne d’affilée.'], values: {} }
      : null,
    total > 0 && total < 30
      ? { id: 'fewSessions', tone: 'nudge', push: true, variants: ['Peu de séances sur 6 mois : le graphique se remplira.'], values: {} }
      : null,
  ];
};

const rhythmSlots = ({ stats }) => {
  const counts = stats.rhythm?.weekdayCounts || [];
  const total = sum(counts);
  if (counts.length !== 7 || total < 5) return [];
  const order = counts.map((c, i) => i).sort((a, b) => counts[b] - counts[a] || a - b);
  const [d1, d2] = [order[0], order[1]].sort((a, b) => a - b);
  const topShare = pct(counts[d1] + counts[d2], total);
  const weekend = pct(counts[5] + counts[6], total);
  const fav = stats.rhythm?.favoriteWeekday;
  const quiet = order[6];
  const avgSec = stats.rhythm?.avgSeconds || 0;
  const longest = stats.rhythm?.longestSeconds || 0;
  const bestStreak = stats.bestStreak || 0;
  const emptyDays = counts.map((c, i) => (c === 0 ? WEEKDAYS[i] : null)).filter(Boolean);
  const D = `${cap(WEEKDAYS[d1])} et ${WEEKDAYS[d2]}`;

  return [
    needsRest(stats)
      ? { id: 'rest', tone: 'nudge', variants: ['Tu t’es entraîné {k} jours sur 7 : pense au repos.', '{k} jours sur 7 : le repos fait partie du progrès.'], values: { k: restDayCount(stats) } }
      : null,
    // 5 jours sur 7 (son propre rythme) : pas de repos forcé, mais un rappel doux du vendredi au lundi.
    restDayCount(stats) === 5
      ? { id: 'restSoft', tone: 'nudge', variants: ['Tu t’es entraîné 5 jours sur 7 : garde tes 2 jours de repos.', '5 jours sur 7 : tes jours de repos font partie du plan.'], values: {} }
      : null,
    topShare >= 50
      ? { id: 'concentrated', tone: 'plus', variants: ['{D} pèsent {p} % de tes séances.'], values: { D, p: topShare } }
      : null,
    total >= 14 && pct(counts[order[0]], total) <= 25
      ? { id: 'spread', tone: 'plus', variants: ['Tes séances sont bien réparties sur la semaine.'], values: {} }
      : null,
    Number.isInteger(fav) && fav >= 0 && fav < 7
      ? { id: 'favoriteDay', tone: 'plus', variants: ['Le {j} est ton jour fort : {n} séances.'], values: { j: WEEKDAYS[fav], n: counts[fav] } }
      : null,
    total >= 14 && order[1] !== order[0]
      ? { id: 'secondDay', tone: 'plus', variants: ['Ton deuxième jour fort : le {j}.'], values: { j: WEEKDAYS[order[1]] } }
      : null,
    weekend >= 35
      ? { id: 'weekend', tone: 'plus', variants: ['Le week-end pèse {p} % de tes séances.'], values: { p: weekend } }
      : weekend <= 10 && total >= 14
        ? { id: 'weekdaysOnly', tone: 'plus', variants: ['Tu t’entraînes surtout en semaine.'], values: {} }
        : null,
    total >= 14
      ? { id: 'weekdayShare', tone: 'plus', variants: ['{p} % de tes séances ont lieu en semaine.'], values: { p: 100 - weekend } }
      : null,
    avgSec > 0 && longest >= avgSec
      ? { id: 'durations', tone: 'plus', variants: ['{d} en moyenne, {l} pour la plus longue.'], values: { d: durationWords(avgSec), l: durationWords(longest) } }
      : null,
    avgSec > 0
      ? { id: 'avgOnly', tone: 'plus', variants: ['Une séance dure {d} en moyenne.'], values: { d: durationWords(avgSec) } }
      : null,
    bestStreak >= 3
      ? { id: 'recordStreak', tone: 'plus', variants: ['Ton record de série : {s} jours.'], values: { s: bestStreak } }
      : null,
    total >= 14 && pct(counts[2] + counts[3] + counts[4], total) >= 55
      ? { id: 'midweek', tone: 'plus', variants: ['Mercredi, jeudi, vendredi : {p} % de tes séances.'], values: { p: pct(counts[2] + counts[3] + counts[4], total) } }
      : null,
    total >= 14 && counts.every((c) => c > 0)
      ? { id: 'allDays', tone: 'plus', variants: ['Chaque jour de la semaine a déjà vu une séance.'], values: {} }
      : null,
    // Les constats « − » : honnêtes, jamais durs ; ceux qui invitent à s'entraîner davantage portent `push`.
    total >= 14 && counts[quiet] < counts[order[0]]
      ? { id: 'quietDay', tone: 'minus', variants: ['Le {j} est ton jour le plus discret : {n} séances.'], values: { j: WEEKDAYS[quiet], n: counts[quiet] } }
      : null,
    total >= 14 && counts[quiet] < counts[order[0]]
      ? { id: 'quietShare', tone: 'minus', variants: ['Le {j} ne pèse que {p} % de tes séances.'], values: { j: WEEKDAYS[quiet], p: pct(counts[quiet], total) } }
      : null,
    total >= 14 && weekend < 20 && weekend > 10
      ? { id: 'weekendLow', tone: 'minus', variants: ['Le week-end ne pèse que {p} % de tes séances.'], values: { p: weekend } }
      : null,
    total >= 14 && pct(counts[0] + counts[1], total) <= 15
      ? { id: 'slowStart', tone: 'minus', variants: ['Lundi et mardi : seulement {p} % de tes séances.'], values: { p: pct(counts[0] + counts[1], total) } }
      : null,
    total >= 14 && topShare >= 60
      ? { id: 'unbalanced', tone: 'minus', push: true, variants: ['{D} pèsent {p} % : les autres jours sont presque vides.'], values: { D, p: topShare } }
      : null,
    total >= 14 && emptyDays.length > 0
      ? {
          id: 'emptyDays',
          tone: 'minus',
          push: true,
          variants: emptyDays.length === 1 ? ['Aucune séance le {j}.'] : ['{k} jours sans séance : {j}.'],
          values: { k: emptyDays.length, j: emptyDays.join(', ') },
        }
      : null,
    total >= 14 && avgSec > 0 && avgSec < 600
      ? { id: 'shortAvg', tone: 'minus', push: true, variants: ['Séances courtes : {d} en moyenne.'], values: { d: durationWords(avgSec) } }
      : null,
    bestStreak >= 5 && (stats.streak || 0) < bestStreak * 0.5
      ? { id: 'streakGap', tone: 'minus', push: true, variants: ['Ton record : {s} jours. Série actuelle : {c}.'], values: { s: bestStreak, c: stats.streak || 0 } }
      : null,

    // ── Encore des constats (demande du 10/12 : « tous les possibles ») : tous courts, tous tirés des chiffres.
    total >= 14
      ? { id: 'topDayCount', tone: 'plus', variants: ['Le {j} compte {n} séances à lui seul.'], values: { j: WEEKDAYS[order[0]], n: counts[order[0]] } }
      : null,
    total >= 14
      ? { id: 'podium', tone: 'plus', variants: ['Ton podium : {a}, {b}, {c}.'], values: { a: WEEKDAYS[order[0]], b: WEEKDAYS[order[1]], c: WEEKDAYS[order[2]] } }
      : null,
    total >= 14
      ? { id: 'top3Share', tone: 'plus', variants: ['Trois jours font {p} % de tes séances.'], values: { p: pct(counts[order[0]] + counts[order[1]] + counts[order[2]], total) } }
      : null,
    total >= 14 && counts[0] * 7 >= total
      ? { id: 'mondayStart', tone: 'plus', variants: ['Tu démarres bien la semaine : {n} séances le lundi.'], values: { n: counts[0] } }
      : null,
    total >= 14 && counts[6] * 7 >= total
      ? { id: 'sundayActive', tone: 'plus', variants: ['Le dimanche reste actif : {n} séances.'], values: { n: counts[6] } }
      : null,
    total >= 14 && counts[4] * 7 >= total * 1.2
      ? { id: 'fridayPush', tone: 'plus', variants: ['Le vendredi, tu finis la semaine fort : {n} séances.'], values: { n: counts[4] } }
      : null,
    total >= 14
      ? { id: 'avgPerDay', tone: 'plus', variants: ['En moyenne, {x} séances par jour de la semaine.'], values: { x: (total / 7).toFixed(1).replace('.', ',') } }
      : null,
    total >= 14 && counts[quiet] > 0 && counts[order[0]] / counts[quiet] >= 2
      ? { id: 'ratioTopQuiet', tone: 'plus', variants: ['Ton jour fort vaut {x} fois ton jour calme.'], values: { x: (counts[order[0]] / counts[quiet]).toFixed(1).replace('.', ',') } }
      : null,
    longest > 0
      ? { id: 'longestOnly', tone: 'plus', variants: ['Ta plus longue séance : {l}.'], values: { l: durationWords(longest) } }
      : null,
    avgSec > 0 && longest >= avgSec * 3
      ? { id: 'longVsAvg', tone: 'plus', variants: ['Ta plus longue séance vaut {x} fois la moyenne.'], values: { x: (longest / avgSec).toFixed(1).replace('.', ',') } }
      : null,
    bestStreak >= 14
      ? { id: 'streakWeeks', tone: 'plus', variants: ['Ton record : {w} semaines d’affilée.'], values: { w: Math.floor(bestStreak / 7) } }
      : null,
    (stats.streak || 0) >= 3
      ? { id: 'currentStreak', tone: 'plus', variants: ['Série en cours : {c} jours.'], values: { c: stats.streak } }
      : null,
    bestStreak >= 3 && (stats.streak || 0) === bestStreak
      ? { id: 'streakIsRecord', tone: 'plus', variants: ['Ta série actuelle est ton record.'], values: {} }
      : null,
    bestStreak >= 5 && (stats.streak || 0) >= bestStreak * 0.8 && (stats.streak || 0) < bestStreak
      ? { id: 'streakNear', tone: 'plus', push: true, variants: ['Ta série ({c}) approche ton record ({s}).'], values: { c: stats.streak, s: bestStreak } }
      : null,
    (stats.activity?.sessions28 || 0) > 0
      ? { id: 'sessions28', tone: 'plus', variants: ['{n} séances sur les 28 derniers jours.'], values: { n: stats.activity.sessions28 } }
      : null,
    (stats.activity?.sessions28 || 0) >= 4
      ? { id: 'weekly28', tone: 'plus', variants: ['Environ {w} séances par semaine ce dernier mois.'], values: { w: Math.max(1, Math.round(stats.activity.sessions28 / 4)) } }
      : null,
    (stats.activity?.activeDays7 || 0) >= 3
      ? { id: 'activeDays7', tone: 'plus', variants: ['{k} jours actifs sur les 7 derniers.'], values: { k: stats.activity.activeDays7 } }
      : (stats.activity?.activeDays7 || 0) >= 1
        ? { id: 'activeDays7', tone: 'minus', push: true, variants: [stats.activity.activeDays7 === 1 ? 'Un seul jour actif sur les 7 derniers.' : '{k} jours actifs sur les 7 derniers.'], values: { k: stats.activity.activeDays7 } }
        : null,
    stats.activity?.daysSinceLast === 0
      ? { id: 'doneToday', tone: 'plus', variants: ['Tu t’es entraîné aujourd’hui.'], values: {} }
      : stats.activity?.daysSinceLast === 1
        ? { id: 'doneYesterday', tone: 'plus', variants: ['Dernière séance : hier.'], values: {} }
        : (stats.activity?.daysSinceLast || 0) >= 3
          ? { id: 'sinceLast', tone: 'minus', push: true, variants: ['Dernière séance il y a {d} jours.'], values: { d: stats.activity.daysSinceLast } }
          : null,
    total >= 14 && counts[5] * 20 <= total
      ? { id: 'satLow', tone: 'minus', variants: ['Le samedi ne compte que {n} séances.'], values: { n: counts[5] } }
      : null,
    total >= 14 && counts[6] * 20 <= total
      ? { id: 'sunLow', tone: 'minus', variants: ['Le dimanche ne compte que {n} séances.'], values: { n: counts[6] } }
      : null,
    total >= 14 && counts[order[5]] > 0 && counts[order[6]] > 0 && counts[order[5]] * 3 <= counts[order[0]]
      ? { id: 'twoQuiet', tone: 'minus', variants: ['Tes jours calmes : {a} et {b}.'], values: { a: WEEKDAYS[order[6]], b: WEEKDAYS[order[5]] } }
      : null,
    total >= 14 && pct(counts[0] + counts[1] + counts[2], total) <= 25
      ? { id: 'slowWeekStart', tone: 'minus', variants: ['Du lundi au mercredi : {p} % de tes séances.'], values: { p: pct(counts[0] + counts[1] + counts[2], total) } }
      : null,
    total >= 14 && (stats.sessionCount || 0) >= 20
      ? { id: 'sinceStart', tone: 'plus', variants: ['{n} séances depuis le début.'], values: { n: stats.sessionCount } }
      : null,
    (stats.totalSeconds || 0) >= 3600
      ? { id: 'timeTotal', tone: 'plus', variants: ['{d} d’entraînement au total.'], values: { d: durationWords(stats.totalSeconds) } }
      : null,

    // ── Troisième lot (« ajoute plus de tous ») : un constat par jour, des durées, des séries.
    ...(total >= 14
      ? counts.map((n, i) =>
          n * 7 >= total * 1.1
            ? { id: `dayAbove${i}`, tone: 'plus', variants: ['Le {j} dépasse ta moyenne : {n} séances.'], values: { j: WEEKDAYS[i], n } }
            : n > 0 && n * 7 <= total * 0.6
              ? { id: `dayBelow${i}`, tone: 'minus', variants: ['Le {j} reste sous ta moyenne : {n} séances.'], values: { j: WEEKDAYS[i], n } }
              : null,
        )
      : []),
    avgSec >= 1800
      ? { id: 'longSessions', tone: 'plus', variants: ['Des séances longues : {d} en moyenne.'], values: { d: durationWords(avgSec) } }
      : avgSec >= 600
        ? { id: 'goodFormat', tone: 'plus', variants: ['Des séances de {d} en moyenne : un bon format.'], values: { d: durationWords(avgSec) } }
        : null,
    (stats.activity?.activeDays7 || 0) >= 5
      ? { id: 'fullWeek', tone: 'plus', variants: ['Une semaine bien remplie : {k} jours actifs.'], values: { k: stats.activity.activeDays7 } }
      : null,
    (stats.activity?.sessionsToday || 0) > 1
      ? { id: 'twiceToday', tone: 'plus', variants: ['{n} séances aujourd’hui.'], values: { n: stats.activity.sessionsToday } }
      : null,
    total >= 14 && weekend < 30
      ? { id: 'moreWeekdays', tone: 'plus', variants: ['Tu t’entraînes plus en semaine qu’en week-end.'], values: {} }
      : null,
    total >= 14 && pct(counts[2] + counts[3] + counts[4], total) <= 30
      ? { id: 'midweekLow', tone: 'minus', variants: ['Le milieu de semaine reste calme : {p} % de tes séances.'], values: { p: pct(counts[2] + counts[3] + counts[4], total) } }
      : null,
    (stats.streak || 0) >= 7
      ? { id: 'streakWeek', tone: 'plus', variants: ['Une semaine d’affilée au moins : {c} jours.'], values: { c: stats.streak } }
      : null,
    bestStreak >= 30
      ? { id: 'streakMonth', tone: 'plus', variants: ['Plus d’un mois d’affilée : c’est ton record.'], values: {} }
      : null,
    bestStreak >= 5 && (stats.streak || 0) >= 3 && (stats.streak || 0) < bestStreak * 0.8
      ? { id: 'streakHalf', tone: 'nudge', push: true, variants: ['Série en cours : {c} jours, record à {s}.'], values: { c: stats.streak, s: bestStreak } }
      : null,
    total >= 14 && counts[order[0]] > counts[quiet]
      ? { id: 'quietGap', tone: 'nudge', variants: ['{n} séances séparent ton jour fort de ton jour calme.'], values: { n: counts[order[0]] - counts[quiet] } }
      : null,
    total >= 14 && counts.filter((c) => c >= 10).length >= 3
      ? { id: 'daysOver10', tone: 'plus', variants: ['{k} jours de la semaine dépassent 10 séances.'], values: { k: counts.filter((c) => c >= 10).length } }
      : null,
    total >= 50 && counts.filter((c) => c < 10).length >= 1
      ? { id: 'daysUnder10', tone: 'minus', variants: ['{k} jours restent sous les 10 séances.'], values: { k: counts.filter((c) => c < 10).length } }
      : null,
    total >= 14 && counts[order[0]] >= total * 0.3
      ? { id: 'heavyDay', tone: 'minus', variants: ['Le {j} pèse à lui seul {p} % de tes séances.'], values: { j: WEEKDAYS[order[0]], p: pct(counts[order[0]], total) } }
      : null,
    avgSec > 0 && avgSec < 1200
      ? { id: 'shortFormat', tone: 'nudge', variants: ['Des séances courtes ({d}) : faciles à placer dans la journée.'], values: { d: durationWords(avgSec) } }
      : null,
  ];
};

// ─── La bibliothèque de conseils (par graphique) ──────────────────────────────
// `kind` : 'care' (bien-être) ou 'find' (à découvrir dans l'application). Les listes sont rangées en
// alternant les deux genres. `note` : mention discrète sous le texte ; tout conseil de santé porte
// « Conseil général, pas un avis médical ». `push` : encourage à s'entraîner (retiré si repos).
// Pour ajouter un écran : une entrée dans TIPS et une dans CHARTS, rien d'autre.

const TIPS = {
  monthly: [
    { id: 'monthlyDip', kind: 'care', note: MEDICAL_NOTE, text: '**Un mois plus calme n’est pas un recul** : le corps progresse aussi pendant les creux.' },
    { id: 'monthlyTouch', kind: 'find', text: '**Touche une barre** pour lire son chiffre exact et comparer deux mois d’un coup d’œil.' },
    { id: 'monthlySustain', kind: 'care', note: MEDICAL_NOTE, text: '**Un rythme que tu peux tenir** chaque mois vaut mieux qu’un gros mois suivi d’un trou.' },
    { id: 'monthlySeason', kind: 'find', text: '**Le bilan de saison** résume tes trois derniers mois : tu le retrouves à chaque fin de saison.' },
    { id: 'monthlyLight', kind: 'care', note: MEDICAL_NOTE, text: '**Après un mois très chargé**, une semaine plus légère aide à repartir frais.' },
    { id: 'monthlyPlanning', kind: 'find', text: '**Le Planning** t’aide à répartir tes séances sur le mois, jour par jour.' },
  ],
  rhythm: [
    { id: 'rhythmRest', kind: 'care', note: MEDICAL_NOTE, text: '**Après deux jours forts de suite**, un jour plus calme laisse le corps s’adapter.' },
    { id: 'rhythmPlanning', kind: 'find', text: '**Le Planning** te permet de choisir tes jours forts et tes jours calmes.' },
    { id: 'rhythmSleep', kind: 'care', note: MEDICAL_NOTE, text: '**Bien dormir** compte autant que la séance : c’est pendant le repos que le corps progresse.' },
    { id: 'rhythmTiles', kind: 'find', text: '**Les trois cases du haut** se mettent à jour à chaque séance : durée moyenne, plus longue séance et record.' },
    { id: 'rhythmWarm', kind: 'care', note: MEDICAL_NOTE, text: '**Quelques minutes d’échauffement** réduisent le risque de se faire mal, même avant une séance courte.' },
    { id: 'rhythmWeek', kind: 'find', text: '**Ta semaine en barres** se trouve dans le Profil, rubrique Moi : elle montre où tu en es, jour par jour.' },
    { id: 'rhythmShort', kind: 'care', push: true, text: '**Une séance courte** vaut mieux qu’aucune : le plus dur est de commencer.' },
  ],
};

// `slots` : les constats du graphique ; `tipPhase` : 0 ou 1, pour que deux graphiques d'une même page
// n'affichent jamais un conseil la MÊME semaine (un conseil par page et par semaine, au plus).
const CHARTS = {
  monthly: { slots: monthlySlots, tips: TIPS.monthly, tipPhase: 0 },
  rhythm: { slots: rhythmSlots, tips: TIPS.rhythm, tipPhase: 1 },
};

/** Les graphiques qui ont une note (pour les tests et pour savoir quoi brancher). */
export const NOTE_CHART_IDS = Object.keys(CHARTS);

/** Les conseils d'un graphique (tests). */
export const chartTips = (chart) => (CHARTS[chart] ? CHARTS[chart].tips : []);

// Le constat change DEUX FOIS par semaine (le lundi et le jeudi : retour du 10/12, « un peu plus de régularité »),
// les conseils restent hebdomadaires. `period` = numéro de demi-semaine.
const periodOf = (now, wk) => wk * 2 + ((now.getDay() + 6) % 7 >= 3 ? 1 : 0);

// On fait tourner les constats APPLICABLES d'un cran par demi-semaine : stable entre deux changements,
// jamais le même deux fois d'affilée (dès qu'il y en a deux), et chacun revient plus tard.
const pickSlot = (slots, period, salt) => {
  const live = slots.filter(Boolean);
  if (!live.length) return null;
  return live[(period + salt) % live.length];
};

/**
 * La note d'un graphique de l'Analyse avancée.
 * @param {string} chart  'monthly' | 'rhythm'
 * @param {object} stats  computeProfileStats
 * @param {Date}   now
 * @returns {{chart, explain, remark, tip} | null}  null = pas de note pour ce graphique
 */
export const buildChartNote = (chart, stats, now = new Date()) => {
  const def = CHARTS[chart];
  if (!def || !stats || !stats.hasData) return null;
  const note = { chart, explain: EXPLAIN[chart] || '', remark: null, tip: null };
  const seg = insightSegment({ stats, streak: stats.streak || 0 });
  // Les toutes premières séances : on explique le graphique, sans rien comparer.
  if (seg === 'new') return note;

  const rest = needsRest(stats);
  const wk = weekIndex(now);
  const ctx = { stats, now };
  let slots = def.slots(ctx);
  if (rest) slots = slots.map((s) => (s && withoutPush([s]).length ? s : null));

  const period = periodOf(now, wk);
  // Repos d'abord : à 6 jours sur 7 ou plus, le message de repos ouvre la semaine (lundi à mercredi), puis le
  // roulement normal reprend. À 5 jours sur 7, un rappel doux du vendredi au lundi (les jours de repos approchent).
  const dow = (now.getDay() + 6) % 7; // lundi = 0
  const restSlot = rest ? slots.find((s) => s && s.id === 'rest') : null;
  const softSlot = !rest ? slots.find((s) => s && s.id === 'restSoft') : null;
  const remarkSlot = restSlot && dow <= 2
    ? restSlot
    : softSlot && (dow >= 4 || dow === 0)
      ? softSlot
      : pickSlot(slots, period, hashId(chart));
  if (remarkSlot) {
    const text = remarkSlot.variants[(period + hashId(remarkSlot.id)) % remarkSlot.variants.length];
    note.remark = { id: remarkSlot.id, tone: remarkSlot.tone, parts: fill(text, remarkSlot.values) };
  }

  // Un conseil une semaine sur deux, en alternance entre les graphiques ; jamais à ceux qui commencent.
  if ((wk + def.tipPhase) % 2 === 0) {
    const tips = rest ? def.tips.filter((t) => !t.push) : def.tips;
    if (tips.length) {
      const tip = tips[Math.floor((wk + def.tipPhase) / 2) % tips.length];
      note.tip = { id: tip.id, kind: tip.kind, parts: fillTip(tip.text), ...(tip.note ? { note: tip.note } : {}) };
    }
  }
  return note;
};
