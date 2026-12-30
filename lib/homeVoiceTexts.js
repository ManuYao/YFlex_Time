// ─────────────────────────────────────────────────────────────────────────
//  CE QUE DIT LA VOIX PENDANT UNE SÉANCE MAISON — c'est ICI qu'on change les phrases.
// ─────────────────────────────────────────────────────────────────────────
// Règle de l'utilisateur (27/12/2026, « très stricte ») : chaque phrase dit D'ABORD où en est la
// personne (tour, série, exercice, temps restant, « le dernier »), PUIS seulement le mot d'appui.
// La voix ne compte JAMAIS les répétitions : c'est le gros chiffre à l'écran qui compte.
//
// Deux styles, comme le coach des chronos : « Essentiel » (l'information seule) et « Motivant »
// (la même, suivie d'un mot court). « Détaillé » ajoute le nombre de répétitions.
// Une phrase reste courte (moins de 8 secondes à voix haute).
//
// Module PUR (aucun import React Native) : testable en Node (test-home-voice.mjs). Les imports ont
// l'extension « .js » pour Node, Metro l'accepte aussi.
import { spokenDuration } from './voiceTexts.js';

// Les mots d'appui du style Motivant. Une ligne = une variante.
export const HOME_VOICE_TAILS = {
  prepare: ['Bonne séance.', 'Mets-toi en place.'],
  work: ['Go !', 'À toi !', 'Départ !'],
  finalWork: ['Termine proprement !', 'Reste concentré !'],
  rest: ['Souffle.', 'Respire.', 'Récupère bien.'],
  rest10: ['Prépare-toi.', 'Reviens en position.'],
  half: ['Garde ce rythme.', 'Reste régulier.'],
  last10: ['Tiens bon.', "Jusqu'au bout."],
  end: ['Bravo !', 'Bien joué !'],
};

// Exercice tenu un temps : « Moitié » seulement s'il est long, « 10 secondes » s'il dure assez.
export const HALF_FROM_SECONDS = 40;
export const LAST10_FROM_SECONDS = 20;
// « Reprise dans 10 secondes » : seulement après un repos assez long.
const REST10_FROM_MS = 15000;

const lastTail = {};
const tail = (key, random) => {
  const list = HOME_VOICE_TAILS[key];
  const pool = list.length > 1 ? list.filter((t) => t !== lastTail[key]) : list;
  const chosen = pool[Math.floor(random() * pool.length)];
  lastTail[key] = chosen;
  return chosen;
};

// Les signes que la voix du téléphone lirait mal.
export const spokenName = (item) => item.name.replace('&', 'and');

const spokenTarget = (item) => (item.kind === 'time' ? spokenDuration(item.target) : `${item.target} fois`);

// « Squats » ou « Squats, 12 fois ». La durée d'un exercice tenu est toujours utile.
const named = (item, detail) =>
  detail === 'detailed' || item.kind === 'time' ? `${spokenName(item)}, ${spokenTarget(item)}` : spokenName(item);

// « Tour 2 sur 3. », « Dernière série. »… au début d'une série.
const workPlace = (session, i) => {
  const step = session.steps[i];
  const last = i === session.steps.length - 1;
  if (session.format === 'tours') {
    if (last) return 'Dernier tour, dernier exercice.';
    return step.group === session.turns - 1 ? 'Dernier tour.' : `Tour ${step.group + 1} sur ${session.turns}.`;
  }
  if (last) return 'Dernière série de la séance.';
  // Un nouvel exercice : on dit d'abord lequel dans la séance.
  const exercise =
    step.n === 0 && session.items.length > 1 ? `Exercice ${step.group + 1} sur ${session.items.length}. ` : '';
  return exercise + (step.n === session.turns - 1 ? 'Dernière série.' : `Série ${step.n + 1} sur ${session.turns}.`);
};

// Au début du repos qui suit la série `i` : ce qui vient d'être fait.
const restPlace = (session, i) => {
  const step = session.steps[i];
  if (session.format === 'tours') {
    if (step.long) return `Tour ${step.group + 1} sur ${session.turns} terminé.`;
    return step.group === session.turns - 1 ? 'Dernier tour.' : `Tour ${step.group + 1} sur ${session.turns}.`;
  }
  if (step.long) return `Exercice ${step.group + 1} sur ${session.items.length} terminé.`;
  return `Série ${step.n + 1} sur ${session.turns} faite.`;
};

// … puis ce qui arrive, avec « le dernier » quand c'est le cas.
const restNext = (session, i, detail) => {
  const step = session.steps[i];
  const next = session.steps[i + 1];
  const name = named(next.item, detail);
  const lastStep = i + 1 === session.steps.length - 1;
  if (session.format === 'tours') {
    if (lastStep) return `Ensuite, le dernier exercice : ${name}.`;
    if (step.long && next.group === session.turns - 1) return `Ensuite, le dernier tour : ${name}.`;
    return `Ensuite : ${name}.`;
  }
  if (lastStep) return 'Ensuite, la dernière série de la séance.';
  if (step.long) {
    return next.group === session.items.length - 1 ? `Ensuite, le dernier exercice : ${name}.` : `Ensuite : ${name}.`;
  }
  return next.n === session.turns - 1 ? 'Ensuite, la dernière série.' : `Ensuite, série ${next.n + 1}.`;
};

