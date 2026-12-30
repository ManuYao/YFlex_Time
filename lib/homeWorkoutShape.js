// Séance « Maison » (version 23) : les exercices, les zones et les règles (maquette M16 du 29/12/2026).
// Module PUR (aucun import React Native) : testable en Node (test-home-workout.mjs).
//
// Un exercice = une boucle du personnage. `loopMs` = durée d'une boucle, `perLoop` = nombre de
// répétitions montrées dans une boucle (2 quand le personnage fait la gauche puis la droite).
// `kind` : 'reps' (compté) ou 'time' (tenu un temps).
// La zone d'un exercice est aussi le groupe musculaire noté dans l'historique (lib/exercises.js).
//
// ⚠️ Les listes par zone et par niveau sont une PROPOSITION (mission M8 : à régler avec l'utilisateur).

import { formatSpan, formatSpanTight } from './formatters.js';

export const HOME_TIMER_ID = 'home';
export const HOME_HISTORY_NAME = 'MAISON';
export const HOME_HISTORY_COLOR = '#388EFF';

export const HOME_REST_SECONDS = 30; // entre deux exercices (tournées) ou deux séries
export const HOME_LONG_REST_SECONDS = 60; // entre deux tours, ou avant l'exercice suivant
export const HOME_REST_BONUS_SECONDS = 15;
export const HOME_PREPARE_SECONDS = 10;
export const HOME_MAX_ZONES = 2;
// Exercices dans une séance : 3 avec une zone, 2 par zone avec deux ; avec Premium, jusqu'à 6.
export const HOME_MAX_EXERCISES = 6;
export const HOME_MIN_TURNS = 3;
export const HOME_MAX_TURNS = 6;
export const MIN_HOME_SECONDS = 6;
// Même seuil que les chronos (EARLY_QUIT_RATIO, lib/history.js, qui n'est pas importable ici).
export const HOME_EARLY_QUIT_RATIO = 0.15;
// Fond des images du personnage : la page doit avoir exactement cette couleur.
export const HOME_PAGE = '#0E0E10';

// `body` = les muscles du corps cliquable allumés par la zone (le cardio n'en a pas : c'est un bouton).
export const ZONES = [
  { id: 'pecs', name: 'Pecs, triceps', short: 'Pecs', color: '#388EFF', text: '#8AC4FF', body: ['pecs'] },
  { id: 'epaules', name: 'Épaules', short: 'Épaules', color: '#A78BFA', text: '#CDBDFF', body: ['epaules'] },
  { id: 'jambes', name: 'Jambes', short: 'Jambes', color: '#FF8A3D', text: '#FFC09A', body: ['jambes'] },
  { id: 'abdos', name: 'Abdos', short: 'Abdos', color: '#F472B6', text: '#FBB6D6', body: ['abdos'] },
  { id: 'cardio', name: 'Silhouette', short: 'Silhouette', color: '#22D3EE', text: '#94E7F5', body: [] },
];

// Couleurs du corps au repos : un muscle qu'on peut choisir, et le dos (aucun exercice sans matériel).
export const HOME_BODY_IDLE = '#3A3A48';
export const HOME_BODY_OFF = '#1B1B22';

export const LEVELS = [
  { id: 'debutant', name: 'Débutant' },
  { id: 'inter', name: 'Intermédiaire' },
  { id: 'pro', name: 'Pro' },
];
// Niveau déjà choisi à l'ouverture de Maison (demande du 29/12/2026) : beaucoup touchent « Voir la
// séance » sans regarder les niveaux, et restaient tous en débutant.
export const DEFAULT_LEVEL = 'inter';

export const FORMATS = [
  { id: 'tours', name: 'En tournées' },
  { id: 'series', name: 'En séries' },
];

const ex = (zone, name, loopMs, extra = {}) => ({
  zone,
  name,
  loopMs,
  perLoop: 1,
  kind: 'reps',
  ...extra,
});
const TIME = { kind: 'time' };
const BOTH_SIDES = { perLoop: 2 };
// Demande une box (ou un canapé) : on peut le choisir, l'application ne le propose jamais d'elle-même.
const BOX = { gear: 'box' };

