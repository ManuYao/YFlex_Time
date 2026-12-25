import { resolveBlockRole } from './blockRoles';
import { DEFAULT_REST_LABEL, getBlockType } from './mix-blocks';

// Nom affiché d'un bloc de MIX : son nom, sinon le nom FRANÇAIS de son type
// (« REPOS », pas l'id interne « rest » qui s'affichait « REST »).
const blockName = (b) => b.label || getBlockType(b.type)?.name || b.type;

const getStat = (timer, key) => {
  const stat = timer.stats.find((s) => s.key === key);
  return stat ? stat.value : null;
};

const blockToTimer = (block) => {
  const id = block.type;
  if (id === 'amrap') {
    return {
      id,
      stats: [
        { key: 'duration', value: Math.max(1, Math.round(block.duration / 60)) },
      ],
      _exactTotal: block.duration,
    };
  }
  if (id === 'tabata') {
    return {
      id,
      stats: [
        { key: 'work', value: block.duration },
        { key: 'rest', value: block.rest || 0 },
        { key: 'rounds', value: Math.max(1, block.rounds || 1) },
      ],
    };
  }
  if (id === 'basic') {
    return {
      id,
      stats: [
        { key: 'rest', value: block.rest || 0 },
        { key: 'rounds', value: Math.max(1, block.rounds || 1) },
      ],
    };
  }
  if (id === 'emom') {
    return {
      id,
      stats: [
        { key: 'interval', value: block.duration },
        { key: 'rounds', value: Math.max(1, block.rounds || 1) },
      ],
    };
  }
  return null;
};

// Pour un bloc BASIC, `duration` n'est qu'une ESTIMATION du travail par tour
// (le vrai travail est libre, contrôlé par restTriggers) : le total qui en
// sort sert de projection tant que le tour n'est pas réellement terminé, et
// de secours pour les tours pas encore atteints (voir mix() plus bas).
// TABATA et BASIC n'ont PAS de repos après leur dernier tour (comme le chrono
// autonome : il se termine sur le dernier effort) : le bloc suivant — un vrai
// bloc REPOS du MIX, ou un autre exercice — démarre tout de suite. Avant, le
// repos final du TABATA était compté en plus, et on enchaînait son propre
// repos PUIS le repos du MIX (retour utilisateur du 06/10/2026).
// ⚠️ Même formule dans lib/mix-blocks.js (getBlockDuration) et
// lib/timers-config.js (poids du déroulé) : les garder alignées.
const blockDuration = (block) => {
  const rounds = Math.max(1, block.rounds || 1);
  if (block.type === 'tabata' || block.type === 'basic') {
    const rest = block.rest || 0;
    return Math.max(0, (block.duration + rest) * rounds - rest);
  }
  return block.duration * rounds;
};

// Découpes de la barre de progression globale (TopBar de app/running.js) :
// une marque par frontière de phase, exprimée en fraction de l'objectif
// total. 0 et 1 sont exclus — ce sont les bords de la barre, pas des
// découpes. Au-delà de MAX_MARKERS la barre deviendrait un damier illisible
// (EMOM 60 tours), on n'en garde qu'une sur n.
const MAX_MARKERS = 40;

const markers = (list) => {
  const clean = list.filter((v) => v > 0.002 && v < 0.998);
  if (clean.length <= MAX_MARKERS) return clean;
  const step = Math.ceil(clean.length / MAX_MARKERS);
  return clean.filter((_, i) => i % step === step - 1);
};

// Frontières régulières : rounds - 1 découpes réparties à intervalles égaux.
const roundMarkers = (rounds) => {
  const out = [];
  for (let r = 1; r < rounds; r++) out.push(r / rounds);
  return markers(out);
};

const amrap = (timer, elapsed) => {
  const totalSec = getStat(timer, 'duration') * 60;
  const left = Math.max(0, totalSec - elapsed);
  const isComplete = left <= 0;
  return {
    phase: 'amrap',
    phaseLabel: 'AMRAP',
    phaseSecondsTotal: totalSec,
    phaseSecondsLeft: left,
    currentRound: null,
    totalRounds: null,
    roundLabel: '∞',
    totalSecondsTarget: totalSec,
    totalProgress: Math.min(1, elapsed / totalSec),
    ringProgress: 1 - left / totalSec,
    isComplete,
    // Une seule phase : rien à découper.
    phaseMarkers: [],
    // Même déroulé court que sur l'accueil (getTimerPhases, lib/timers-config.js).
    phasesList: [
      { label: `${Math.round(totalSec / 60)} MIN NON-STOP`, status: isComplete ? 'done' : 'current' },
      { label: 'BILAN', status: isComplete ? 'current' : 'todo' },
    ],
  };
};

