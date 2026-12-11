import { getTimeRange } from './timeRanges';

export const BLOCK_TYPES = [
  {
    id: 'amrap',
    name: 'AMRAP',
    color: '#FF5454',
    // `icon` = nom d'icône maison (components/common/AppIcon.js) : le
    // cadran du mode, le même que dans la fiche du mode.
    icon: 'amrap',
    hint: 'Durée libre',
    defaults: { duration: 180, rounds: 1 },
  },
  {
    id: 'emom',
    name: 'EMOM',
    color: '#1FC777',
    icon: 'emom',
    hint: 'Chaque minute',
    defaults: { duration: 60, rounds: 5 },
  },
  {
    id: 'tabata',
    name: 'TABATA',
    color: '#FFC933',
    icon: 'tabata',
    hint: 'HIIT court',
    defaults: { duration: 20, rest: 10, rounds: 8 },
  },
  {
    id: 'rest',
    name: 'REPOS',
    color: '#4A90FF',
    icon: 'rest',
    hint: 'Transition',
    defaults: { duration: 60, rounds: 1 },
  },
  {
    id: 'basic',
    name: 'BASIC',
    color: '#9A9A9A',
    icon: 'basic',
    hint: 'Rythme libre',
    // Réglé comme le BASIC normal : repos + tours, travail libre ("Fin du
    // travail" pendant la séance). `duration` n'est jamais montrée : c'est
    // une estimation interne du travail par tour, qui ne sert qu'à projeter
    // la barre de progression et le total tant que les tours ne sont pas faits.
    defaults: { duration: 30, rest: 60, rounds: 3 },
  },
];

export const getBlockType = (id) => BLOCK_TYPES.find((t) => t.id === id);

// Pour BASIC, `duration` n'est qu'une ESTIMATION du travail par tour (le
// vrai travail est libre, contrôlé pendant la séance) : le total qui en sort
// est une projection, pas une garantie. TABATA et BASIC n'ont pas de repos
// après leur dernier tour (voir blockDuration dans lib/timer-engine.js : même
// formule, à garder alignée).
export const getBlockDuration = (block) => {
  const rounds = Math.max(1, block.rounds || 1);
  if (block.type === 'tabata' || block.type === 'basic') {
    const rest = block.rest || 0;
    return Math.max(0, (block.duration + rest) * rounds - rest);
  }
  return block.duration * rounds;
};

export const getMixTotalDuration = (blocks) =>
  blocks.reduce((acc, b) => acc + getBlockDuration(b), 0);

// Un bloc BASIC dure le temps que la personne met à faire ses tours : le
// total d'un MIX qui en contient un n'est qu'une estimation.
export const hasEstimatedDuration = (blocks) => (blocks || []).some((b) => b.type === 'basic');

const formatSeconds = (s) => {
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return sec === 0 ? `${m}min` : `${m}:${String(sec).padStart(2, '0')}`;
};

export const formatBlockSubtitle = (block) => {
  if (block.type === 'tabata') {
    return `${formatSeconds(block.duration)} / ${formatSeconds(block.rest || 0)} × ${block.rounds}`;
  }
  if (block.type === 'basic') {
    return `Libre / ${formatSeconds(block.rest || 0)} × ${block.rounds}`;
  }
  if (block.type === 'rest') {
    return formatSeconds(block.duration);
  }
  const rounds = block.rounds > 1 ? ` × ${block.rounds}` : '';
  return `${formatSeconds(block.duration)}${rounds}`;
};

// Nom par défaut d'un bloc neuf : seul le REPOS en a un (« Repos »), pour ne
// jamais avoir à le réécrire après chaque « Tout vider ». Les autres blocs
// restent sans nom : c'est à la personne de nommer son exercice.
export const DEFAULT_REST_LABEL = 'Repos';

// Nom affiché d'un bloc : le sien, sinon « Repos » pour un repos, sinon « Sans nom ».
export const blockDisplayName = (block) =>
  (block?.label || '').trim() || (block?.type === 'rest' ? DEFAULT_REST_LABEL : 'Sans nom');