// La clé = le nom du fichier du personnage (rendus « <clé>-boucle.mp4 », image « <clé>.webp »).
export const EXERCISES = {
  'pompes-mur': ex('pecs', 'Pompes contre un mur', 2400),
  'push-up-genoux': ex('pecs', 'Pompes sur les genoux', 1533),
  'pompes-epaules-genoux': ex('pecs', 'Pompes shoulder taps sur les genoux', 5433, BOTH_SIDES),
  'push-up': ex('pecs', 'Pompes classiques', 1533),
  'pompes-mains-levees': ex('pecs', 'Pompes mains levées', 3867),
  'pompes-epaules': ex('pecs', 'Pompes shoulder taps', 5433, BOTH_SIDES),
  'pompes-poings': ex('pecs', 'Pompes sur les poings', 1533),
  'push-up-diamant': ex('pecs', 'Pompes diamant', 1533),
  'pompes-tempo': ex('pecs', 'Pompes tempo', 7167, { hint: 'descente en 5 secondes' }),
  'pompes-larges': ex('pecs', 'Pompes larges', 1533),
  'pompes-spiderman': ex('pecs', 'Pompes spiderman', 3067, BOTH_SIDES),
  'pompes-inclinees': ex('pecs', 'Pompes inclinées', 1533, { ...BOX, hint: 'mains sur une box' }),
  'pompes-declinees': ex('pecs', 'Pompes déclinées', 1533, { ...BOX, hint: 'pieds sur une box' }),

  'cercles-bras': ex('epaules', 'Cercles de bras', 2400, { ...TIME, warmup: true }),
  boxe: ex('epaules', 'Boxe', 2000, TIME),
  'pike-genoux-plies': ex('epaules', 'Pompes pike genoux pliés', 3000),
  'plank-epaules-genoux': ex('epaules', 'Shoulder taps sur les genoux', 3000, BOTH_SIDES),
  oiseau: ex('epaules', 'Oiseau allongé', 3000),
  'plank-bras-genoux': ex('epaules', 'Gainage genoux, lever un bras', 4800, BOTH_SIDES),
  'plank-rotation-genoux': ex('epaules', 'Gainage en rotation, genoux', 6000, { ...BOTH_SIDES, hint: 'bras vers le haut' }),
  'plank-epaules': ex('epaules', 'Shoulder taps', 3000, BOTH_SIDES),
  'plank-bras': ex('epaules', 'Gainage, lever un bras', 4800, BOTH_SIDES),
  'plank-rotation': ex('epaules', 'Gainage en rotation', 6000, { ...BOTH_SIDES, hint: 'bras vers le haut' }),
  pike: ex('epaules', 'Pompes pike', 3000),

  'air-squat': ex('jambes', 'Squats', 1867),
  fentes: ex('jambes', 'Fentes', 4800, BOTH_SIDES),
  'squats-sumo': ex('jambes', 'Squat sumo', 1867),
  'sitting-idle': ex('jambes', 'Chaise', 4300, TIME),
  'squats-pulse': ex('jambes', 'Squats pulse', 1000),
  mollets: ex('jambes', 'Mollets sur pointes', 2000),
  'pont-fessier': ex('jambes', 'Pont fessier', 2800),
  'squat-saute': ex('jambes', 'Squat sauté', 2300),
  'jambe-cote': ex('jambes', 'Jambe sur le côté', 4400, BOTH_SIDES),

  'jumping-jacks': ex('cardio', 'Jumping jacks', 1067, TIME),
  walking: ex('cardio', 'Marche rapide sur place', 1033, { ...TIME, warmup: true }),
  'montees-genoux': ex('cardio', 'Montées de genoux', 1200, TIME),
  'burpees-sans-saut': ex('cardio', 'Burpees sans saut', 3767),
  burpee: ex('cardio', 'Burpees', 3700),
  'talons-fesses': ex('cardio', 'Talons-fesses', 1000, TIME),
  'step-jack': ex('cardio', 'Step jack', 2400, TIME),
  patineur: ex('cardio', 'Patineur', 2600, BOTH_SIDES),
  'mountain-climbers': ex('cardio', 'Mountain climbers', 1100, TIME),
  'planche-jack': ex('cardio', 'Planche jack', 1300, TIME),

  'plank-genoux': ex('abdos', 'Gainage sur les genoux', 3000, TIME),
  'releve-genoux-plies': ex('abdos', 'Relevés de jambes pliées', 3000),
  'hollow-genoux-plies': ex('abdos', 'Hollow hold genoux pliés', 3000, TIME),
  'bicycle-crunch': ex('abdos', 'Rotations genoux', 1100, BOTH_SIDES),
  chandelles: ex('abdos', 'Chandelles', 2600),
  'battements-de-jambes': ex('abdos', 'Battements de jambes', 1200, TIME),
  'releve-jambes': ex('abdos', 'Relevés jambes tendues', 3400),
  'leg-down-stop': ex('abdos', 'Leg down & stop', 4600),
  'mountain-climbers-coudes': ex('abdos', 'Mountain climbers lents', 3200, BOTH_SIDES),
  'etoile-de-mer': ex('abdos', 'Étoile de mer', 4000, BOTH_SIDES),
  'hollow-hold': ex('abdos', 'Hollow hold', 3000, TIME),
  'gainage-coudes': ex('abdos', 'Gainage sur les coudes', 3000, TIME),
  'hollow-rock': ex('abdos', 'Hollow rock', 2000),
  crunch: ex('abdos', 'Crunch', 2400),
  'releve-buste': ex('abdos', 'Relevé de buste', 3400),
  'rotations-assis': ex('abdos', 'Rotations assis', 2400, BOTH_SIDES),
  'touche-talons': ex('abdos', 'Touche-talons', 2400, BOTH_SIDES),
  'v-tenu': ex('abdos', 'V tenu', 3000, TIME),
  'genoux-poitrine': ex('abdos', 'Genoux-poitrine', 2400),
  ciseaux: ex('abdos', 'Ciseaux', 1800, TIME),
  'ciseaux-verticaux': ex('abdos', 'Ciseaux de bas en haut', 2000, TIME),
  'cercles-jambes': ex('abdos', 'Cercles de jambes', 2600, TIME),
  'crunch-debout': ex('abdos', 'Crunch debout', 2800, BOTH_SIDES),
  'genou-cote': ex('abdos', 'Genou sur le côté', 2800, BOTH_SIDES),
  'rotations-debout': ex('abdos', 'Rotations debout', 2400, BOTH_SIDES),
  'planche-genou-coude': ex('abdos', 'Planche genou-coude', 3400, BOTH_SIDES),
};