// New manual BASIC: infinite WORK chrono, user taps "Fin du travail" to start REST,
// REST auto-returns to WORK ; fin au dernier « Fin du travail », ou plus tôt par « Quitter ».
// ctx = { restTriggers: number[] }  // elapsed seconds at each "Fin du travail" tap
const basic = (timer, elapsed, ctx) => {
  const rest = getStat(timer, 'rest');
  const rounds = Math.max(1, getStat(timer, 'rounds') ?? 1);
  const triggers = ((ctx && ctx.restTriggers) || [])
    .slice()
    .sort((a, b) => a - b);

  // Le trigger du DERNIER tour termine directement la séance, sans repos :
  // il n'y a plus rien à récupérer avant une fois le tour final tapé (même
  // logique que tabata() plus bas pour la même raison).
  if (triggers.length >= rounds) {
    return {
      phase: 'fini',
      phaseLabel: 'TERMINÉ',
      phaseSecondsTotal: 0,
      phaseSecondsLeft: 0,
      currentRound: rounds,
      totalRounds: rounds,
      roundLabel: `${rounds}/${rounds}`,
      totalSecondsTarget: elapsed,
      totalProgress: 1,
      ringProgress: 1,
      isComplete: true,
      countDirection: 'down',
      phaseMarkers: roundMarkers(rounds),
      phasesList: [
        { label: 'TRAVAIL', status: 'done', type: 'work' },
        { label: 'REPOS', status: 'done', type: 'rest' },
      ],
    };
  }

  let serieIndex = 0;
  let workStart = 0;
  let inRest = false;
  let restTriggerTime = null;

  for (let i = 0; i < triggers.length; i++) {
    const t = triggers[i];
    const restEnd = t + rest;
    if (elapsed < t) {
      break;
    }
    if (elapsed < restEnd) {
      inRest = true;
      restTriggerTime = t;
      serieIndex = i;
      break;
    }
    workStart = restEnd;
    serieIndex = i + 1;
  }

  if (inRest) {
    const phaseLeft = Math.max(0, restTriggerTime + rest - elapsed);
    const currentRound = serieIndex + 1;
    return {
      phase: 'repos',
      phaseLabel: `REPOS ${currentRound}`,
      phaseSecondsTotal: rest,
      phaseSecondsLeft: phaseLeft,
      currentRound,
      totalRounds: rounds,
      roundLabel: `${currentRound}/${rounds}`,
      totalSecondsTarget: 0,
      totalProgress: (serieIndex + (1 - phaseLeft / rest)) / rounds,
      ringProgress: 1 - phaseLeft / rest,
      isComplete: false,
      countDirection: 'down',
      // BASIC n'a pas de durée cible : la barre globale avance par tour, donc
      // ses découpes sont les tours, pas les phases travail/repos.
      phaseMarkers: roundMarkers(rounds),
      phasesList: [
        { label: 'TRAVAIL', status: 'done', type: 'work' },
        { label: 'REPOS', status: 'current', type: 'rest' },
      ],
    };
  }

  const workElapsed = Math.max(0, elapsed - workStart);
  const currentRound = serieIndex + 1;
  return {
    phase: 'travail',
    phaseLabel: `TRAVAIL ${currentRound}`,
    phaseSecondsTotal: 60,
    phaseSecondsLeft: workElapsed, // hijacked: count-up display value
    currentRound,
    totalRounds: rounds,
    roundLabel: `${currentRound}/${rounds}`,
    totalSecondsTarget: 0,
    totalProgress: serieIndex / rounds,
    ringProgress: (workElapsed % 60) / 60,
    isComplete: false,
    countDirection: 'up',
    phaseMarkers: roundMarkers(rounds),
    phasesList: [
      { label: 'TRAVAIL', status: 'current', type: 'work' },
      { label: 'REPOS', status: 'todo', type: 'rest' },
    ],
  };
};