const preparePlace = (session, detail) => {
  const n = session.items.length;
  const first = named(session.steps[0].item, detail);
  if (session.format === 'tours') {
    return n > 1
      ? `${session.turns} tours de ${n} exercices. Premier : ${first}.`
      : `${session.turns} tours. Exercice : ${first}.`;
  }
  return n > 1
    ? `${n} exercices, ${session.turns} séries chacun. Premier : ${first}.`
    : `${session.turns} séries. Exercice : ${first}.`;
};

/**
 * La phrase d'un moment de la séance, ou '' s'il n'y a rien à dire.
 * @param {'prepare'|'work'|'rest'|'rest10'|'half'|'last10'|'end'} moment
 * @param {object} session  buildHomeSession()
 * @param {number} i        série en cours ; pour 'rest' et 'rest10', celle qui vient de finir
 * @param {{style?: string, detail?: string, random?: () => number}} [options]
 */
export const homeLine = (moment, session, i = 0, { style = 'essential', detail = 'discreet', random = Math.random } = {}) => {
  const motivating = style === 'motivating';
  const withTail = (info, key) => (motivating ? `${info} ${tail(key, random)}` : info);
  const step = session.steps[i];
  switch (moment) {
    case 'prepare':
      // Essentiel : l'exercice et le nombre de tours, rien d'autre (demande du 29/12/2026).
      if (!motivating) {
        return `${spokenName(session.steps[0].item)}, ${session.turns} ${session.format === 'tours' ? 'tours' : 'séries'}.`;
      }
      return withTail(preparePlace(session, detail), 'prepare');
    case 'work': {
      const line = `${workPlace(session, i)} ${named(step.item, detail)}.`;
      return withTail(line, i === session.steps.length - 1 ? 'finalWork' : 'work');
    }
    case 'rest': {
      if (!session.steps[i + 1]) return '';
      const line = `${restPlace(session, i)} Repos, ${spokenDuration(step.restSeconds)}. ${restNext(session, i, detail)}`;
      // La phrase d'une fin de tour est déjà longue : pas de mot en plus.
      return step.long ? line : withTail(line, 'rest');
    }
    case 'rest10': {
      const next = session.steps[i + 1];
      if (!next) return '';
      const last = i + 1 === session.steps.length - 1;
      return withTail(
        `Reprise dans 10 secondes${last ? ', le dernier' : ''} : ${spokenName(next.item)}.`,
        'rest10'
      );
    }
    case 'half':
      return withTail(`Moitié. Encore ${spokenDuration(Math.round(step.item.target / 2))}.`, 'half');
    case 'last10':
      return withTail('10 secondes.', 'last10');
    case 'end':
      return withTail('Séance terminée.', 'end');
    default:
      return '';
  }
};

/**
 * Le repère de temps à dire entre deux instants de l'horloge (`prevMs` → `ms`), ou null. Un passage
 * ne se dit qu'une fois, et se redit si du repos est ajouté puis le seuil repassé.
 */
export const homeTickCue = ({ phase, item, totalMs, prevMs, ms }) => {
  const crossed = (leftMs) => totalMs - prevMs > leftMs && totalMs - ms <= leftMs;
  if (phase === 'rest') return totalMs >= REST10_FROM_MS && crossed(10000) ? 'rest10' : null;
  // Les exercices qui se comptent : la voix se tait.
  if (phase !== 'work' || item.kind !== 'time') return null;
  if (item.target >= HALF_FROM_SECONDS && crossed(totalMs / 2)) return 'half';
  if (item.target >= LAST10_FROM_SECONDS && crossed(10000)) return 'last10';
  return null;
};

// ───────────── Les étirements ─────────────
// Même règle : d'abord où l'on en est, puis seulement le mot d'appui.
/** `step` = une étape de stretchSteps() ; `name` = le nom de l'étirement ; step absent = c'est fini. */
export const stretchLine = (step, name, { style } = {}) => {
  if (!step) return style === 'motivant' ? 'Étirements terminés. Bravo !' : 'Étirements terminés.';
  const tail = style === 'motivant' ? ' Respire.' : '';
  if (step.side === 1) return `Étirement ${step.rank} sur ${step.total}, deuxième côté.${tail}`;
  const place = step.rank === step.total && step.total > 1 ? 'Dernier étirement' : `Étirement ${step.rank} sur ${step.total}`;
  return `${place}. ${name}.${step.side === 0 ? ' Premier côté.' : ''}${tail}`;
};