// Par zone et par niveau : [exercice, répétitions ou secondes]. Une séance prend les premiers (3, et 4
// en Pro, partagés entre les deux zones s'il y en a deux). La liste avance chaque lundi pour tout
// le monde, les suivants passent : une liste plus longue que la proposition apporte du neuf (seuls les
// pecs Débutant n'ont que leurs 3 exercices faciles, voir PREMIUM_EXTRA).
export const POOLS = {
  pecs: {
    debutant: [['push-up-genoux', 8], ['pompes-epaules-genoux', 6], ['pompes-mur', 10]],
    inter: [['push-up', 10], ['pompes-epaules', 8], ['pompes-poings', 8], ['pompes-mains-levees', 8], ['pompes-larges', 8]],
    pro: [['push-up-diamant', 10], ['pompes-tempo', 6], ['pompes-mains-levees', 10], ['push-up', 15], ['pompes-poings', 15], ['pompes-spiderman', 10]],
  },
  epaules: {
    debutant: [
      ['cercles-bras', 30],
      ['pike-genoux-plies', 8],
      ['plank-epaules-genoux', 10],
      ['oiseau', 10],
      ['plank-bras-genoux', 8],
      ['plank-rotation-genoux', 8],
      ['boxe', 30],
    ],
    inter: [['pike', 8], ['plank-epaules', 12], ['plank-rotation', 10], ['plank-bras', 10], ['oiseau', 12], ['boxe', 40]],
    pro: [['pike', 12], ['plank-rotation', 16], ['plank-bras', 16], ['plank-epaules', 20], ['oiseau', 15], ['boxe', 60]],
  },
  jambes: {
    debutant: [['air-squat', 10], ['mollets', 15], ['fentes', 10], ['squats-sumo', 10], ['pont-fessier', 12], ['jambe-cote', 10]],
    inter: [['squats-pulse', 15], ['fentes', 12], ['sitting-idle', 30], ['air-squat', 15], ['pont-fessier', 15], ['squat-saute', 8], ['jambe-cote', 12]],
    pro: [['squats-sumo', 20], ['squats-pulse', 25], ['sitting-idle', 45], ['fentes', 20], ['air-squat', 25], ['squat-saute', 12]],
  },
  abdos: {
    debutant: [
      ['plank-genoux', 20],
      ['bicycle-crunch', 16],
      ['releve-genoux-plies', 10],
      ['chandelles', 8],
      ['hollow-genoux-plies', 15],
      ['crunch', 12],
      ['touche-talons', 16],
      ['crunch-debout', 12],
      ['genou-cote', 12],
      ['rotations-debout', 16],
    ],
    inter: [
      ['mountain-climbers-coudes', 16],
      ['etoile-de-mer', 12],
      ['battements-de-jambes', 20],
      ['leg-down-stop', 8],
      ['releve-jambes', 10],
      ['releve-buste', 10],
      ['rotations-assis', 16],
      ['genoux-poitrine', 12],
      ['ciseaux', 20],
      ['ciseaux-verticaux', 20],
      ['planche-genou-coude', 12],
    ],
    pro: [
      ['gainage-coudes', 45],
      ['hollow-rock', 15],
      ['hollow-hold', 30],
      ['mountain-climbers-coudes', 24],
      ['releve-jambes', 15],
      ['v-tenu', 20],
      ['cercles-jambes', 20],
      ['planche-genou-coude', 20],
    ],
  },
  cardio: {
    debutant: [['walking', 30], ['jumping-jacks', 20], ['montees-genoux', 20], ['burpees-sans-saut', 5], ['talons-fesses', 20], ['step-jack', 30]],
    inter: [['jumping-jacks', 30], ['burpees-sans-saut', 8], ['montees-genoux', 30], ['burpee', 6], ['patineur', 16], ['mountain-climbers', 20], ['talons-fesses', 30]],
    pro: [['burpee', 10], ['jumping-jacks', 45], ['montees-genoux', 45], ['burpees-sans-saut', 15], ['walking', 60], ['patineur', 24], ['mountain-climbers', 30], ['planche-jack', 20]],
  },
};

// Premium propose toujours 4 exercices : là où la liste n'en a que 3, celui-ci la complète.
const PREMIUM_EXTRA = { pecs: { debutant: [['push-up', 5]] } };
const poolOf = (zone, level, premium) => [...POOLS[zone][level], ...((premium && PREMIUM_EXTRA[zone]?.[level]) || [])];

// Tous les exercices de chaque zone : [exercice, répétitions ou secondes quand le niveau choisi n'en
// prévoit pas]. L'ordre affiché est celui de FAMILIES, plus bas.
export const CATALOG = {
  pecs: [
    ['pompes-mur', 10],
    ['push-up-genoux', 8],
    ['pompes-epaules-genoux', 6],
    ['push-up', 10],
    ['pompes-mains-levees', 8],
    ['pompes-poings', 8],
    ['pompes-epaules', 8],
    ['push-up-diamant', 10],
    ['pompes-tempo', 6],
    ['pompes-larges', 8],
    ['pompes-spiderman', 8],
    ['pompes-inclinees', 10],
    ['pompes-declinees', 8],
  ],
  epaules: [
    ['cercles-bras', 30],
    ['pike-genoux-plies', 8],
    ['plank-epaules-genoux', 10],
    ['oiseau', 12],
    ['plank-bras-genoux', 8],
    ['plank-rotation-genoux', 8],
    ['plank-epaules', 12],
    ['plank-bras', 10],
    ['plank-rotation', 10],
    ['pike', 8],
    ['boxe', 40],
  ],
  jambes: [
    ['air-squat', 15],
    ['fentes', 12],
    ['mollets', 15],
    ['squats-sumo', 12],
    ['sitting-idle', 30],
    ['squats-pulse', 15],
    ['pont-fessier', 12],
    ['squat-saute', 8],
    ['jambe-cote', 12],
  ],
  abdos: [
    ['plank-genoux', 20],
    ['bicycle-crunch', 16],
    ['releve-genoux-plies', 10],
    ['chandelles', 8],
    ['hollow-genoux-plies', 15],
    ['battements-de-jambes', 20],
    ['etoile-de-mer', 12],
    ['releve-jambes', 10],
    ['leg-down-stop', 8],
    ['mountain-climbers-coudes', 16],
    ['gainage-coudes', 30],
    ['hollow-hold', 30],
    ['hollow-rock', 15],
    ['crunch', 12],
    ['releve-buste', 10],
    ['rotations-assis', 16],
    ['touche-talons', 16],
    ['v-tenu', 20],
    ['genoux-poitrine', 12],
    ['ciseaux', 20],
    ['ciseaux-verticaux', 20],
    ['cercles-jambes', 20],
    ['crunch-debout', 12],
    ['genou-cote', 12],
    ['rotations-debout', 16],
    ['planche-genou-coude', 12],
  ],
  cardio: [
    ['walking', 30],
    ['jumping-jacks', 30],
    ['montees-genoux', 30],
    ['burpees-sans-saut', 8],
    ['burpee', 10],
    ['talons-fesses', 30],
    ['step-jack', 30],
    ['patineur', 16],
    ['mountain-climbers', 20],
    ['planche-jack', 20],
  ],
};

