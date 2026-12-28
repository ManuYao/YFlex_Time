// Séance « Maison » (version 23) : les exercices, les séances et les règles.
// Module PUR (aucun import React Native) : testable en Node (test-home-workout.mjs).
//
// Un exercice = une boucle du personnage. `loopMs` = durée d'une boucle, `perLoop` = nombre de
// répétitions montrées dans une boucle (2 quand le personnage fait la gauche puis la droite).
// `kind` : 'reps' (compté) ou 'time' (tenu un temps).
//
// ⚠️ Les listes par niveau sont une PROPOSITION (mission M8 : à régler avec l'utilisateur).

export const HOME_TIMER_ID = 'home';
export const HOME_HISTORY_NAME = 'MAISON';
export const HOME_HISTORY_COLOR = '#388EFF';

export const HOME_REST_SECONDS = 30;
export const HOME_REST_BONUS_SECONDS = 15;
export const HOME_PREPARE_SECONDS = 10;
export const MIN_HOME_SECONDS = 6;
// Même seuil que les chronos (EARLY_QUIT_RATIO, lib/history.js, qui n'est pas importable ici).
export const HOME_EARLY_QUIT_RATIO = 0.15;
// Fond des images du personnage : la page doit avoir exactement cette couleur.
export const HOME_PAGE = '#0E0E10';

export const ZONES = [
  {
    id: 'haut',
    name: 'Haut du corps',
    color: '#388EFF',
    text: '#8AC4FF',
    muscles: [
      ['Pectoraux', '#388EFF'],
      ['Triceps', '#388EFF'],
      ['Épaules, un peu', '#8FB8F2'],
    ],
  },
  {
    id: 'bas',
    name: 'Bas et cardio',
    color: '#FF8A3D',
    text: '#FFC09A',
    muscles: [
      ['Cuisses', '#FF8A3D'],
      ['Fessiers', '#FF8A3D'],
      ['Mollets, un peu', '#F2B98F'],
    ],
  },
  {
    id: 'abdos',
    name: 'Abdos et gainage',
    color: '#F472B6',
    text: '#FBB6D6',
    muscles: [['Abdos', '#F472B6']],
  },
];

export const LEVELS = [
  { id: 'debutant', name: 'Débutant' },
  { id: 'inter', name: 'Intermédiaire' },
  { id: 'pro', name: 'Pro' },
];

// Groupes du Planning (lib/exercises.js), pour le texte sous le nom et pour l'historique.
export const GROUP_LABELS = {
  pecs: 'Pectoraux · Triceps',
  epaules: 'Épaules · Gainage',
  jambes: 'Cuisses · Fessiers',
  cardio: 'Cardio',
  abdos: 'Abdos',
};

const ex = (zone, group, name, loopMs, extra = {}) => ({
  zone,
  group,
  name,
  loopMs,
  perLoop: 1,
  kind: 'reps',
  ...extra,
});
const TIME = { kind: 'time' };
const BOTH_SIDES = { perLoop: 2 };