const emom = (timer, elapsed) => {
  const interval = getStat(timer, 'interval');
  const rounds = getStat(timer, 'rounds');
  const totalSec = interval * rounds;
  const isComplete = elapsed >= totalSec;

  const currentRound = Math.min(rounds, Math.floor(elapsed / interval) + 1);
  const intoPhase = elapsed - (currentRound - 1) * interval;
  const phaseLeft = isComplete ? 0 : Math.max(0, interval - intoPhase);

  const phasesList = [];
  for (let r = 1; r <= rounds; r++) {
    let status = 'todo';
    if (isComplete || r < currentRound) status = 'done';
    else if (r === currentRound) status = 'current';
    phasesList.push({ label: `T${r}`, status });
  }

  return {
    phase: 'emom',
    phaseLabel: `TOUR ${isComplete ? rounds : currentRound}`,
    phaseSecondsTotal: interval,
    phaseSecondsLeft: phaseLeft,
    currentRound: isComplete ? rounds : currentRound,
    totalRounds: rounds,
    roundLabel: `${isComplete ? rounds : currentRound}/${rounds}`,
    totalSecondsTarget: totalSec,
    totalProgress: Math.min(1, elapsed / totalSec),
    ringProgress: isComplete ? 1 : intoPhase / interval,
    isComplete,
    phaseMarkers: roundMarkers(rounds),
    phasesList,
  };
};

const tabata = (timer, elapsed) => {
  const work = getStat(timer, 'work');
  const rest = getStat(timer, 'rest');
  const rounds = getStat(timer, 'rounds');
  const cycle = work + rest;
  // Pas de repos après le DERNIER tour — rien à récupérer une fois le
  // dernier travail terminé, la séance se termine directement dessus au
  // lieu de traîner un repos superflu (qui laissait le bouton Skip affiché
  // à la fin au lieu de terminer automatiquement).
  const totalSec = cycle * (rounds - 1) + work;
  const isComplete = elapsed >= totalSec;

  const currentRound = Math.min(rounds, Math.floor(elapsed / cycle) + 1);
  const intoCycle = elapsed - (currentRound - 1) * cycle;
  const inWork = intoCycle < work;
  const phaseTotal = inWork ? work : rest;
  const phaseLeft = isComplete
    ? 0
    : inWork
    ? work - intoCycle
    : cycle - intoCycle;

  // Une découpe à chaque bascule travail→repos et repos→travail. Le dernier
  // travail tombe pile sur la fin de la barre : markers() l'écarte.
  const cuts = [];
  for (let r = 1; r <= rounds; r++) {
    cuts.push(((r - 1) * cycle + work) / totalSec);
    if (r < rounds) cuts.push((r * cycle) / totalSec);
  }

  const phasesList = [];
  for (let r = 1; r <= rounds; r++) {
    let workStatus = 'todo';
    let restStatus = 'todo';
    if (isComplete || r < currentRound) {
      workStatus = 'done';
      restStatus = 'done';
    } else if (r === currentRound) {
      workStatus = inWork ? 'current' : 'done';
      restStatus = inWork ? 'todo' : 'current';
    }
    phasesList.push({ label: 'T', status: workStatus, type: 'work' });
    if (r < rounds) phasesList.push({ label: 'R', status: restStatus, type: 'rest' });
  }

  return {
    phase: inWork ? 'travail' : 'repos',
    phaseLabel: inWork ? 'TRAVAIL' : 'REPOS',
    phaseSecondsTotal: phaseTotal,
    phaseSecondsLeft: Math.max(0, phaseLeft),
    currentRound: isComplete ? rounds : currentRound,
    totalRounds: rounds,
    roundLabel: `${isComplete ? rounds : currentRound}/${rounds}`,
    totalSecondsTarget: totalSec,
    totalProgress: Math.min(1, elapsed / totalSec),
    ringProgress: isComplete ? 1 : 1 - Math.max(0, phaseLeft) / phaseTotal,
    isComplete,
    phaseMarkers: markers(cuts),
    phasesList,
  };
};

const restBlock = (block, elapsedInBlock) => {
  const total = block.duration;
  const left = Math.max(0, total - elapsedInBlock);
  const isComplete = left <= 0;
  return {
    phase: 'repos',
    phaseLabel: 'REPOS',
    phaseSecondsTotal: total,
    phaseSecondsLeft: left,
    currentRound: 1,
    totalRounds: 1,
    roundLabel: '1/1',
    totalSecondsTarget: total,
    totalProgress: Math.min(1, elapsedInBlock / total),
    ringProgress: 1 - left / total,
    isComplete,
    phaseMarkers: [],
    phasesList: [{ label: 'REPOS', status: isComplete ? 'done' : 'current', type: 'rest' }],
  };
};