// Le rangement de la page « Tes exercices » : des familles, les plus faciles d'abord. Les versions « sur
// les genoux » restent ensemble, et la version complète suit dans le même ordre (même colonne).
export const FAMILIES = {
  pecs: [
    ['Les plus faciles', ['push-up-genoux', 'pompes-epaules-genoux', 'pompes-mur']],
    ['Pompes', ['push-up', 'pompes-epaules', 'pompes-mains-levees', 'pompes-poings', 'pompes-larges']],
    ['Les plus dures', ['push-up-diamant', 'pompes-tempo', 'pompes-spiderman']],
    ['Avec une box', ['pompes-inclinees', 'pompes-declinees']],
  ],
  epaules: [
    ['Bras seuls', ['cercles-bras', 'oiseau', 'boxe']],
    ['Sur les genoux', ['pike-genoux-plies', 'plank-epaules-genoux', 'plank-bras-genoux', 'plank-rotation-genoux']],
    ['Version complète', ['pike', 'plank-epaules', 'plank-bras', 'plank-rotation']],
  ],
  jambes: [
    ['Squats', ['air-squat', 'squats-sumo', 'squats-pulse', 'sitting-idle', 'squat-saute']],
    ['Fentes et mollets', ['fentes', 'mollets']],
    ['Fesses et hanches', ['pont-fessier', 'jambe-cote']],
  ],
  abdos: [
    ['Gainage', ['plank-genoux', 'gainage-coudes', 'mountain-climbers-coudes', 'planche-genou-coude', 'v-tenu']],
    ['Crunchs', ['crunch', 'releve-buste', 'genoux-poitrine']],
    ['Hollow', ['hollow-genoux-plies', 'hollow-hold', 'hollow-rock']],
    ['Relevés de jambes', ['releve-genoux-plies', 'releve-jambes', 'leg-down-stop', 'battements-de-jambes', 'chandelles', 'ciseaux', 'ciseaux-verticaux', 'cercles-jambes']],
    ['Rotations', ['bicycle-crunch', 'etoile-de-mer', 'rotations-assis', 'touche-talons']],
    ['Debout', ['crunch-debout', 'genou-cote', 'rotations-debout']],
  ],
  cardio: [
    ['Sur place', ['walking', 'montees-genoux', 'jumping-jacks', 'talons-fesses', 'step-jack', 'patineur']],
    ['Burpees', ['burpees-sans-saut', 'burpee']],
    ['En planche', ['mountain-climbers', 'planche-jack']],
  ],
};

// ───────────── Les exercices venus du catalogue en ligne (M9) ─────────────
// Le catalogue (vérifié par lib/homeCatalogShape.js) fait deux choses :
//   - AJOUTER des exercices, rangés à la fin : la proposition gratuite (les premiers) ne change pas ;
//   - REMPLACER le personnage d'un exercice de l'application, quand ses fichiers en ligne ont une version
//     plus haute que ceux de l'APK. Le nom, la zone et les nombres restent ceux de l'application.

export const REMOTE_FAMILY = 'Nouveaux';
/** La version des vidéos et images livrées dans l'application (assets/maison). */
export const BUILTIN_MEDIA_VERSION = 1;
const BUILTIN = Object.fromEntries(Object.entries(EXERCISES));
let added = [];

/** Faux pour un exercice de l'application dont la ligne en ligne n'apporte rien de plus récent. */
export const usesCatalogMedia = ({ id, version }) => !Object.hasOwn(BUILTIN, id) || version > BUILTIN_MEDIA_VERSION;

const dropFrom = (list, id) => {
  const i = list.findIndex(([key]) => key === id);
  if (i >= 0) list.splice(i, 1);
};

/** Remplace tout ce qui venait du catalogue par `list` ([] = les seuls exercices de l'application). */
export const registerExercises = (list = []) => {
  Object.assign(EXERCISES, BUILTIN);
  for (const id of added) {
    const { zone } = EXERCISES[id];
    delete EXERCISES[id];
    dropFrom(CATALOG[zone], id);
    LEVELS.forEach((l) => dropFrom(POOLS[zone][l.id], id));
  }
  for (const zone of Object.keys(FAMILIES)) {
    FAMILIES[zone] = FAMILIES[zone].filter(([title]) => title !== REMOTE_FAMILY);
  }
  added = [];
  for (const { id, target, levels, ...exercise } of list) {
    if (Object.hasOwn(BUILTIN, id)) {
      const { media, frame, loopMs, version } = exercise;
      if (media && usesCatalogMedia({ id, version })) {
        EXERCISES[id] = { ...BUILTIN[id], media, loopMs, ...(frame ? { frame } : {}) };
      }
      continue;
    }
    if (EXERCISES[id]) continue;
    EXERCISES[id] = exercise;
    CATALOG[exercise.zone].push([id, target]);
    LEVELS.forEach((l) => levels[l.id] && POOLS[exercise.zone][l.id].push([id, levels[l.id]]));
    added.push(id);
  }
  for (const zone of Object.keys(FAMILIES)) {
    const ids = added.filter((id) => EXERCISES[id].zone === zone);
    if (ids.length) FAMILIES[zone] = [...FAMILIES[zone], [REMOTE_FAMILY, ids]];
  }
};

export const PROPOSED_TITLE = 'Proposés';

/**
 * Les rubriques d'une zone : d'abord la proposition de l'application (`base`, dans l'ordre de la séance),
 * puis le reste par famille. Chaque exercice apparaît une seule fois, et une carte ne change pas de place
 * quand on la touche.
 */
export const pickerSections = (zone, base = []) => {
  const proposed = base.filter((s) => EXERCISES[s?.id]?.zone === zone).map((s) => s.id);
  const rest = FAMILIES[zone]
    .map(([title, ids]) => ({ title, ids: ids.filter((id) => !proposed.includes(id)) }))
    .filter((section) => section.ids.length);
  return proposed.length ? [{ title: PROPOSED_TITLE, ids: proposed }, ...rest] : rest;
};

export const getZone = (id) => ZONES.find((z) => z.id === id) || ZONES[0];
export const getLevel = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];
export const zoneExerciseCount = (zoneId) =>
  Object.values(EXERCISES).filter((e) => e.zone === zoneId).length;

// ───────────── Le choix des zones ─────────────

// Les zones d'avant le corps cliquable (« Haut du corps », « Bas et cardio »), encore dans l'historique.
const LEGACY_ZONES = { haut: ['pecs'], bas: ['jambes', 'cardio'] };

/** « pecs,jambes », ['bas'] ou rien → des zones connues, sans doublon, 2 au plus. Rien d'exploitable = []. */
export const readZones = (input) => {
  const list = Array.isArray(input) ? input : String(input || '').split(',');
  const out = [];
  for (const raw of list) {
    for (const id of LEGACY_ZONES[raw] || [raw]) {
      if (ZONES.some((z) => z.id === id) && !out.includes(id)) out.push(id);
    }
  }
  return out.slice(0, HOME_MAX_ZONES);
};

/**
 * Un muscle touché (ou le bouton Cardio). Rend les nouvelles zones et, si le toucher est refusé,
 * pourquoi : 'max' (déjà 2 zones) ou 'dos' (aucun exercice sans matériel).
 */
