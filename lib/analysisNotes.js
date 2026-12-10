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
  const cur = counts[5];
  const prev = counts[4];
  const prev2 = counts[3];
  const avg = Math.round(sum(counts) / 6); // le « MOY. » affiché dans l'en-tête de la carte
  const day = now.getDate();
  const left = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - day;
  const monthAt = (i) => (now.getMonth() - (5 - i) + 24) % 12;
  const curName = MONTHS[monthAt(5)];
  const best = argMax(counts);
  const bestBefore = Math.max(...counts.slice(0, 5));
  const active = counts.filter((c) => c > 0).length;

  return [
    cur > 0 && avg > 0 && cur >= avg * 1.1 && cur - avg >= 2
      ? {
          id: 'aboveAvg',
          tone: 'plus',
          variants: day <= 20
            ? [
                'Le mois n’est pas fini et {m} dépasse déjà ta moyenne : {c} séances contre {a}.',
                'Déjà {c} séances en {m}, au-dessus de ta moyenne de {a}.',
              ]
            : ['{M} est au-dessus de ta moyenne : {c} séances contre {a}.'],
          values: { m: curName, M: cap(curName), c: cur, a: avg },
        }
      : null,
    best === 5 && cur > 0 && cur > bestBefore
      ? { id: 'bestMonth', tone: 'plus', variants: ['{M} est déjà ton meilleur mois sur les 6 derniers : {c} séances.'], values: { M: cap(curName), c: cur } }
      : best !== 5 && counts[best] >= 5
        ? { id: 'bestMonth', tone: 'plus', variants: ['Ton meilleur mois reste {m} : {k} séances.', '{M} reste ton mois record des 6 derniers : {k} séances.'], values: { m: MONTHS[monthAt(best)], M: cap(MONTHS[monthAt(best)]), k: counts[best] } }
        : null,
    active === 6
      ? { id: 'steady', tone: 'plus', variants: ['Tu as des séances dans chacun des 6 derniers mois : belle constance.'], values: {} }
      : active >= 4
        ? { id: 'steady', tone: 'plus', variants: ['Tu as des séances dans {a} des 6 derniers mois.'], values: { a: active } }
        : null,
    avg >= 2
      ? {
          id: 'perWeek',
          tone: 'plus',
          variants: ['Ta moyenne de {a} par mois, c’est environ {w} par semaine.'],
          values: { a: avg, w: Math.max(1, Math.round(avg / 4.3)) },
        }
      : null,
    prev > 0 && prev2 > 0 && prev >= prev2 * 1.2 && prev - prev2 >= 3
      ? {
          id: 'prevGrowth',
          tone: 'plus',
          variants: ['{P} a dépassé {Q} : {p} séances contre {q}.'],
          values: { P: cap(MONTHS[monthAt(4)]), Q: MONTHS[monthAt(3)], p: prev, q: prev2 },
        }
      : null,
    sum(counts) >= 10
      ? { id: 'total6', tone: 'plus', variants: ['En 6 mois, tu as cumulé {t} séances : chaque barre y a sa part.'], values: { t: sum(counts) } }
      : null,
    // Les constats « − » : honnêtes, jamais durs. Ceux qui invitent à s'entraîner davantage portent
    // `push` et sont retirés quand la personne doit se reposer.
    sum(counts) >= 20 && counts[best] / sum(counts) >= 0.55
      ? {
          id: 'oneMonthHeavy',
          tone: 'minus',
          variants: ['{M} concentre {p} % de tes séances des 6 derniers mois : les autres mois restent bien plus calmes.'],
          values: { M: cap(MONTHS[monthAt(best)]), p: pct(counts[best], sum(counts)) },
        }
      : null,
    prev > 0 && prev2 > 0 && prev <= prev2 * 0.8 && prev2 - prev >= 3
      ? {
          id: 'prevDrop',
          tone: 'minus',
          variants: ['{P} a reculé par rapport à {Q} : {p} séances contre {q}. Un creux n’est pas un échec.'],
          values: { P: cap(MONTHS[monthAt(4)]), Q: MONTHS[monthAt(3)], p: prev, q: prev2 },
        }
      : null,
    day >= 15 && left > 0 && avg > 0 && cur <= avg * 0.8
      ? {
          id: 'belowAvg',
          tone: 'minus',
          push: true,
          variants: ['Ce mois-ci est un peu sous ta moyenne ({c} contre {a}) : il reste {l} jours pour la rejoindre.'],
          values: { c: cur, a: avg, l: left },
        }
      : null,
    day >= 20 && left > 0 && prev >= 5 && cur > 0 && cur < prev * 0.7
      ? {
          id: 'behindPrev',
          tone: 'minus',
          push: true,
          variants: ['À ce stade, {m} ({c}) reste derrière {q} ({p}) : il reste {l} jours.'],
          values: { m: curName, q: MONTHS[monthAt(4)], c: cur, p: prev, l: left },
        }
      : null,
    cur === 0 && day >= 3 && sum(counts.slice(0, 5)) > 0
      ? { id: 'emptyMonth', tone: 'minus', push: true, variants: ['Pas encore de séance en {m} : une seule suffit pour lancer le mois.'], values: { m: curName } }
      : null,
    active >= 2 && active <= 4
      ? { id: 'quietMonths', tone: 'minus', push: true, variants: ['Sur les 6 derniers mois, {z} sans séance : la constance se construit mois après mois.'], values: { z: `${6 - active} mois` } }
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

  return [
    needsRest(stats)
      ? {
          id: 'rest',
          tone: 'nudge',
          variants: [
            'Tu t’es entraîné {k} jours sur les 7 derniers : pense à laisser un jour de repos.',
            '{k} jours d’entraînement sur 7 : le repos fait aussi partie du progrès.',
          ],
          values: { k: restDayCount(stats) },
        }
      : null,
    topShare >= 50
      ? {
          id: 'concentrated',
          tone: 'plus',
          variants: ['{D} concentrent {p} % de tes séances : ce sont tes jours forts.', '{p} % de tes séances tiennent sur deux jours : {D}.'],
          values: { D: `${cap(WEEKDAYS[d1])} et ${WEEKDAYS[d2]}`, p: topShare },
        }
      : null,
    total >= 14 && pct(counts[order[0]], total) <= 25
      ? {
          id: 'spread',
          tone: 'plus',
          variants: ['Tes séances sont bien réparties : ton jour le plus actif ne pèse que {p} % du total.'],
          values: { p: pct(counts[order[0]], total) },
        }
      : null,
    Number.isInteger(fav) && fav >= 0 && fav < 7
      ? {
          id: 'favoriteDay',
          tone: 'plus',
          variants: ['Le {j}, c’est ton jour fort : {n} séances au total.', 'Tu t’entraînes plus le {j} que n’importe quel autre jour : {n} séances.'],
          values: { j: WEEKDAYS[fav], n: counts[fav] },
        }
      : null,
    weekend >= 35
      ? { id: 'weekend', tone: 'plus', variants: ['Le week-end pèse {p} % de tes séances : tu en profites pour t’entraîner.'], values: { p: weekend } }
      : weekend <= 10 && total >= 14
        ? { id: 'weekdaysOnly', tone: 'plus', variants: ['Tu t’entraînes surtout en semaine : le week-end ne compte que {p} % de tes séances.'], values: { p: weekend } }
        : null,
    avgSec > 0 && longest >= avgSec
      ? {
          id: 'durations',
          tone: 'plus',
          variants: ['Tes cases du haut le disent : {d} en moyenne par séance, {l} pour la plus longue.'],
          values: { d: durationWords(avgSec), l: durationWords(longest) },
        }
      : null,
    bestStreak >= 3
      ? { id: 'recordStreak', tone: 'plus', variants: ['Ton record de série est de {s} jours : tu sais tenir dans la durée.'], values: { s: bestStreak } }
      : null,
    total >= 14 && counts[quiet] < counts[order[0]]
      ? { id: 'quietDay', tone: 'minus', variants: ['Le {j} est ton jour le plus discret : {n} séances au total.'], values: { j: WEEKDAYS[quiet], n: counts[quiet] } }
      : null,
    total >= 14 && pct(counts[2] + counts[3] + counts[4], total) >= 55
      ? {
          id: 'midweek',
          tone: 'plus',
          variants: ['Mercredi, jeudi et vendredi réunis pèsent {p} % de tes séances : ton milieu de semaine est solide.'],
          values: { p: pct(counts[2] + counts[3] + counts[4], total) },
        }
      : null,
    total >= 14 && counts.filter((c) => c > 0).length === 7
      ? { id: 'allDays', tone: 'plus', variants: ['Chaque jour de la semaine a déjà vu au moins une de tes séances.'], values: {} }
      : null,
    // Les constats « − » : honnêtes, jamais durs ; ceux qui invitent à s'entraîner davantage portent `push`.
    total >= 14 && topShare >= 60
      ? {
          id: 'unbalanced',
          tone: 'minus',
          push: true,
          variants: ['{D} concentrent {p} % de tes séances : les autres jours restent presque vides.'],
          values: { D: `${cap(WEEKDAYS[d1])} et ${WEEKDAYS[d2]}`, p: topShare },
        }
      : null,
    total >= 14 && counts.some((c) => c === 0)
      ? {
          id: 'emptyDays',
          tone: 'minus',
          push: true,
          variants: counts.filter((c) => c === 0).length === 1
            ? ['Aucune séance le {j} : c’est le seul jour vide de ta semaine.']
            : ['{k} jours de la semaine n’ont encore aucune séance : {j}.'],
          values: { k: counts.filter((c) => c === 0).length, j: counts.map((c, i) => (c === 0 ? WEEKDAYS[i] : null)).filter(Boolean).join(', ') },
        }
      : null,
    total >= 14 && avgSec > 0 && avgSec < 600
      ? {
          id: 'shortAvg',
          tone: 'minus',
          push: true,
          variants: ['Tes séances durent {d} en moyenne : courtes. Une plus longue, de temps en temps, ferait varier.'],
          values: { d: durationWords(avgSec) },
        }
      : null,
    bestStreak >= 5 && (stats.streak || 0) < bestStreak * 0.5
      ? {
          id: 'streakGap',
          tone: 'minus',
          push: true,
          variants: ['Ton record est de {s} jours, ta série actuelle de {c} : tu peux la relancer quand tu veux.'],
          values: { s: bestStreak, c: stats.streak || 0 },
        }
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
  const remarkSlot = pickSlot(slots, period, hashId(chart));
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
