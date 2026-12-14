// Comparatif des blocs d'un jour du planning (Premium, porte 'planning.compare').
// PUR (aucun import React Native ni AsyncStorage) : testable en Node. Les
// couleurs et libellés des groupes musculaires sont lus par l'écran
// (lib/exercises.js), ici on ne manipule que leurs ids.
//
// Ce qu'on sait d'une étiquette du planning : sa charge (kg, 0 = poids du corps),
// ses séries, son repos entre séries, et parfois un chrono réglé (timerConfig).
// Pas de répétitions : la « charge cumulée » est donc charge × séries, et le dit.
// Les durées suivent EXACTEMENT ce que donnerait « Lancer en MIX »
// (lib/planningMix.js) : chrono réglé tel quel, sinon un BASIC fait des séries
// et du repos de l'exercice, et 2 min de transition entre deux exercices.

import { getBlockDuration, getBlockType } from './mix-blocks';
import { PLANNING_MIX_REST_SECONDS, PLANNING_TIMER_TYPES } from './planningMix';

// À partir de combien de blocs dans un jour le comparatif a un sens.
export const COMPARE_MIN_BLOCKS = 2;

export const canCompareDay = (day) => (day?.blocks?.length ?? 0) >= COMPARE_MIN_BLOCKS;

// A, B, C… : le repère de chaque bloc sur tous les graphiques.
export const blockLetter = (index) => String.fromCharCode(65 + (index % 26));

const BASIC = getBlockType('basic').defaults; // { duration: 30, rest: 60, rounds: 3 }

const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);

/**
 * Chiffres d'une étiquette. `estimated` = la durée est une projection (travail
 * libre d'un BASIC, ou séries / repos pas encore réglés).
 */
export function tagStats(tag) {
  const cfg = tag?.timerConfig;
  const type = PLANNING_TIMER_TYPES.includes(cfg?.type) ? cfg.type : null;
  const weight = num(tag?.weight);
  const sets = num(tag?.sets) ?? (type ? num(cfg.rounds) : null);
  const tagRest = num(tag?.rest);

  let durationSeconds;
  let restSeconds;
  let estimated;
  if (type) {
    const block = {
      type,
      duration: num(cfg.duration) ?? getBlockType(type).defaults.duration ?? 0,
      rest: num(cfg.rest) ?? getBlockType(type).defaults.rest ?? 0,
      rounds: Math.max(1, num(cfg.rounds) ?? getBlockType(type).defaults.rounds ?? 1),
    };
    durationSeconds = getBlockDuration(block);
    // AMRAP et EMOM n'ont pas de repos minuté : tout compte comme effort.
    restSeconds = type === 'tabata' || type === 'basic' ? block.rest * (block.rounds - 1) : 0;
    estimated = type === 'basic';
  } else {
    // Pas de chrono réglé : le MIX généré en fera un BASIC. On reprend les
    // séries et le repos de l'exercice quand ils existent.
    const rounds = Math.max(1, sets ?? BASIC.rounds);
    const rest = tagRest ?? BASIC.rest;
    durationSeconds = getBlockDuration({ type: 'basic', duration: BASIC.duration, rest, rounds });
    restSeconds = rest * (rounds - 1);
    estimated = true;
  }

  const loaded = weight != null && weight > 0;
  return {
    id: tag?.id ?? null,
    label: tag?.label || 'Exercice',
    category: tag?.category ?? null,
    timerType: type,
    weight,
    sets,
    tonnage: loaded && sets ? weight * sets : 0,
    durationSeconds,
    restSeconds,
    estimated,
  };
}

/** Chiffres d'un bloc (et de chacune de ses étiquettes). */
export function blockStats(block, index = 0) {
  const tags = (block?.tags || []).map(tagStats);
  const transitions = Math.max(0, tags.length - 1) * PLANNING_MIX_REST_SECONDS;
  const sum = (key) => tags.reduce((s, t) => s + (t[key] || 0), 0);

  const muscleMap = new Map();
  tags.forEach((t) => {
    const id = t.category || '_none';
    const m = muscleMap.get(id) || { id, exercises: 0, sets: 0 };
    m.exercises += 1;
    m.sets += t.sets || 0;
    muscleMap.set(id, m);
  });
  const muscles = [...muscleMap.values()].sort((a, b) => b.sets - a.sets || b.exercises - a.exercises);

  const timerTypes = {};
  tags.forEach((t) => {
    const k = t.timerType || 'free';
    timerTypes[k] = (timerTypes[k] || 0) + 1;
  });

  const durationSeconds = sum('durationSeconds') + transitions;
  const restSeconds = sum('restSeconds') + transitions;
  const weights = tags.map((t) => t.weight).filter((w) => w != null && w > 0);

  return {
    id: block?.id ?? `blk_${index}`,
    name: block?.name || `Bloc ${blockLetter(index)}`,
    letter: blockLetter(index),
    index,
    archived: !!block?.archivedAt,
    exercises: tags.length,
    sets: sum('sets'),
    setsMissing: tags.filter((t) => !t.sets).length,
    tonnage: sum('tonnage'),
    maxWeight: weights.length ? Math.max(...weights) : 0,
    bodyweight: tags.filter((t) => t.weight === 0).length,
    durationSeconds,
    restSeconds,
    workSeconds: Math.max(0, durationSeconds - restSeconds),
    estimated: tags.length === 0 || tags.some((t) => t.estimated),
    muscles,
    timerTypes,
    tags,
  };
}