export const toggleZone = (zones, id) => {
  if (id === 'dos') return { zones, note: 'dos' };
  if (!ZONES.some((z) => z.id === id)) return { zones, note: '' };
  if (zones.includes(id)) return { zones: zones.filter((z) => z !== id), note: '' };
  if (zones.length >= HOME_MAX_ZONES) return { zones, note: 'max' };
  return { zones: [...zones, id], note: '' };
};

/** La ligne sous le corps. */
export const zonesMessage = (zones, note = '') => {
  if (note === 'max') return `${HOME_MAX_ZONES} zones maximum`;
  if (note === 'dos') return 'Dos et biceps : pas encore d’exercice sans matériel.';
  if (!zones.length) return 'Une ou deux zones, comme tu veux';
  const count = zones.reduce((sum, id) => sum + zoneExerciseCount(id), 0);
  return zones.length === 1
    ? `${count} exercices. Tu peux ajouter une 2ᵉ zone.`
    : `${count} exercices. Range-les comme tu veux.`;
};

/** Les couleurs du corps : les muscles choisis allumés, le dos en retrait. */
export const zoneFills = (zones) => {
  const fills = { dos: HOME_BODY_OFF };
  for (const id of zones) {
    const zone = getZone(id);
    for (const group of zone.body) fills[group] = zone.color;
  }
  return fills;
};

/** « Pecs, triceps » pour une zone, « Pecs + Jambes » pour deux. */
export const zonesLabel = (zones) => {
  const list = zones.map(getZone);
  return list.length === 1 ? list[0].name : list.map((z) => z.short).join(' + ');
};

// ───────────── Format et nombre de tours ─────────────

export const defaultTurns = (levelId) => (levelId === 'pro' ? 4 : HOME_MIN_TURNS);
/** Le chiffre touché : un de plus, puis on revient au minimum. */
export const nextTurns = (turns) => (turns >= HOME_MAX_TURNS ? HOME_MIN_TURNS : turns + 1);
export const readTurns = (value, levelId) => {
  const n = Math.round(Number(value));
  return n >= HOME_MIN_TURNS && n <= HOME_MAX_TURNS ? n : defaultTurns(levelId);
};

/** On alterne d'une séance à l'autre : après des tournées, des séries (et l'inverse). */
export const nextHomeFormat = (history) => {
  let last = null;
  for (const s of Array.isArray(history) ? history : []) {
    if (!isHomeSession(s) || s.pendingDelete) continue;
    if (!last || String(s.date) > String(last.date)) last = s;
  }
  return last?.homeFormat === 'tours' ? 'series' : 'tours';
};

// ───────────── L'ordre proposé avec deux zones ─────────────
//
// Rien n'est imposé : l'application PROPOSE, la personne range ensuite comme elle veut.
// 'suite' = les exercices d'un même muscle se suivent (il chauffe bien) ; 'coup' = un coup l'un, un coup
// l'autre (l'un souffle pendant que l'autre travaille).

export const ORDERS = ['suite', 'coup'];
const readOrder = (value) => (ORDERS.includes(value) ? value : ORDERS[0]);

/**
 * L'ordre de la prochaine séance à deux zones. Il change après des séries (pas après des tournées) :
 * comme le format change à chaque séance, les quatre mélanges passent tous.
 */
export const nextHomeOrder = (history) => {
  let last = null;
  for (const s of Array.isArray(history) ? history : []) {
    if (!isHomeSession(s) || s.pendingDelete || entryZones(s).length < 2) continue;
    if (!last || String(s.date) > String(last.date)) last = s;
  }
  if (!last) return ORDERS[0];
  const order = readOrder(last.homeOrder);
  if (last.homeFormat !== 'series') return order;
  return order === 'suite' ? 'coup' : 'suite';
};

const PLURAL = { pecs: 'les pecs', epaules: 'les épaules', jambes: 'les jambes', abdos: 'les abdos', cardio: 'le cardio' };

/**
 * La ligne qui explique la proposition du jour (deux zones, dans l'ordre où la séance les fait), ou dit
 * que c'est l'ordre de la personne.
 */
export const orderLine = (zones, order, proposed = true) => {
  if (!proposed) return 'Ton ordre : les exercices se suivent comme tu les as rangés.';
  const [a, b] = readZones(zones);
  const cardio = a === 'cardio' || b === 'cardio';
  if (readOrder(order) === 'suite') {
    return `Aujourd’hui : ${PLURAL[a]} à la suite, puis ${PLURAL[b]}, pour bien chauffer${cardio ? '' : ' le muscle'}.`;
  }
  const [x, y] = [a, b].map((id) => getZone(id).short.toLowerCase());
  return `Aujourd’hui : un coup ${x}, un coup ${y}. ${cardio ? 'L’un' : 'Un muscle'} souffle pendant que l’autre travaille.`;
};

// ───────────── La séance ─────────────

// Pour tout le monde : la proposition avance d'un cran chaque lundi (un nouvel exercice par zone, les
// autres restent). Choisir soi-même plus d'exercices reste Premium.
export const VARY_EVERY_DAYS = 7;

// Numéro de la semaine (elle change le lundi à minuit, heure du téléphone). Le jour 0 du calendrier
// machine était un jeudi : le décalage de 3 jours fait commencer la semaine le lundi.
export const variationTurn = (now = Date.now()) => {
  const d = new Date(now);
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 + 3) / VARY_EVERY_DAYS);
};

// La liste tourne d'un cran par période ; un échauffement placé en premier y reste.
const rotate = (items, turn) => {
  const head = items[0]?.warmup ? [items[0]] : [];
  const tail = items.slice(head.length);
  if (tail.length < 2) return items;
  const k = turn % tail.length;
  return [...head, ...tail.slice(k), ...tail.slice(0, k)];
};

// Chaque « série » dans l'ordre où on la fait. `group`/`n` = le tour et la place dedans (tournées), ou
// l'exercice et le numéro de série (séries). `long` = dernier du groupe : le repos qui suit est plus long.
const buildSteps = (items, format, turns) => {
  const steps = [];
  const push = (index, group, n, long) =>
    steps.push({ item: items[index], index, group, n, long, restSeconds: long ? HOME_LONG_REST_SECONDS : HOME_REST_SECONDS });
  if (format === 'series') {
    items.forEach((_, i) => {
      for (let s = 0; s < turns; s++) push(i, i, s, s === turns - 1);
    });
  } else {
    for (let t = 0; t < turns; t++) items.forEach((_, i) => push(i, t, i, i === items.length - 1));
  }
  // Chaque série porte son propre objectif quand la personne l'a réglé.
  return steps.map((step) => {
    const own = step.item.perSet?.[format === 'series' ? step.n : step.group];
    return own ? { ...step, item: { ...step.item, target: own } } : step;
  });
};