// ctx = { basicTriggers: { [blockId]: number[] } } — un bloc BASIC dans un
// MIX est un vrai BASIC manuel (basic() ci-dessus), pas un décompte
// automatique : ses triggers sont ceux enregistrés pour CE bloc précis
// (plusieurs BASIC dans le même MIX ont chacun leur propre liste).
const subStateForBlock = (block, elapsedInBlock, ctx) => {
  if (block.type === 'rest') return restBlock(block, elapsedInBlock);
  const inner = blockToTimer(block);
  if (!inner) return null;
  if (block.type === 'amrap') {
    const total = inner._exactTotal;
    const left = Math.max(0, total - elapsedInBlock);
    const isComplete = left <= 0;
    return {
      phase: 'amrap',
      phaseLabel: 'AMRAP',
      phaseSecondsTotal: total,
      phaseSecondsLeft: left,
      currentRound: null,
      totalRounds: null,
      roundLabel: '∞',
      totalSecondsTarget: total,
      totalProgress: Math.min(1, elapsedInBlock / total),
      ringProgress: 1 - left / total,
      isComplete,
      phaseMarkers: [],
      phasesList: [{ label: 'AMRAP', status: isComplete ? 'done' : 'current' }],
    };
  }
  if (block.type === 'basic') {
    const triggers = (ctx?.basicTriggers?.[block.id]) || [];
    return basic(inner, elapsedInBlock, { restTriggers: triggers });
  }
  return computeState(inner, elapsedInBlock);
};

// Durée d'un bloc pour situer le curseur du MIX : fixe pour tout bloc
// normal, mais pour un BASIC déjà entièrement joué (tous ses tours ont un
// trigger réel), on retient la durée RÉELLEMENT consommée plutôt que
// l'estimation de blockDuration() — sinon un utilisateur plus lent ou plus
// rapide que l'estimation verrait le curseur du MIX rester coincé sur ce
// bloc, ou au contraire en repartir avant que ses tours ne soient faits.
const liveBlockDuration = (block, ctx) => {
  if (block.type !== 'basic') return blockDuration(block);
  const rounds = Math.max(1, block.rounds || 1);
  const triggers = ctx?.basicTriggers?.[block.id];
  if (triggers && triggers.length >= rounds) {
    return triggers.slice().sort((a, b) => a - b)[rounds - 1];
  }
  return blockDuration(block); // estimation, tant que le bloc n'est pas fini pour de vrai
};