/**
 * Les mesures comparées, dans l'ordre d'affichage. `better` : 'high' = le plus
 * grand mène (pas un jugement : c'est le bloc « le plus » de cette mesure).
 */
export const COMPARE_METRICS = [
  { key: 'durationSeconds', label: 'Durée', short: 'DURÉE', kind: 'duration' },
  { key: 'exercises', label: 'Exercices', short: 'EXOS', kind: 'count' },
  { key: 'sets', label: 'Séries', short: 'SÉRIES', kind: 'count' },
  { key: 'tonnage', label: 'Charge cumulée', short: 'CHARGE', kind: 'kg' },
  { key: 'maxWeight', label: 'Charge max', short: 'MAX', kind: 'kg' },
  { key: 'restSeconds', label: 'Repos', short: 'REPOS', kind: 'duration' },
];

// Axes du radar « profil » : chaque bloc rapporté au plus grand du jour.
export const RADAR_METRICS = ['durationSeconds', 'exercises', 'sets', 'tonnage', 'maxWeight'];

export const metricOf = (key) => COMPARE_METRICS.find((m) => m.key === key) || COMPARE_METRICS[0];

/* ------------------------------------------------------------- formats --- */

const groupThousands = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// « 45 s », « 24 min », « 1h05 ».
export const formatCompareDuration = (seconds) => {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s === 0) return '0 min';
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
};

export const formatKg = (kg) => {
  if (!kg) return '0 kg';
  const rounded = Math.round(kg * 10) / 10;
  const txt = Number.isInteger(rounded) ? groupThousands(rounded) : String(rounded).replace('.', ',');
  return `${txt} kg`;
};

export const formatMetric = (key, value) => {
  const m = metricOf(key);
  if (m.kind === 'duration') return formatCompareDuration(value);
  if (m.kind === 'kg') return formatKg(value);
  return groupThousands(value || 0);
};

/* ------------------------------------------------------------ le jour --- */

// L'index du bloc qui mène sur une mesure, ou -1 si tous sont à 0 ou à égalité.
const leaderOf = (blocks, key) => {
  let best = -1;
  let bestValue = 0;
  let tie = false;
  blocks.forEach((b, i) => {
    const v = b[key] || 0;
    if (v > bestValue) {
      best = i;
      bestValue = v;
      tie = false;
    } else if (v === bestValue && v > 0) {
      tie = true;
    }
  });
  return tie ? -1 : best;
};

/** Répartition par groupe musculaire d'une liste de blocs (déjà calculés). */
export function musclesOf(blocks) {
  const map = new Map();
  blocks.forEach((b) =>
    b.muscles.forEach((m) => {
      const cur = map.get(m.id) || { id: m.id, exercises: 0, sets: 0, blocks: [] };
      cur.exercises += m.exercises;
      cur.sets += m.sets;
      cur.blocks.push(b.letter);
      map.set(m.id, cur);
    })
  );
  return [...map.values()].sort((a, b) => b.sets - a.sets || b.exercises - a.exercises);
}

/**
 * Tout le comparatif d'un jour : blocs, totaux, meneurs par mesure, muscles et
 * phrases « à retenir ». `labelOf(categoryId)` donne le nom lisible d'un groupe
 * (fourni par l'écran, pour rester pur).
 */
export function compareDay(day, { labelOf = (id) => id } = {}) {
  const blocks = (day?.blocks || []).map(blockStats);
  const total = (key) => blocks.reduce((s, b) => s + (b[key] || 0), 0);
  const totals = {
    blocks: blocks.length,
    exercises: total('exercises'),
    sets: total('sets'),
    tonnage: total('tonnage'),
    durationSeconds: total('durationSeconds'),
    restSeconds: total('restSeconds'),
    workSeconds: total('workSeconds'),
    maxWeight: Math.max(0, ...blocks.map((b) => b.maxWeight)),
    estimated: blocks.some((b) => b.estimated),
  };
  const leaders = {};
  COMPARE_METRICS.forEach((m) => {
    leaders[m.key] = leaderOf(blocks, m.key);
  });
  const muscles = musclesOf(blocks);
  // Les séries sont la bonne mesure du travail d'un muscle ; tant qu'aucune
  // n'est réglée, on compte les exercices.
  const muscleUnit = totals.sets > 0 ? 'sets' : 'exercises';

  return {
    blocks,
    totals,
    leaders,
    muscles,
    muscleUnit,
    insights: buildInsights({ blocks, totals, leaders, muscles, muscleUnit, labelOf }),
  };
}