const toItem = (key, target) => ({ id: key, target, ...EXERCISES[key] });
// Un échauffement passe devant.
const warmupFirst = (items) => [...items.filter((x) => x.warmup), ...items.filter((x) => !x.warmup)];

/** Combien d'exercices l'application propose, avec une ou deux zones : 3, et 4 au niveau Pro ou avec Premium. */
export const homeBaseCount = (level, premium) => (premium === true || getLevel(level).id === 'pro' ? 4 : 3);

/**
 * @param {object} p
 * @param {string|string[]} p.zones  une ou deux zones
 * @param {string} p.level
 * @param {'tours'|'series'} p.format
 * @param {number} p.turns  tours ou séries
 * @param {number} [p.turn] variationTurn() : la proposition du moment (rien = le début des listes)
 * @param {string|Array} [p.picks] les exercices choisis (voir readPicks) ; rien = la proposition
 * @param {'suite'|'coup'} [p.order] l'ordre proposé avec deux zones (les choix gardent le leur)
 * @param {boolean} [p.premium] abonné : la proposition compte 4 exercices à tous les niveaux
 */
export const buildHomeSession = ({ zones, level, format, turns, turn, picks, order, premium } = {}) => {
  const read = readZones(zones);
  const ids = read.length ? read : [ZONES[0].id];
  const lv = getLevel(level);
  const fmt = format === 'series' ? 'series' : 'tours';
  const count = readTurns(turns, lv.id);
  const total = homeBaseCount(lv.id, premium);
  // La part de la première zone de la séance ; avec une seule zone, c'est tout.
  const first = Math.ceil(total / ids.length);
  const chosen = readPicks(picks, ids);
  const proposal = readOrder(order);
  let items;
  if (chosen.length) {
    // L'ordre de la personne, tel quel.
    items = chosen.map((p) => ({ ...toItem(p.id, p.t), ...(p.p ? { perSet: p.p } : {}) }));
  } else {
    const pools = ids.map((id) => {
      const pool = poolOf(id, lv.id, premium).map(([key, target]) => toItem(key, target));
      return turn == null ? pool : rotate(pool, turn);
    });
    // La zone qui porte un échauffement commence (elle a alors l'exercice en plus quand le total est
    // impair), et chaque zone commence par le sien.
    const warm = (list) => Number(list.slice(0, first).some((x) => x.warmup));
    const ordered = pools
      .sort((a, b) => warm(b) - warm(a))
      .map((pool, n) => warmupFirst(pool.slice(0, n ? total - first : first)));
    if (proposal === 'suite') {
      items = ordered.flat();
    } else {
      // Un coup l'un, un coup l'autre (A1, B1, A2, puis B2 en Pro).
      items = [];
      for (let i = 0; i < first; i++) ordered.forEach((list) => list[i] && items.push(list[i]));
    }
  }
  // Une zone dont tous les exercices ont été retirés ne fait plus partie de la séance.
  const used = ids.filter((id) => items.some((x) => x.zone === id));
  return { zones: used.map(getZone), level: lv, format: fmt, turns: count, order: proposal, items, steps: buildSteps(items, fmt, count) };
};

// ───────────── Choisir ses exercices (29/12/2026) ─────────────
//
// La séance = des « cases » ({ id, t } : exercice, répétitions ou secondes ; `mine` = choisi par la
// personne). Une case vide (null) = un exercice retiré, à remplacer. Remplacer et retirer sont
// gratuits ; ajouter une case en plus est Premium (porte 'home.addExercise').

/** Pas et bornes des boutons − et + (deux côtés : on avance de 2). */
export const targetStep = (id) => (EXERCISES[id].kind === 'time' ? 5 : EXERCISES[id].perLoop);
const clampTarget = (id, t) => {
  const step = targetStep(id);
  const max = EXERCISES[id].kind === 'time' ? 120 : 60;
  return Math.max(step, Math.min(max, Math.round(t / step) * step));
};

/** L'objectif proposé pour un exercice : celui du niveau s'il y figure, sinon celui du catalogue. */
export const catalogTarget = (id, level) => {
  const zone = EXERCISES[id]?.zone;
  if (!zone) return 0;
  const hit = POOLS[zone][getLevel(level).id].find(([key]) => key === id) || CATALOG[zone].find(([key]) => key === id);
  return hit[1];
};

// ───────────── Un objectif par série (toucher les chiffres) ─────────────
//
// Une case peut porter `p` : l'objectif de chaque série (ou de chaque tour), quand ils diffèrent.

export const REP_STEPS = [6, 8, 10, 12, 16, 18, 20];
export const TIME_STEPS = [10, 15, 20, 30, 40, 45, 60];

/** La valeur suivante de la liste, puis on revient au début. */
export const nextTarget = (id, value) => {
  const list = EXERCISES[id].kind === 'time' ? TIME_STEPS : REP_STEPS;
  return list.find((v) => v > value) ?? list[0];
};

const targetAt = (slot, k) => slot.p?.[k] ?? slot.t;

// Toutes les séries identiques : on ne garde qu'un seul chiffre.
const withTargets = ({ p, ...slot }, list) =>
  list.every((v) => v === list[0]) ? { ...slot, t: list[0] } : { ...slot, p: list };

/** Toucher : seule la série `k` de cet exercice change. */
export const cycleTarget = (slots, id, k, turns, now = Date.now()) =>
  slots.map((s) => {
    if (s?.id !== id) return s;
    const length = Math.max(turns, s.p?.length || 0, k + 1);
    const list = Array.from({ length }, (_, i) => targetAt(s, i));
    list[k] = nextTarget(id, list[k]);
    return { ...withTargets(s, list), mine: true, at: now };
  });

/** Maintenir : toutes les séries de cet exercice prennent le chiffre maintenu. */
export const spreadTarget = (slots, id, k, now = Date.now()) =>
  slots.map((s) => (s?.id === id ? { ...withTargets(s, [targetAt(s, k)]), mine: true, at: now } : s));