const mix = (timer, elapsed, ctx) => {
  const blocks = timer._mix?.blocks || [];
  if (blocks.length === 0) {
    return {
      phase: '',
      phaseLabel: 'MIX VIDE',
      phaseSecondsTotal: 0,
      phaseSecondsLeft: 0,
      currentRound: 0,
      totalRounds: 0,
      roundLabel: '—',
      totalSecondsTarget: 0,
      totalProgress: 0,
      ringProgress: 0,
      isComplete: true,
      phaseMarkers: [],
      phasesList: [],
    };
  }

  const totalSec = blocks.reduce((acc, b) => acc + liveBlockDuration(b, ctx), 0);

  // Un bloc normal a une durée fixe : le curseur avance par simple addition.
  // Un bloc BASIC est manuel — sa durée réelle n'est connue qu'une fois ses
  // `rounds` triggers enregistrés (voir handleEndWork dans app/running.js) ;
  // tant que ce n'est pas le cas, il reste le bloc courant quel que soit le
  // temps écoulé, aussi loin que l'estimation se trompe dans un sens ou
  // l'autre. ⚠️ `isComplete` NE PEUT PAS se déduire de `elapsed >= totalSec`
  // seul (comme avant BASIC) : `totalSec` contient une ESTIMATION tant qu'un
  // BASIC n'est pas fini pour de vrai, et l'estimation peut être dépassée
  // sans que la personne ait fini ses tours. `isComplete` = la boucle a pu
  // traverser tous les blocs sans en trouver un qui ne soit pas fini.
  let cursor = 0;
  let currentIndex = blocks.length - 1;
  let currentBlock = blocks[currentIndex];
  let elapsedInBlock = liveBlockDuration(currentBlock, ctx);
  let isComplete = true;

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'basic') {
      const rounds = Math.max(1, b.rounds || 1);
      const triggers = (ctx?.basicTriggers?.[b.id] || []).slice().sort((x, y) => x - y);
      const localElapsed = Math.max(0, elapsed - cursor);
      const finished = triggers.length >= rounds && localElapsed >= triggers[rounds - 1];
      if (!finished) {
        currentIndex = i;
        currentBlock = b;
        elapsedInBlock = localElapsed;
        isComplete = false;
        break;
      }
      cursor += triggers[rounds - 1];
    } else {
      const dur = blockDuration(b);
      if (elapsed < cursor + dur) {
        currentIndex = i;
        currentBlock = b;
        elapsedInBlock = elapsed - cursor;
        isComplete = false;
        break;
      }
      cursor += dur;
    }
  }

  const sub = subStateForBlock(currentBlock, elapsedInBlock, ctx) || {};

  const phasesList = blocks.map((b, i) => ({
    label: blockName(b).slice(0, 6).toUpperCase(),
    type: b.type,
    status: isComplete || i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'todo',
  }));

  // Un MIX découpe sa barre par bloc, pas par phase interne : c'est
  // l'enchaînement des blocs que l'utilisateur suit du regard.
  const blockCuts = [];
  let cut = 0;
  for (const b of blocks) {
    cut += liveBlockDuration(b, ctx);
    blockCuts.push(cut / totalSec);
  }

  // Filet de sécurité : blockDuration() ne compte plus de repos après le
  // dernier tour d'un TABATA (le bloc finit sur son dernier effort), donc ce
  // cas ne devrait plus se produire. Il reste pour un écart d'arrondi : si le
  // moteur du sous-bloc se dit « terminé » alors que du temps reste, ce temps
  // s'affiche comme un compte à rebours au lieu de 00.
  const blockTotal = blockDuration(currentBlock);
  const blockLeft = Math.max(0, blockTotal - elapsedInBlock);
  const trailing = !isComplete && !!sub.isComplete && blockLeft > 0;
  const nextBlock = blocks[currentIndex + 1] || null;

  // Compte des blocs d'exercice (hors repos), voir roundLabel plus bas.
  let exerciseTotal = 0;
  let exerciseDone = 0;
  blocks.forEach((b, i) => {
    if (b.type === 'rest') return;
    exerciseTotal += 1;
    if (i <= currentIndex) exerciseDone += 1;
  });
  const exerciseIndex = Math.max(1, exerciseDone);

  // Les tours DU BLOC (« TRAVAIL 1/3 ») : en MIX, le haut de l'écran dit où on
  // en est entre les blocs (B 1/19), donc sans ça on ne savait jamais combien
  // de tours il restait dans l'exercice en cours. Un libellé qui finit déjà
  // par un numéro (BASIC, EMOM) reçoit seulement le total ; sinon on ajoute
  // « n/total ». Un bloc d'un seul tour (ou fini) ne change rien.
  const subLabel = sub.phaseLabel || '—';
  const hasBlockRounds = !sub.isComplete && sub.totalRounds > 1 && sub.currentRound >= 1;
  const blockSubLabel = !hasBlockRounds
    ? subLabel
    : /\d+$/.test(subLabel)
    ? `${subLabel}/${sub.totalRounds}`
    : `${subLabel} ${sub.currentRound}/${sub.totalRounds}`;
  // Un bloc repos sans nom (ou simplement nommé « Repos », son nom par défaut)
  // afficherait « REPOS · REPOS » : son sous-libellé suffit.
  const composedLabel =
    currentBlock.type === 'rest' &&
    (!currentBlock.label || currentBlock.label.trim().toLowerCase() === DEFAULT_REST_LABEL.toLowerCase())
      ? blockSubLabel
      : `${blockName(currentBlock).toUpperCase()} · ${blockSubLabel}`;

  return {
    phase: 'mix',
    // Le bloc courant a sa propre phase interne (un TABATA dans un MIX
    // alterne travail et repos). Sans la remonter, le seul moyen de savoir
    // qu'on est en inter-série serait de parser `composedLabel`.
    subPhase: sub.phase || '',
    blockRole: resolveBlockRole(currentBlock),
    phaseLabel: composedLabel,
    phaseSecondsTotal: sub.phaseSecondsTotal ?? 0,
    phaseSecondsLeft: isComplete ? 0 : trailing ? blockLeft : sub.phaseSecondsLeft ?? 0,
    currentRound: currentIndex + 1,
    totalRounds: blocks.length,
    // Détail du bloc pour le coach vocal (lib/voiceCues.js) : nom de
    // l'exercice, tours À L'INTÉRIEUR du bloc, temps restant du bloc, et
    // bloc suivant — pour annoncer « Ensuite : Burpees » sans l'écran.
    blockLabel: currentBlock.label || '',
    blockType: currentBlock.type,
    // Id + temps écoulé DANS le bloc courant : app/running.js s'en sert pour
    // enregistrer le trigger « Fin du travail » d'un bloc BASIC au bon
    // endroit (plusieurs BASIC dans le même MIX ont chacun leurs triggers).
    blockId: currentBlock.id,
    blockElapsed: elapsedInBlock,
    blockSecondsTotal: blockTotal,
    blockSecondsLeft: isComplete ? 0 : blockLeft,
    // Un bloc BASIC en travail est un vrai compte-qui-monte (basic() ci-
    // dessus) : sans le remonter, running.js ne saurait pas qu'il faut
    // afficher "Fin du travail" au lieu de "Passer" (même logique que le
    // BASIC autonome, généralisée ici au sous-bloc du MIX).
    countDirection: sub.countDirection,
    subRound: sub.currentRound ?? null,
    subTotalRounds: sub.totalRounds ?? null,
    // `rounds` / `seconds` servent à l'écriture « ENSUITE » d'app/running.js
    // pendant un repos (le coach vocal, lui, n'utilise que label/type/weight).
    nextBlock: nextBlock
      ? {
          label: nextBlock.label || '',
          type: nextBlock.type,
          weight: nextBlock.weight || 0,
          rounds: Math.max(1, nextBlock.rounds || 1),
          seconds: nextBlock.type === 'rest' ? 0 : blockDuration(nextBlock),
        }
      : null,
    // Seuls les blocs d'EXERCICE se comptent : un bloc repos est un repos, pas
    // un bloc (« B 3/10 », pas « B 6/19 »). Pendant un repos, on garde le
    // numéro du dernier exercice fait ; avant le premier, on annonce le 1er.
    exerciseIndex,
    exerciseTotal,
    roundLabel:
      exerciseTotal > 0
        ? `B ${exerciseIndex}/${exerciseTotal}`
        : `B ${currentIndex + 1}/${blocks.length}`,
    totalSecondsTarget: totalSec,
    totalProgress: Math.min(1, elapsed / totalSec),
    ringProgress: isComplete
      ? 1
      : trailing
      ? 1 - blockLeft / (sub.phaseSecondsTotal || blockLeft)
      : sub.ringProgress ?? 0,
    isComplete,
    phaseMarkers: markers(blockCuts),
    phasesList,
  };
};