// La clé = le nom du fichier du personnage (rendus « <clé>-boucle.mp4 », image « <clé>.webp »).
export const EXERCISES = {
  'pompes-mur': ex('haut', 'pecs', 'Pompes contre un mur', 2400),
  'push-up-genoux': ex('haut', 'pecs', 'Pompes sur les genoux', 1533),
  'pompes-epaules-genoux': ex('haut', 'pecs', 'Pompes shoulder taps sur les genoux', 5433, BOTH_SIDES),
  'push-up': ex('haut', 'pecs', 'Pompes classiques', 1533),
  'pompes-mains-levees': ex('haut', 'pecs', 'Pompes mains levées', 3867),
  'pompes-epaules': ex('haut', 'pecs', 'Pompes shoulder taps', 5433, BOTH_SIDES),
  'pompes-poings': ex('haut', 'pecs', 'Pompes sur les poings', 1533),
  'push-up-diamant': ex('haut', 'pecs', 'Pompes diamant', 1533),
  'pompes-tempo': ex('haut', 'pecs', 'Pompes tempo', 7167, { hint: 'descente en 5 secondes' }),

  'air-squat': ex('bas', 'jambes', 'Squats', 1867),
  fentes: ex('bas', 'jambes', 'Fentes', 4800, BOTH_SIDES),
  'squats-sumo': ex('bas', 'jambes', 'Squat sumo', 1867),
  'jumping-jacks': ex('bas', 'cardio', 'Jumping jacks', 1067, TIME),
  walking: ex('bas', 'cardio', 'Marche rapide sur place', 1033, { ...TIME, warmup: true }),
  'sitting-idle': ex('bas', 'jambes', 'Chaise', 4300, TIME),
  'squats-pulse': ex('bas', 'jambes', 'Squats pulse', 1000),
  'burpees-sans-saut': ex('bas', 'cardio', 'Burpees sans saut', 2833),
  burpee: ex('bas', 'cardio', 'Burpees', 3133),
  mollets: ex('bas', 'jambes', 'Mollets sur pointes', 2000),
  'montees-genoux': ex('bas', 'cardio', 'Montées de genoux', 1200, TIME),

  'plank-genoux': ex('abdos', 'abdos', 'Gainage sur les genoux', 3000, TIME),
  'releve-genoux-plies': ex('abdos', 'abdos', 'Relevés de jambes pliées', 3000),
  'hollow-genoux-plies': ex('abdos', 'abdos', 'Hollow hold genoux pliés', 3000, TIME),
  'bicycle-crunch': ex('abdos', 'abdos', 'Rotations genoux', 1100, BOTH_SIDES),
  chandelles: ex('abdos', 'abdos', 'Chandelles', 2600),
  'battements-de-jambes': ex('abdos', 'abdos', 'Battements de jambes', 1200, TIME),
  'releve-jambes': ex('abdos', 'abdos', 'Relevés jambes tendues', 3400),
  'leg-down-stop': ex('abdos', 'abdos', 'Leg down & stop', 4600),
  'mountain-climbers-coudes': ex('abdos', 'abdos', 'Mountain climbers lents', 3200, BOTH_SIDES),
  'etoile-de-mer': ex('abdos', 'abdos', 'Étoile de mer', 4000, BOTH_SIDES),
  'hollow-hold': ex('abdos', 'abdos', 'Hollow hold', 3000, TIME),
  'gainage-coudes': ex('abdos', 'abdos', 'Gainage sur les coudes', 3000, TIME),
  'hollow-rock': ex('abdos', 'abdos', 'Hollow rock', 2000),
};

// [exercice, répétitions ou secondes]
export const SESSIONS = {
  haut: {
    debutant: [['pompes-mur', 10], ['push-up-genoux', 8], ['pompes-epaules-genoux', 6]],
    inter: [['push-up', 10], ['pompes-epaules', 8], ['pompes-poings', 8], ['pompes-mains-levees', 8]],
    pro: [['push-up-diamant', 10], ['pompes-tempo', 6], ['pompes-mains-levees', 10], ['push-up', 15]],
  },
  bas: {
    debutant: [['walking', 30], ['air-squat', 10], ['mollets', 15], ['fentes', 10], ['squats-sumo', 10], ['jumping-jacks', 20]],
    inter: [['jumping-jacks', 30], ['squats-pulse', 15], ['sitting-idle', 30], ['burpees-sans-saut', 8], ['montees-genoux', 30]],
    pro: [['burpee', 10], ['squats-pulse', 25], ['sitting-idle', 45], ['jumping-jacks', 45], ['montees-genoux', 45]],
  },
  abdos: {
    debutant: [
      ['plank-genoux', 20],
      ['bicycle-crunch', 16],
      ['releve-genoux-plies', 10],
      ['chandelles', 8],
      ['hollow-genoux-plies', 15],
    ],
    inter: [
      ['mountain-climbers-coudes', 16],
      ['etoile-de-mer', 12],
      ['battements-de-jambes', 20],
      ['leg-down-stop', 8],
      ['releve-jambes', 10],
    ],
    pro: [
      ['gainage-coudes', 45],
      ['hollow-rock', 15],
      ['hollow-hold', 30],
      ['mountain-climbers-coudes', 24],
      ['releve-jambes', 15],
    ],
  },
};

export const getZone = (id) => ZONES.find((z) => z.id === id) || ZONES[0];
export const getLevel = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];
export const zoneExerciseCount = (zoneId) =>
  Object.values(EXERCISES).filter((e) => e.zone === zoneId).length;