// Un chiffre réglé tient 12 heures après le dernier toucher, puis le chiffre proposé revient.
export const TARGETS_KEEP_MS = 12 * 60 * 60 * 1000;

/**
 * La sélection gardée, relue : les exercices restent, les chiffres trop vieux redeviennent ceux proposés.
 * `auto` = la liste n'a été gardée que pour ses chiffres ; quand ils sont tous périmés, on l'oublie.
 */
export const freshTargets = (slots, level, now = Date.now()) => {
  const out = slots.map((slot) => {
    if (slot.at && now - slot.at < TARGETS_KEEP_MS) return slot;
    const { p, at, ...rest } = slot;
    return { ...rest, t: catalogTarget(slot.id, level) };
  });
  return out.every((s) => s.auto && !s.at) ? [] : out;
};

/**
 * Des cases lues depuis un texte « push-up:10,fentes:12/12/16/20 » (l'objectif, puis celui de chaque
 * série) ou un tableau : exercices connus des zones demandées, sans doublon, 6 au plus, objectifs ramenés
 * dans les bornes.
 */
export const readPicks = (input, zones) => {
  const list = Array.isArray(input)
    ? input
    : String(input || '')
        .split(',')
        .map((part) => {
          const [id, values = ''] = part.split(':');
          const [t, ...p] = values.split('/');
          return { id, t, p };
        });
  const allowed = readZones(zones);
  const out = [];
  for (const raw of list) {
    const id = raw?.id;
    if (!Object.prototype.hasOwnProperty.call(EXERCISES, id)) continue;
    if (!allowed.includes(EXERCISES[id].zone) || out.some((p) => p.id === id)) continue;
    const t = Number(raw.t);
    if (!(t > 0)) continue;
    const slot = {
      id,
      t: clampTarget(id, t),
      ...(raw.mine ? { mine: true } : {}),
      ...(raw.at > 0 ? { at: Number(raw.at) } : {}),
      ...(raw.auto ? { auto: true } : {}),
    };
    const each = Array.isArray(raw.p) ? raw.p.slice(0, HOME_MAX_TURNS).map(Number) : [];
    out.push(each.length && each.every((v) => v > 0) ? { ...slot, p: each.map((v) => clampTarget(id, v)) } : slot);
  }
  return out.slice(0, HOME_MAX_EXERCISES);
};

export const writePicks = (items) =>
  items
    .map((x) => {
      const each = x.perSet ?? x.p;
      return `${x.id}:${x.target ?? x.t}${each ? `/${each.join('/')}` : ''}`;
    })
    .join(',');

/** La proposition de l'application, sous forme de cases. */
export const proposedPicks = (zones, level, turn, order, premium) =>
  buildHomeSession({ zones, level, turn, order, premium }).items.map((x) => ({ id: x.id, t: x.target }));

/** Les cases à montrer : la sélection gardée (complétée par des cases vides), sinon la proposition. */
export const selectionSlots = (stored, base) => {
  if (!stored?.length) return base;
  const out = [...stored];
  while (out.length < base.length) out.push(null);
  return out;
};

/** La sélection est rangée par zones (dans n'importe quel ordre) et par niveau. */
export const selectionKey = (zones, level) => `${[...readZones(zones)].sort().join('+')}|${getLevel(level).id}`;

export const samePicks = (a, b) => {
  return writePicks(a.filter(Boolean)) === writePicks(b.filter(Boolean));
};

/**
 * Un exercice touché sur la page. Il prend la place libre ; sinon, avec Premium et moins de 6, il
 * s'ajoute ; sinon il remplace le dernier exercice proposé de la même zone (puis, s'ils sont tous
 * choisis, le premier de cette zone). `replaced` = l'exercice parti, pour le dire et pouvoir annuler.
 */
export const pickExercise = (slots, id, { level, premium } = {}) => {
  if (slots.some((s) => s?.id === id)) return { slots, replaced: null };
  const one = { id, t: catalogTarget(id, level), mine: true };
  const next = [...slots];
  const hole = next.findIndex((s) => !s);
  if (hole >= 0) {
    next[hole] = one;
    return { slots: next, replaced: null };
  }
  if (premium && next.length < HOME_MAX_EXERCISES) return { slots: [...next, one], replaced: null };
  const sameZone = next.map((_, i) => i).filter((i) => EXERCISES[next[i].id].zone === EXERCISES[id].zone);
  const spots = sameZone.length ? sameZone : next.map((_, i) => i);
  const untouched = spots.filter((i) => !next[i].mine);
  const at = untouched.length ? untouched[untouched.length - 1] : spots[0];
  const replaced = next[at].id;
  next[at] = one;
  return { slots: next, replaced };
};

/**
 * Un exercice mis dans une case choisie, quelle que soit sa zone. S'il est déjà dans la séance, les deux
 * cases échangent leur contenu.
 */
export const placeExercise = (slots, at, id, { level } = {}) => {
  if (at < 0 || at >= slots.length || slots[at]?.id === id) return { slots, replaced: null };
  const next = [...slots];
  const from = next.findIndex((s) => s?.id === id);
  if (from >= 0) {
    [next[from], next[at]] = [next[at], next[from]];
    return { slots: next, replaced: null };
  }
  const replaced = next[at]?.id || null;
  next[at] = { id, t: catalogTarget(id, level), mine: true };
  return { slots: next, replaced };
};

/** Avancer (-1) ou reculer (+1) une case ; `at` = sa nouvelle place. */
export const moveSlot = (slots, at, direction) => {
  const to = at + direction;
  if (at < 0 || at >= slots.length || to < 0 || to >= slots.length) return { slots, at };
  const next = [...slots];
  [next[at], next[to]] = [next[to], next[at]];
  return { slots: next, at: to };
};

/** Retirer : une case de la proposition reste vide, une case ajoutée disparaît. */
export const dropExercise = (slots, id, baseCount) => {
  const i = slots.findIndex((s) => s?.id === id);
  if (i < 0) return slots;
  const next = [...slots];
  if (i >= baseCount) next.splice(i, 1);
  else next[i] = null;
  return next;
};