// Le repos (l'inter-série) est marqué d'un seul endroit plutôt que dans
// chaque `return` des moteurs : un mode qui oublierait le drapeau passerait
// silencieusement pour "toujours en travail". AMRAP et EMOM n'ont aucune
// phase de repos par construction, ils restent donc à false.
const restingPhase = (state) => {
  if (!state || state.isComplete) return false;
  if (state.phase === 'mix') return state.subPhase === 'repos';
  return state.phase === 'repos';
};

export const computeState = (timer, secondsElapsed, ctx) => {
  const state = (() => {
    switch (timer.id) {
      case 'amrap':
        return amrap(timer, secondsElapsed);
      case 'basic':
        return basic(timer, secondsElapsed, ctx);
      case 'emom':
        return emom(timer, secondsElapsed);
      case 'tabata':
        return tabata(timer, secondsElapsed);
      case 'mix':
        return mix(timer, secondsElapsed, ctx);
      default:
        return null;
    }
  })();

  if (!state) return null;
  return { ...state, isRest: restingPhase(state) };
};

export const skipToNextPhaseElapsed = (timer, currentElapsed, ctx) => {
  const state = computeState(timer, currentElapsed, ctx);
  if (!state || state.isComplete) return currentElapsed;
  // BASIC work (autonome ou bloc de MIX) est un compte-qui-monte infini :
  // skip est un no-op, on utilise "Fin du travail" à la place.
  if (state.countDirection === 'up') return currentElapsed;
  return currentElapsed + state.phaseSecondsLeft;
};

export const computeTotalDuration = (timer) => {
  const state = computeState(timer, 0);
  return state ? state.totalSecondsTarget : 0;
};

// Comme computeTotalDuration, mais avec un repli pour le BASIC autonome, dont
// le travail est manuel par nature : `basic()` renvoie toujours 0 comme cible
// (aucune borne connue à l'avance), contrairement à un bloc BASIC de MIX qui,
// lui, porte une estimation de travail par tour. Un BASIC autonome n'a que
// `rest` et `rounds` dans ses stats (pas de `work`) — c'est le seul repère
// "normal" quantifiable, même s'il ignore le temps de travail réel. Sert à
// lib/history.js (isEarlyQuit) pour juger un abandon relativement à CE que ce
// timer précis devait normalement durer.
export const computeExpectedDuration = (timer) => {
  const total = computeTotalDuration(timer);
  if (total > 0 || timer.id !== 'basic') return total;
  const rest = getStat(timer, 'rest') || 0;
  const rounds = Math.max(1, getStat(timer, 'rounds') ?? 1);
  return rest * rounds;
};