// Valeurs du radar : chaque mesure rapportée au maximum du jour (0 à 1).
export function radarValues(blocks, block) {
  return RADAR_METRICS.map((key) => {
    const max = Math.max(0, ...blocks.map((b) => b[key] || 0));
    return max > 0 ? (block[key] || 0) / max : 0;
  });
}

const quote = (b) => `${b.letter} « ${b.name} »`;

function buildInsights({ blocks, totals, leaders, muscles, muscleUnit, labelOf }) {
  const out = [];

  // 1. Le plus long, et de combien.
  const li = leaders.durationSeconds;
  if (li >= 0) {
    const longest = blocks[li];
    const others = blocks.filter((_, i) => i !== li);
    const shortest = others.reduce((a, b) => (b.durationSeconds < a.durationSeconds ? b : a), others[0]);
    const ratio = shortest && shortest.durationSeconds > 0 ? longest.durationSeconds / shortest.durationSeconds : 0;
    out.push({
      icon: 'clock',
      text:
        ratio >= 1.5
          ? `${quote(longest)} est le plus long : ${formatCompareDuration(longest.durationSeconds)}, ${String(
              Math.round(ratio * 10) / 10
            ).replace('.', ',')} fois le bloc ${shortest.letter}.`
          : `${quote(longest)} est le plus long avec ${formatCompareDuration(longest.durationSeconds)}.`,
    });
  }

  // 2. Le plus chargé.
  const ti = leaders.tonnage;
  if (ti >= 0) {
    const b = blocks[ti];
    const share = totals.tonnage > 0 ? Math.round((b.tonnage / totals.tonnage) * 100) : 0;
    out.push({
      icon: 'dumbbell',
      text: `${quote(b)} porte ${share} % de la charge du jour (${formatKg(b.tonnage)} cumulés).`,
    });
  }

  // 3. Le groupe qui domine la journée.
  const unitTotal = muscleUnit === 'sets' ? totals.sets : totals.exercises;
  const top = muscles.find((m) => m.id !== '_none');
  if (top && unitTotal > 0) {
    const v = muscleUnit === 'sets' ? top.sets : top.exercises;
    const unit = muscleUnit === 'sets' ? 'séries' : 'exercices';
    out.push({
      icon: 'flame',
      text: `${labelOf(top.id)} domine ta journée : ${v} ${unit} sur ${unitTotal}.`,
    });
  }

  // 4. Un même groupe travaillé dans plusieurs blocs.
  const repeated = muscles.find((m) => m.id !== '_none' && m.blocks.length >= 2);
  if (repeated) {
    out.push({
      icon: 'repeat',
      text: `${labelOf(repeated.id)} revient dans ${repeated.blocks.length} blocs (${repeated.blocks.join(
        ', '
      )}) : garde de l'énergie pour le dernier.`,
    });
  }

  // 5. Poussée / tirage (pecs-triceps contre dos-biceps), en séries.
  const push = muscles.find((m) => m.id === 'pecs');
  const pull = muscles.find((m) => m.id === 'dos');
  if (muscleUnit === 'sets' && push && pull && push.sets > 0 && pull.sets > 0) {
    const r = push.sets / pull.sets;
    if (r >= 1.5 || r <= 1 / 1.5) {
      out.push({
        icon: 'scale',
        text:
          r > 1
            ? `Plus de poussée que de tirage : ${push.sets} séries pecs pour ${pull.sets} séries dos.`
            : `Plus de tirage que de poussée : ${pull.sets} séries dos pour ${push.sets} séries pecs.`,
      });
    } else {
      out.push({ icon: 'scale', text: `Poussée et tirage bien équilibrés : ${push.sets} séries pecs, ${pull.sets} séries dos.` });
    }
  }

  // 6. Ce qui reste estimé.
  const missing = blocks.filter((b) => b.setsMissing > 0);
  if (missing.length > 0) {
    out.push({
      icon: 'help',
      text: `${missing.length > 1 ? 'Les blocs' : 'Le bloc'} ${missing
        .map((b) => b.letter)
        .join(', ')} ${missing.length > 1 ? 'ont' : 'a'} des exercices sans séries réglées : leurs chiffres sont estimés.`,
    });
  }

  return out;
}