// Identifiant d'un bloc. ⚠️ Il doit être UNIQUE dans un MIX : le chrono range les « Fin du
// travail » d'un bloc BASIC par id, et l'écran « Ma séance » retrouve le bloc en cours par
// id. Avant (18.11.18) l'id ne dépendait que de l'heure en millisecondes + un nombre au hasard
// de 0 à 999 : un MIX fabriqué d'un coup depuis le Planning (une vingtaine de blocs créés dans
// la même milliseconde) avait environ 1 chance sur 6 de contenir deux blocs au même id — et
// alors le 2ᵉ BASIC héritait des « Fin du travail » du 1ᵉʳ (affiché « TERMINÉ » sans REPOS).
// Le compteur rend la collision impossible dans une session ; l'heure sépare les sessions.
let blockSeq = 0;
export const newBlockId = () => {
  blockSeq += 1;
  return `b${Date.now()}_${blockSeq}_${Math.floor(Math.random() * 1000)}`;
};

// Les mêmes blocs, sans deux ids identiques : le 1ᵉʳ garde son id, les suivants en reçoivent un
// dérivé (« id~2 »…), toujours le même d'un appel à l'autre (les « Fin du travail » d'une séance,
// rangés par id, restent valables). Répare les MIX déjà enregistrés avec un doublon. Rend la MÊME
// liste (même référence) quand il n'y a rien à réparer.
export const ensureUniqueBlockIds = (blocks) => {
  if (!Array.isArray(blocks)) return blocks;
  const seen = new Set();
  let hasDuplicate = false;
  for (const b of blocks) {
    const id = b?.id;
    if (id == null || seen.has(id)) {
      hasDuplicate = true;
      break;
    }
    seen.add(id);
  }
  if (!hasDuplicate) return blocks;
  const reserved = new Set(blocks.map((b) => b?.id).filter((id) => id != null));
  const taken = new Set();
  return blocks.map((b) => {
    if (!b) return b;
    if (b.id != null && !taken.has(b.id)) {
      taken.add(b.id);
      return b;
    }
    const base = b.id != null ? String(b.id) : 'b';
    let n = 2;
    let id = `${base}~${n}`;
    while (reserved.has(id) || taken.has(id)) {
      n += 1;
      id = `${base}~${n}`;
    }
    taken.add(id);
    return { ...b, id };
  });
};

// Un MIX dont les blocs ont tous un id propre (même objet s'il n'y avait rien à réparer).
export const healMixIds = (mix) => {
  if (!mix || !Array.isArray(mix.blocks)) return mix;
  const blocks = ensureUniqueBlockIds(mix.blocks);
  return blocks === mix.blocks ? mix : { ...mix, blocks };
};

export const makeBlock = (typeId) => {
  const type = getBlockType(typeId);
  if (!type) return null;
  return {
    id: newBlockId(),
    type: typeId,
    label: typeId === 'rest' ? DEFAULT_REST_LABEL : '',
    ...type.defaults,
    rest: type.defaults.rest ?? 0,
    rounds: type.defaults.rounds ?? 1,
    // Note libre : quelle séance/quel exercice ce bloc contient (ex. "Pompes
    // 3x15, Dips 3x12"). Visible dans la liste des blocs avant de lancer le
    // MIX, éditable manuellement ou importée depuis le Planning (v15.0.0).
    note: '',
  };
};

// Types qu'on peut échanger entre eux depuis la feuille d'un bloc (les points de couleur). Le REPOS reste
// à part : c'est une transition, pas un exercice, il ne se transforme pas (et on ne le crée pas par là).
export const SWITCHABLE_BLOCK_TYPES = ['amrap', 'basic', 'emom', 'tabata'];

// Valeurs permises par type, pour savoir si un réglage déjà choisi reste valable après un changement.
const TYPE_LIMITS = {
  amrap: { duration: [60, 1800], rounds: [1, 1] },
  emom: { duration: [10, 300], rounds: [1, 30] },
  tabata: { duration: [5, 300], rounds: [1, 30] },
  basic: { duration: [5, 300], rounds: [1, 30] },
};
const TYPE_HAS_REST = { tabata: true, basic: true };
const inRange = (v, [lo, hi]) => Number.isFinite(v) && v >= lo && v <= hi;

/**
 * Modifications à appliquer à un bloc pour le faire passer à un autre type (même id, même nom, même
 * note, même rôle). Les réglages déjà choisis sont gardés quand ils ont un sens dans le nouveau type
 * (ex. 5 tours d'un EMOM restent 5 tours en TABATA) ; sinon le réglage prend la valeur par défaut du
 * type. Rend `null` si rien ne change (même type, type inconnu ou REPOS).
 */