// Cœur du calcul BASIC (travail/repos réels reconstruits depuis les
// triggers manuels de "Fin du travail") — partagé entre le BASIC autonome
// et un bloc BASIC dans un MIX, seule la source de `elapsedSeconds`/
// `triggers` change (global pour l'un, local au bloc pour l'autre).
const basicRoundStats = (rest, totalRounds, triggers, elapsedIn) => {
  // La séance ne peut pas finir AVANT son dernier « Fin du travail » : si le
  // temps reçu est plus court (secondes sautées retirées, arrondi à l'entier
  // inférieur), on s'aligne sur le dernier appui — sinon le travail juste
  // avant lui était rogné.
  const elapsedSeconds = triggers.length
    ? Math.max(elapsedIn, triggers[triggers.length - 1])
    : elapsedIn;
  let workTotal = 0;
  let restTotal = 0;
  let completed = 0;
  let cursor = 0;
  for (let i = 0; i < triggers.length; i++) {
    const t = triggers[i];
    const isFinalRound = i === totalRounds - 1;
    if (!isFinalRound && elapsedSeconds <= t) {
      workTotal += Math.max(0, elapsedSeconds - cursor);
      cursor = elapsedSeconds;
      break;
    }
    workTotal += Math.max(0, t - cursor);
    // Le dernier tour n'a pas de repos (voir basic() plus haut) : il compte
    // comme terminé dès son trigger, sans repos à attendre derrière — sinon
    // ce tour final n'était jamais compté comme fait.
    if (isFinalRound) {
      completed += 1;
      cursor = t;
      break;
    }
    const restEnd = t + rest;
    if (elapsedSeconds >= restEnd) {
      restTotal += rest;
      completed += 1;
      cursor = restEnd;
    } else {
      restTotal += elapsedSeconds - t;
      cursor = elapsedSeconds;
      break;
    }
  }
  if (cursor < elapsedSeconds) {
    workTotal += elapsedSeconds - cursor;
  }
  return { completed, workTotal, restTotal };
};