export const bumpExercise = (slots, id, direction) =>
  slots.map((s) => {
    if (s?.id !== id) return s;
    const now = Date.now();
    // Les boutons − et + remettent le même chiffre partout.
    const { p, ...slot } = s;
    return { ...slot, t: clampTarget(id, s.t + direction * targetStep(id)), mine: true, at: now };
  });

/** « TOUR 2 SUR 3 » ou « SÉRIE 1 SUR 3 ». */
export const stepLabel = (session, step) =>
  session.format === 'tours'
    ? `TOUR ${step.group + 1} SUR ${session.turns}`
    : `SÉRIE ${step.n + 1} SUR ${session.turns}`;

/** En haut de l'écran de repos, après la série `step`. */
export const restLabel = (session, step) => {
  if (!step.long) return stepLabel(session, step);
  return session.format === 'tours' ? `TOUR ${step.group + 1} TERMINÉ` : `EXERCICE ${step.group + 1} TERMINÉ`;
};

/** Ce qui vient après la série d'index `i`, en quelques mots. */
export const afterName = (session, i) => {
  const cur = session.steps[i];
  const next = session.steps[i + 1];
  if (!next) return 'Terminé';
  return next.index === cur.index ? `Série ${next.n + 1}` : next.item.name;
};

// Durée d'une répétition (le chiffre suit le personnage).
export const repMs = (item) => item.loopMs / item.perLoop;

// Durée de travail prévue d'une série.
export const workMs = (item) => (item.kind === 'time' ? item.target * 1000 : Math.round(item.target * repMs(item)));

// Répétitions faites après `ms` de travail (0 pour un exercice tenu un temps).
export const repsAt = (item, ms) => {
  if (item.kind === 'time') return 0;
  // La marge d'une milliseconde évite qu'un arrondi garde la dernière répétition en attente.
  return Math.max(0, Math.min(item.target, Math.floor((ms + 1) / repMs(item))));
};

export const secondsLeft = (totalMs, ms) => Math.max(0, Math.ceil((totalMs - ms) / 1000));

export const targetLabel = (item) => {
  if (item.kind !== 'time') return `${item.target} fois`;
  return item.target < 60 ? `${item.target} secondes` : formatSpan(item.target); // durée-ok
};
/** Dans une petite case : « 10 », « 30 s » ou « 1:30 ». */
export const shortTarget = (item) => (item.kind === 'time' ? formatSpanTight(item.target) : String(item.target));

export const estimateHomeSeconds = (session) => {
  const last = session.steps.length - 1;
  const total = session.steps.reduce(
    (sum, step, i) => sum + workMs(step.item) + (i < last ? step.restSeconds * 1000 : 0),
    0
  );
  return Math.round(total / 1000);
};

// ───────────── Ce qui est enregistré ─────────────

const worked = (done) => (Array.isArray(done) ? done.filter((d) => d && d.ms > 0) : []);

/**
 * Ce qui a été travaillé, zone par zone (écran de fin).
 * @param {object} session  buildHomeSession()
 * @param {Array} done      [{ id, group, ms, reps, complete }] : chaque série entamée
 */
export const summarizeHome = (session, done) => {
  const list = worked(done);
  return session.zones.map((zone) => {
    const mine = list.filter((d) => d.group === zone.id);
    const ids = [...new Set(mine.map((d) => d.id))];
    return {
      zone,
      names: ids.map((id) => EXERCISES[id]?.name).filter(Boolean),
      sets: mine.filter((d) => d.complete).length,
      reps: mine.reduce((sum, d) => sum + (d.reps || 0), 0),
      heldSeconds: Math.round(mine.reduce((sum, d) => sum + (EXERCISES[d.id]?.kind === 'time' ? d.ms : 0), 0) / 1000),
    };
  });
};

/**
 * L'entrée d'historique d'une séance Maison, ou null si elle ne compte pas.
 * `muscle` a la même forme que pour un MIX ([exercices, secondes], lib/muscleSplitShape.js), pour que
 * les statistiques les comptent ensemble ; `sets` = séries finies par zone.
 * @param {object} p
 * @param {object} p.session  buildHomeSession()
 * @param {Array}  p.done     [{ id, group, ms, reps, complete }] : chaque série entamée
 * @param {number} p.restMs   repos réellement pris
 * @param {number} p.now      ms, fin de la séance
 */
export const buildHomeEntry = ({ session, done, restMs = 0, now = Date.now() }) => {
  const list = worked(done);
  if (!session || !list.length) return null;
  const workTotal = Math.round(list.reduce((sum, d) => sum + d.ms, 0) / 1000);
  const restTotal = Math.round(Math.max(0, restMs) / 1000);
  const durationSeconds = workTotal + restTotal;
  if (durationSeconds < MIN_HOME_SECONDS) return null;

  const muscle = {};
  const sets = {};
  for (const group of new Set(list.map((d) => d.group || '_'))) {
    const mine = list.filter((d) => (d.group || '_') === group);
    muscle[group] = [new Set(mine.map((d) => d.id)).size, Math.round(mine.reduce((sum, d) => sum + d.ms, 0) / 1000)];
    sets[group] = mine.filter((d) => d.complete).length;
  }

  const zones = session.zones.map((z) => z.id);
  const early = durationSeconds < estimateHomeSeconds(session) * HOME_EARLY_QUIT_RATIO;
  return {
    id: String(now),
    timerId: HOME_TIMER_ID,
    name: HOME_HISTORY_NAME,
    color: HOME_HISTORY_COLOR,
    intensity: `${zonesLabel(zones)} · ${session.level.name}`,
    durationSeconds,
    completedRounds: list.filter((d) => d.complete).length,
    totalRounds: session.steps.length,
    workTotal,
    restTotal,
    muscle,
    sets,
    reps: list.reduce((sum, d) => sum + (d.reps || 0), 0),
    homeZones: zones,
    homeLevel: session.level.id,
    homeFormat: session.format,
    homeTurns: session.turns,
    homeOrder: session.order,
    date: new Date(now).toISOString(),
    ...(early ? { pendingDelete: true } : {}),
  };
};

export const isHomeSession = (s) => s?.timerId === HOME_TIMER_ID;

/** Les zones d'une séance enregistrée (les premières gardaient une seule `homeZone`). */
export const entryZones = (s) => {
  const zones = readZones(s?.homeZones || s?.homeZone);
  return zones.length ? zones : [ZONES[0].id];
};