export const blockTypePatch = (block, typeId) => {
  if (!block || block.type === typeId) return null;
  if (!SWITCHABLE_BLOCK_TYPES.includes(typeId) || !SWITCHABLE_BLOCK_TYPES.includes(block.type)) return null;
  const d = getBlockType(typeId).defaults;
  const lim = TYPE_LIMITS[typeId];
  return {
    type: typeId,
    duration: inRange(block.duration, lim.duration) ? block.duration : d.duration,
    rest: TYPE_HAS_REST[typeId]
      ? (TYPE_HAS_REST[block.type] && inRange(block.rest, [5, typeId === 'tabata' ? 300 : 600]) ? block.rest : d.rest ?? 0)
      : 0,
    rounds: typeId === 'amrap' ? 1 : inRange(block.rounds, lim.rounds) && block.type !== 'amrap' ? block.rounds : d.rounds ?? 1,
  };
};

export const MAX_BLOCK_NOTE_LENGTH = 200;

// Repos inséré automatiquement entre deux blocs (« Repos auto » du menu des
// blocs) : une minute, modifiable ensuite comme n'importe quel bloc.
export const AUTO_REST_SECONDS = 60;

// Entre deux blocs voisins, un repos manque si aucun des deux n'en est déjà un.
const needsRestBetween = (a, b) => a.type !== 'rest' && b.type !== 'rest';

/** Nombre de repos que « Repos auto » ajouterait (0 = rien à insérer). */
export const countAutoRestGaps = (blocks = []) => {
  let n = 0;
  for (let i = 1; i < blocks.length; i++) if (needsRestBetween(blocks[i - 1], blocks[i])) n += 1;
  return n;
};

/**
 * Les mêmes blocs avec un repos entre chaque paire de blocs voisins qui n'en a
 * pas déjà un (jamais avant le premier ni après le dernier, jamais deux repos
 * de suite). Les blocs existants ne sont pas touchés.
 */
export const insertAutoRests = (blocks = [], seconds = AUTO_REST_SECONDS) => {
  const out = [];
  blocks.forEach((block, i) => {
    if (i > 0 && needsRestBetween(blocks[i - 1], block)) {
      const rest = makeBlock('rest');
      rest.duration = seconds;
      out.push(rest);
    }
    out.push(block);
  });
  return out;
};

const range = (a, b, step = 1) => {
  const out = [];
  for (let i = a; i <= b; i += step) out.push(i);
  return out;
};

// Paliers progressifs (lib/timeRanges.js), comme sur l'accueil. La valeur
// déjà enregistrée dans le bloc est toujours gardée dans la roue : un mix
// créé avec l'ancien pas de 5s (125s, 305s...) ne doit pas perdre son réglage.
// AMRAP garde ses paliers de 30s, déjà adaptés à une durée d'endurance.
// Partagé entre app/mix-builder.js (EditBlockSheet) et
// components/common/ExerciseDetailSheet.js (type de chrono d'une étiquette du
// Planning, v15.1.0) — même grille de valeurs des deux côtés.
export const getRangesForType = (typeId, block) => {
  const d = block?.duration;
  const r = block?.rest;
  // Durée tapée au clavier (ex. 95 s) : elle reste dans la roue, comme pour REPOS.
  if (typeId === 'amrap') {
    const secs = range(60, 1800, 30);
    if (Number.isFinite(d) && d > 0 && !secs.includes(d)) secs.push(d);
    return { duration: secs.sort((a, b) => a - b), rest: [], rounds: [] };
  }
  // Un bloc REPOS se règle en minutes entières (1 à 5 min). Une durée déjà
  // enregistrée hors de ces paliers (ex. 90 s) reste dans la roue.
  if (typeId === 'rest') {
    const minutes = [60, 120, 180, 240, 300];
    if (Number.isFinite(d) && d > 0 && !minutes.includes(d)) minutes.push(d);
    return { duration: minutes.sort((a, b) => a - b), rest: [], rounds: [] };
  }
  if (typeId === 'tabata') return { duration: getTimeRange(5, 300, d), rest: getTimeRange(5, 300, r), rounds: range(1, 30) };
  if (typeId === 'basic') return { duration: [], rest: getTimeRange(5, 600, r), rounds: range(1, 30) };
  if (typeId === 'emom') return { duration: getTimeRange(10, 300, d), rest: [], rounds: range(1, 30) };
  return { duration: range(10, 300), rest: [], rounds: [] };
};