export const computeSessionStats = (timer, elapsedSeconds, ctx) => {
  const work = getStat(timer, 'work');
  const rest = getStat(timer, 'rest');
  const rounds = getStat(timer, 'rounds');
  const interval = getStat(timer, 'interval');
  const duration = getStat(timer, 'duration');

  if (timer.id === 'amrap') {
    const total = duration * 60;
    return {
      completedRounds: null,
      totalRounds: null,
      roundsLabel: '∞',
      workTotal: Math.min(elapsedSeconds, total),
      restTotal: 0,
    };
  }

  if (timer.id === 'emom') {
    // « FINI » du dernier tour (ctx.finished, voir handleFinish dans
    // app/running.js) : la personne a fait son dernier tour, il compte même
    // si la minute n'est pas écoulée.
    const finished = !!(ctx && ctx.finished);
    const completed = finished
      ? rounds
      : Math.min(rounds, Math.floor(elapsedSeconds / interval));
    return {
      completedRounds: completed,
      totalRounds: rounds,
      roundsLabel: `${completed}/${rounds}`,
      // Temps sous tension = tout le temps passé, jusqu'à l'appui sur « Fin »
      // inclus (pas de repos en EMOM). Avant, `completed * interval` ne
      // gardait que les minutes ENTIÈRES : la minute entamée au moment de
      // l'appui — la toute dernière — disparaissait du total.
      workTotal: Math.min(Math.max(0, elapsedSeconds), rounds * interval),
      restTotal: 0,
    };
  }

  if (timer.id === 'tabata') {
    // Le dernier tour n'a pas de repos (voir tabata() plus haut) : un tour
    // compte comme "complété" dès que son travail est fini, pas besoin
    // d'attendre un repos qui n'existe pas forcément.
    const cycle = work + rest;
    let completed = 0;
    let restTotal = 0;
    let workTotal = 0;
    for (let r = 1; r <= rounds; r++) {
      const start = (r - 1) * cycle;
      const workEnd = start + work;
      // Le travail du tour en cours compte AUSSI jusqu'à l'arrêt : sans ça,
      // les secondes d'effort juste avant la fin disparaissaient du total.
      workTotal += Math.min(work, Math.max(0, elapsedSeconds - start));
      if (elapsedSeconds < workEnd) break;
      completed = r;
      if (r < rounds) {
        restTotal += Math.min(rest, Math.max(0, elapsedSeconds - workEnd));
      }
    }
    return {
      completedRounds: completed,
      totalRounds: rounds,
      roundsLabel: `${completed}/${rounds}`,
      workTotal,
      restTotal,
    };
  }

  if (timer.id === 'basic') {
    const totalRounds = Math.max(1, getStat(timer, 'rounds') ?? 1);
    const triggers = ((ctx && ctx.restTriggers) || []).slice().sort((a, b) => a - b);
    const { completed, workTotal, restTotal } = basicRoundStats(rest, totalRounds, triggers, elapsedSeconds);
    return {
      completedRounds: completed,
      totalRounds,
      roundsLabel: `${completed}/${totalRounds}`,
      workTotal,
      restTotal,
    };
  }

  if (timer.id === 'mix') {
    const blocks = timer._mix?.blocks || [];
    let workTotal = 0;
    let restTotal = 0;
    let completedBlocks = 0;
    let exercisesDone = 0;
    // Exercices (hors repos) menés jusqu'au bout : alimente le journal des charges (lib/loadJournal.js).
    const doneBlockIds = [];
    const breakdown = {};
    const countBlock = (t) => { breakdown[t] = (breakdown[t] || 0) + 1; };
    // { idDuBloc: secondes de travail } pour chaque exercice entamé : sert à la
    // répartition par groupe musculaire (lib/muscleSplitShape.js).
    const workByBlock = {};
    let cursor = 0;
    for (const b of blocks) {
      if (b.type === 'basic') {
        // Même raisonnement que mix() : la durée réelle d'un bloc BASIC
        // n'existe qu'une fois ses triggers enregistrés, jamais l'estimation.
        const totalRoundsB = Math.max(1, b.rounds || 1);
        const triggers = (ctx?.basicTriggers?.[b.id] || []).slice().sort((x, y) => x - y);
        const lastTrigger = triggers.length ? triggers[triggers.length - 1] : 0;
        let localElapsed = Math.max(Math.max(0, elapsedSeconds - cursor), lastTrigger);
        if (localElapsed <= 0) break;
        // Bloc terminé : on ne compte QUE jusqu'à son dernier « Fin du travail ».
        // Sans ce plafond, basicRoundStats ajoutait au travail tout le temps
        // restant de la séance (un MIX à 5 BASIC affichait 2 h 25 pour 52 min).
        if (triggers.length >= totalRoundsB) localElapsed = triggers[totalRoundsB - 1];
        exercisesDone += 1;
        countBlock(b.type);
        const { completed, workTotal: w, restTotal: r } = basicRoundStats(
          b.rest || 0,
          totalRoundsB,
          triggers,
          localElapsed
        );
        workTotal += w;
        restTotal += r;
        workByBlock[b.id] = w;
        const finished = triggers.length >= totalRoundsB && localElapsed >= triggers[totalRoundsB - 1];
        if (!finished) break;
        doneBlockIds.push(b.id);
        completedBlocks += 1;
        cursor += triggers[totalRoundsB - 1];
        continue;
      }
      const dur = blockDuration(b);
      const blockEnd = cursor + dur;
      const inThisBlock = Math.max(0, Math.min(elapsedSeconds, blockEnd) - cursor);
      if (inThisBlock <= 0) break;
      if (b.type !== 'rest') { exercisesDone += 1; countBlock(b.type); }
      const workBefore = workTotal;
      if (b.type === 'rest') {
        restTotal += inThisBlock;
      } else if (b.type === 'tabata') {
        // Cycle par cycle, partiel compris : le tour entamé au moment de
        // l'arrêt compte pour ce qui a été effectivement fait.
        const bRest = b.rest || 0;
        const cycle = b.duration + bRest;
        for (let c = 0; c < b.rounds; c++) {
          const into = inThisBlock - c * cycle;
          if (into <= 0) break;
          workTotal += Math.min(b.duration, into);
          restTotal += Math.min(bRest, Math.max(0, into - b.duration));
        }
      } else {
        workTotal += inThisBlock;
      }
      if (b.type !== 'rest') workByBlock[b.id] = workTotal - workBefore;
      if (elapsedSeconds >= blockEnd) {
        completedBlocks += 1;
        if (b.type !== 'rest') doneBlockIds.push(b.id);
      }
      cursor = blockEnd;
    }
    return {
      completedRounds: completedBlocks,
      totalRounds: blocks.length,
      roundsLabel: `${completedBlocks}/${blocks.length} blocs`,
      // Exercices (blocs hors repos) réellement entamés : sert au volume du Profil.
      exerciseCount: exercisesDone,
      // { tabata: 3, basic: 5, emom: 1 } : la composition réelle du MIX.
      blockBreakdown: breakdown,
      doneBlockIds,
      workByBlock,
      workTotal,
      restTotal,
    };
  }

  return {
    completedRounds: null,
    totalRounds: null,
    roundsLabel: '—',
    workTotal: 0,
    restTotal: 0,
  };
};