// Premium : les mêmes exercices dans un autre ordre, qui change tous les 2 jours.
export const VARY_EVERY_DAYS = 2;

// Numéro de la période de 2 jours (elle change à minuit, heure du téléphone).
export const variationTurn = (now = Date.now()) => {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 / VARY_EVERY_DAYS);
};

// La liste tourne d'un cran par période ; un échauffement placé en premier y reste.
const rotate = (items, turn) => {
  const head = items[0]?.warmup ? [items[0]] : [];
  const tail = items.slice(head.length);
  if (tail.length < 2) return items;
  const k = turn % tail.length;
  return [...head, ...tail.slice(k), ...tail.slice(0, k)];
};

// `turn` = variationTurn() pour une personne Premium, rien pour les autres (ordre fixe).
export const buildHomeSession = (zoneId, levelId, { turn } = {}) => {
  const zone = getZone(zoneId);
  const level = getLevel(levelId);
  const base = SESSIONS[zone.id][level.id].map(([id, target]) => ({ id, target, ...EXERCISES[id] }));
  const items = turn == null ? base : rotate(base, turn);
  return { zone, level, items, restSeconds: HOME_REST_SECONDS };
};

// Durée d'une répétition (le chiffre suit le personnage).
export const repMs = (item) => item.loopMs / item.perLoop;

// Durée de travail prévue d'un exercice.
export const workMs = (item) => (item.kind === 'time' ? item.target * 1000 : Math.round(item.target * repMs(item)));

// Répétitions faites après `ms` de travail (0 pour un exercice tenu un temps).
export const repsAt = (item, ms) => {
  if (item.kind === 'time') return 0;
  // La marge d'une milliseconde évite qu'un arrondi garde la dernière répétition en attente.
  return Math.max(0, Math.min(item.target, Math.floor((ms + 1) / repMs(item))));
};

export const secondsLeft = (totalMs, ms) => Math.max(0, Math.ceil((totalMs - ms) / 1000));

export const targetLabel = (item) => (item.kind === 'time' ? `${item.target} s` : `${item.target} fois`);

export const estimateHomeSeconds = (session) => {
  const work = session.items.reduce((sum, item) => sum + workMs(item), 0);
  const rest = session.restSeconds * 1000 * Math.max(0, session.items.length - 1);
  return Math.round((work + rest) / 1000);
};

/**
 * L'entrée d'historique d'une séance Maison, ou null si elle ne compte pas.
 * @param {object} p
 * @param {object} p.session  buildHomeSession()
 * @param {Array}  p.done     [{ group, ms, reps, complete }] : chaque exercice entamé
 * @param {number} p.restMs   repos réellement pris
 * @param {number} p.now      ms, fin de la séance
 */
export const buildHomeEntry = ({ session, done, restMs = 0, now = Date.now() }) => {
  const worked = Array.isArray(done) ? done.filter((d) => d && d.ms > 0) : [];
  if (!session || !worked.length) return null;
  const workTotal = Math.round(worked.reduce((sum, d) => sum + d.ms, 0) / 1000);
  const restTotal = Math.round(Math.max(0, restMs) / 1000);
  const durationSeconds = workTotal + restTotal;
  if (durationSeconds < MIN_HOME_SECONDS) return null;
  const muscle = {};
  for (const d of worked) {
    const group = d.group || '_';
    const cur = muscle[group] || [0, 0];
    muscle[group] = [cur[0] + 1, cur[1] + Math.round(d.ms / 1000)];
  }
  const early = durationSeconds < estimateHomeSeconds(session) * HOME_EARLY_QUIT_RATIO;
  return {
    id: String(now),
    timerId: HOME_TIMER_ID,
    name: HOME_HISTORY_NAME,
    color: HOME_HISTORY_COLOR,
    intensity: `${session.zone.name} · ${session.level.name}`,
    durationSeconds,
    completedRounds: worked.filter((d) => d.complete).length,
    totalRounds: session.items.length,
    workTotal,
    restTotal,
    muscle,
    reps: worked.reduce((sum, d) => sum + (d.reps || 0), 0),
    homeZone: session.zone.id,
    homeLevel: session.level.id,
    date: new Date(now).toISOString(),
    ...(early ? { pendingDelete: true } : {}),
  };
};

export const isHomeSession = (s) => s?.timerId === HOME_TIMER_ID;
