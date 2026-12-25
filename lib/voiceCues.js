// Logique pure du coach vocal : QUOI dire et QUAND, à partir de deux photos
// successives de l'état du moteur (lib/timer-engine.js). Aucune dépendance
// React Native ici (testable en Node) — la synthèse vocale vit dans
// lib/voiceCoach.js, les textes dans lib/voiceTexts.js.
//
// Le décompte de lancement (3-2-1-Go) et le décompte des 3 dernières
// secondes d'une phase restent des BIPS (app/countdown.js, app/running.js) :
// décision utilisateur, un compte à rebours numérique reste un signal, pas
// une phrase. Le coach ne parle qu'en phrases : changement de phase,
// progression, encouragement.
//
// MIX : on annonce l'EXERCICE — le nom que l'utilisateur a donné au bloc
// (« Bloc 2 sur 5 : Pompes. 4 tours. »), puis « Ensuite : Burpees » 10 s
// avant la fin du bloc, pour se préparer sans regarder l'écran. Dans un
// bloc, les tours annoncés sont ceux du bloc, et le bloc se comporte comme
// son propre mode. Jamais le RÔLE du bloc (« Bloc force ! ») : un mot
// générique a été écarté par l'utilisateur, les exercices étant trop
// spécifiques — le nom écrit par lui dit, lui, exactement quoi faire.

const REMAINING_MIN = 2;
const REMAINING_MAX = 10;
// En dessous, une séance est trop courte pour « à la moitié » & co.
const PROGRESS_MIN_TOTAL = 120;
// Encouragement pendant un long effort continu (AMRAP) : toutes les 3 min,
// jamais dans les 30 dernières secondes de la phase.
const BOOST_EVERY = 180;
const BOOST_QUIET_END = 30;
// Une phrase sur les tours restants ne part pas si le repos n'a plus le
// temps de la dire.
const LONG_CUE_MIN_LEFT = 6;
// Repère "moitié / dix dernières secondes" DE LA PHASE en cours (pas de
// toute la séance) : sous ce seuil, le décompte-bips des 3 dernières
// secondes suffit déjà — ça évite l'effet "on est à la moitié" répété à
// chaque round d'un TABATA 20/10s. Retour utilisateur du 24/09/2026 : un
// BASIC en repos de 60-90s se retrouvait totalement silencieux entre le
// "Repos." de début de phase et le "Go !" du round suivant — BASIC n'a pas
// de progression de SÉANCE connue (le travail est libre), mais son repos,
// lui, a une durée fixe. D'où ces repères "à la phase", en complément des
// repères "à la séance" ci-dessus, pas à leur place.
const PHASE_CUE_MIN_TOTAL = 40;
// Zone « calme » en fin de phase (bips 3-2-1) : pas d'annonce de séance dedans.
const SESSION_CUE_QUIET_END = 4;
// Encouragement « tiens bon » du style Motivant SEULEMENT (le style Essentiel n'a pas de
// phrase pour ce repère : il reste muet). Retour de testeurs du 24/11/2026 : « elle a voulu
// abandonner plusieurs fois, la voix motivante l'a fait tenir » et « elle parle un peu peu » —
// d'où quelques phrases en plus (~8 % au total, mesuré par simulation : bien plus dans un
// long AMRAP, presque rien en TABATA / BASIC qui parlent déjà), posées là où il y avait le
// plus de silence : « bien parti » à 25 %, « tiens bon » à 70 % (le passage dur, avant le
// « bientôt la fin » de 90 %), petits conseils dans un long AMRAP. Pas de chiffre dans la
// phrase : elle n'a jamais à être exacte.
const TOUGH_AT = 0.7;
// Séance trop courte : les autres repères suffisent déjà.
const TOUGH_MIN_TOTAL = 200;
// « Bien parti » à 25 % d'une séance d'au moins 6 minutes (pas en AMRAP : le « boost »
// toutes les 3 min y est déjà).
const START_AT = 0.25;
const START_MIN_TOTAL = 360;
// Petit conseil (respiration, épaules…) sur un long effort continu (AMRAP de 6 min et
// plus) : entre deux encouragements « boost » (toutes les 3 min), décalé d'une minute et
// demie, à partir de 4 min 30 (pas dans les premiers instants), jamais dans les 40
// dernières secondes, jamais à moins de 45 s d'un autre repère.
const TIP_MIN_EFFORT = 360;
const TIP_OFFSET = 90;
const TIP_QUIET_END = 40;
const TIP_APART = 45;

// Photo de l'état du moteur utile au coach.
export const voiceSnapshot = (state, elapsed) => ({
  // Le tour interne d'un bloc MIX en fait partie : deux tours EMOM d'un même
  // bloc ne se distinguent que par lui.
  phaseKey: `${state.currentRound}:${state.subRound ?? ''}:${state.phaseLabel}`,
  elapsed,
  isRest: !!state.isRest,
  isComplete: !!state.isComplete,
  phase: state.phase,
  subPhase: state.subPhase || '',
  currentRound: state.currentRound,
  totalRounds: state.totalRounds,
  // MIX : numéro / total des blocs d'EXERCICE (repos exclus), comme à l'écran.
  exerciseIndex: state.exerciseIndex ?? null,
  exerciseTotal: state.exerciseTotal ?? null,
  countUp: state.countDirection === 'up',
  phaseLeft: state.phaseSecondsLeft ?? 0,
  phaseTotal: state.phaseSecondsTotal ?? 0,
  totalTarget: state.totalSecondsTarget ?? 0,
  totalLeft: Math.max(0, (state.totalSecondsTarget ?? 0) - elapsed),
  progress: state.totalProgress ?? 0,
  // MIX seulement (undefined ailleurs) — voir mix() dans lib/timer-engine.js.
  blockLabel: state.blockLabel,
  blockType: state.blockType,
  blockTotal: state.blockSecondsTotal ?? 0,
  blockLeft: state.blockSecondsLeft ?? 0,
  subRound: state.subRound ?? null,
  subTotalRounds: state.subTotalRounds ?? null,
  nextBlock: state.nextBlock ?? null,
});

// Premier / dernier bloc d'un MIX : le dernier a son annonce propre.
const blockStartCue = (cur) =>
  cur.totalRounds > 1 && cur.currentRound === cur.totalRounds ? 'last_block_start' : 'block_start';

const crossed = (prev, cur, threshold) => prev < threshold && cur >= threshold;

// Situations à dire entre deux photos, dans l'ordre (jointes en une seule
// phrase par l'appelant). `mode` = id du timer (amrap/basic/emom/tabata/mix).
//
// Trois familles de repères, pour que la personne SANS l'écran sache
// toujours de quoi on parle (retour utilisateur du 24/09/2026 : en repos,
// la voix disait encore « encore un effort », et en EMOM elle poussait à
// fond pile au moment où l'on attend la vague suivante) :
//  - repères de SÉANCE (« Moitié de la séance ! ») : la séance traverse
//    efforts ET repos, donc textes neutres qui disent « de la séance ».
//    Seule exception, AMRAP : sa séance est un seul effort continu, on y
//    garde les textes d'effort (« Dix secondes, tout donner ! ») ;
//  - repères de PHASE, selon ce que fait réellement la personne :
//      effort  → pousser (« Dix secondes, tout donner ! »)
//      repos   → récupérer puis se préparer (« Dix secondes, prépare-toi ! »)
//      EMOM    → l'effort est au DÉBUT de l'intervalle ; la fin, c'est
//                l'attente de la vague suivante (« prépare le prochain
//                tour »), jamais « accélère » ;
//  - annonces de CHANGEMENT de phase (Go / Repos / dernier tour / tours
//    restants), avec un ton de repos pour les tours restants annoncés
//    pendant le repos (« Il reste quatre tours. », pas « accroche-toi »).
export const decideCues = (prev, cur, { mode } = {}) => {
  if (!cur || cur.isComplete) return [];
  const isMix = mode === 'mix';
  // Tout premier instant d'un MIX : le « GO » du décompte ne dit pas par
  // quel exercice on commence — on annonce le premier bloc.
  if (!prev) return isMix && cur.elapsed < 2 && cur.blockType ? [blockStartCue(cur)] : [];
  // Une seule phase qui EST toute la séance : repères de séance = repères
  // d'effort, et pas de repère de phase en doublon.
  const isContinuous = mode === 'amrap';
  const isInterval = cur.phase === 'emom' || cur.subPhase === 'emom';
  // BASIC : travail libre, donc fin de séance inconnue.
  const progressKnown = mode !== 'basic' && cur.totalTarget >= PROGRESS_MIN_TOTAL;

  // Repères de toute la séance (moitié, bientôt fini, dix dernières secondes).
  // Calculés AVANT les changements de phase : la moitié d'une séance tombe très
  // souvent pile sur un début de tour (EMOM 10 × 1 min : la moitié, c'est le
  // début du tour 6), et le changement de phase répondait seul, la mi-séance
  // n'était alors jamais annoncée. Elle part maintenant en tête, suivie de
  // l'annonce de la phase.
  //
  // Les 4 dernières secondes d'une phase appartiennent aux bips du décompte :
  // une moitié / un « bientôt fini » qui y tomberait serait parlé par-dessus les
  // bips et la phrase du changement de phase. Il attend donc le début de la
  // phase suivante (`quietFrom` remonte jusqu'au début de cette zone calme).
  // Jamais dans la dernière phase de la séance : il n'y a pas de suivante.
  const sessionCues = [];
  if (progressKnown) {
    const [half, almost, last10] = isContinuous
      ? ['half', 'almost', 'last_10s']
      : ['session_half', 'session_almost', 'session_last_10s'];
    const phaseChanged = prev.phaseKey !== cur.phaseKey;
    const inLastPhase = Math.abs(cur.totalLeft - cur.phaseLeft) < 1;
    const quietFrom = phaseChanged
      ? Math.min(prev.progress, (prev.elapsed + prev.phaseLeft - SESSION_CUE_QUIET_END) / cur.totalTarget)
      : prev.progress;
    // Un travail libre (BASIC dans un MIX) compte en montant : pas de bips de fin.
    const heldBack = !phaseChanged && !inLastPhase && !cur.countUp && cur.phaseLeft < SESSION_CUE_QUIET_END;
    if (!heldBack) {
      if (crossed(quietFrom, cur.progress, 0.5)) sessionCues.push(half);
      else if (crossed(quietFrom, cur.progress, 0.9) && cur.totalLeft > 20) sessionCues.push(almost);
      // Passage dur : pas si la fin est déjà là (le « bientôt fini » de 90 % suit de près).
      else if (cur.totalTarget >= TOUGH_MIN_TOTAL && cur.totalLeft > 45 && crossed(quietFrom, cur.progress, TOUGH_AT)) {
        sessionCues.push('tough');
      }
      // Départ réussi, sur les séances d'au moins 6 minutes seulement (les courtes n'en ont pas besoin).
      else if (!isContinuous && cur.totalTarget >= START_MIN_TOTAL && crossed(quietFrom, cur.progress, START_AT)) {
        sessionCues.push('good_start');
      }
    }
    if (prev.totalLeft > 10 && cur.totalLeft <= 10 && cur.totalLeft > 3) sessionCues.push(last10);
  }

  // Dans un MIX, les tours qui comptent sont ceux À L'INTÉRIEUR du bloc
  // (« Tour 2 sur 4 » d'un bloc TABATA), et le bloc se comporte comme son
  // propre mode (un bloc EMOM annonce ses tours restants comme un EMOM).
  const round = (isMix ? cur.subRound : cur.currentRound) || 0;
  const rounds = (isMix ? cur.subTotalRounds : cur.totalRounds) || 0;
  const roundMode = isMix ? cur.blockType : mode;

  // MIX : changement d'exercice annoncé 10 s avant (« Ensuite : Burpees »),
  // pour se préparer sans regarder l'écran. Calculé avant tout le reste :
  // la fin d'un bloc TABATA ouvre un repos de transition PILE à ce moment,
  // et ce tick-là passe par le changement de phase.
  // Pas d'annonce quand on est déjà en repos et que le bloc suivant est un
  // repos : « Pause, respire. Tiens bon, une pause arrive. » se contredisait.
  // Pas non plus sur un bloc BASIC : sa fin dépend du rythme de la personne
  // (triggers manuels), donc "cur.blockLeft" n'est qu'une estimation —
  // annoncer "Ensuite : X" dessus serait parfois carrément faux.
  const nextCue =
    isMix && cur.nextBlock && cur.blockTotal >= 20 && cur.blockType !== 'basic' &&
    prev.blockLeft > 10 && cur.blockLeft <= 10 && cur.blockLeft > 3 &&
    !(cur.isRest && cur.nextBlock.type === 'rest') &&
    // Un bloc REPOS annonce déjà la suite dès son entrée (voir plus bas).
    cur.blockType !== 'rest'
      ? 'next_block'
      : null;

  // 0. Nouveau bloc d'un MIX : on annonce l'exercice. Un bloc REPOS est une
  // transition : on dit tout de suite quel exercice vient (nom, mode, charge),
  // pas 10 s avant la fin où l'on doit déjà être prêt.
  if (isMix && prev.currentRound !== cur.currentRound) {
    const start = blockStartCue(cur);
    return cur.blockType === 'rest' && cur.nextBlock && cur.nextBlock.type !== 'rest'
      ? [...sessionCues, start, 'next_block']
      : [...sessionCues, start];
  }

  // 1. Changement de phase : on annonce la nouvelle.
  if (prev.phaseKey !== cur.phaseKey) {
    const cues = [...sessionCues];
    if (cur.isRest) {
      cues.push('rest');
      // Tours restants APRÈS ce repos, dit sur un ton de repos.
      const left = rounds - round;
      if (left >= REMAINING_MIN && left <= REMAINING_MAX && cur.phaseLeft >= LONG_CUE_MIN_LEFT) {
        cues.push(`remaining_rest_${left}`);
      } else if (left === 1 && cur.phaseLeft >= LONG_CUE_MIN_LEFT) {
        // Le repos d'AVANT le dernier tour : c'est là qu'on a le temps de se préparer
        // dans sa tête (retour du 09/12/2026 — « il le dit au début du dernier tour,
        // pas pendant la pause qui le précède »). Dans un MIX : le dernier tour du bloc.
        cues.push('remaining_rest_1');
      }
    } else if (rounds > 1 && round === rounds) {
      cues.push('last_round');
    } else {
      // EMOM : pas de repos déclaré, c'est au début de l'intervalle (le
      // moment de l'effort) qu'on dit combien il en reste.
      const left = rounds - round + 1;
      if (roundMode === 'emom' && left >= REMAINING_MIN && left <= 5) cues.push(`remaining_${left}`);
      else cues.push('work');
    }
    if (nextCue) cues.push(nextCue);
    return cues;
  }

  // 2. Repères de toute la séance (calculés plus haut).
  const cues = [...sessionCues];
  const has = (part) => cues.some((c) => c.includes(part));

  // 3. Repères de la phase en cours — comparaison sûre : le changement de
  // phase est traité et renvoyé plus haut, donc prev et cur portent sur la
  // MÊME phase (même phaseTotal). Si un repère de séance vient de partir
  // au même instant (dernière phase de la séance), il a la priorité : « dix
  // secondes, prépare le prochain tour » n'a pas de sens s'il n'y en a plus.
  if (!isContinuous && cur.phaseTotal >= PHASE_CUE_MIN_TOTAL) {
    const kind = isInterval ? 'emom' : cur.isRest ? 'rest' : 'work';
    const prevPhaseProgress = 1 - prev.phaseLeft / prev.phaseTotal;
    const curPhaseProgress = 1 - cur.phaseLeft / cur.phaseTotal;
    // EMOM : la moitié d'un tour d'une minute, répétée dix fois, devient du
    // bruit — seulement sur les intervalles longs. Le « dix secondes,
    // prépare le prochain tour », lui, sert à chaque tour.
    // Dernière phase de la séance : son temps EST celui de la séance, déjà
    // annoncé par les repères de séance (« Fin dans 38 secondes » puis
    // « Encore 30 secondes » huit secondes après faisait doublon).
    const isFinalPhase = progressKnown && Math.abs(cur.totalLeft - cur.phaseLeft) < 1;
    const halfUseful =
      !isFinalPhase && (kind !== 'emom' || cur.phaseTotal >= EMOM_HALF_MIN_TOTAL);
    if (halfUseful && crossed(prevPhaseProgress, curPhaseProgress, 0.5) && !has('half')) {
      cues.push(PHASE_HALF[kind]);
    }
    // Dernier tour d'un bloc EMOM dans un MIX : « prochain tour dans 10
    // secondes » serait faux, on change d'exercice — l'annonce du bloc
    // suivant (ou la fin de séance) le dit.
    const blockEnding = isMix && Math.abs(cur.blockLeft - cur.phaseLeft) < 1;
    const last10Useful = !(kind === 'emom' && blockEnding);
    if (last10Useful && prev.phaseLeft > 10 && cur.phaseLeft <= 10 && cur.phaseLeft > 3 && !has('last_10s')) {
      cues.push(PHASE_LAST_10S[kind]);
    }
  }

  // 4. Encouragement sur un long effort continu (AMRAP, ou bloc AMRAP d'un MIX).
  const isAmrap = cur.phase === 'amrap' || cur.subPhase === 'amrap';
  if (isAmrap && cur.phaseLeft > BOOST_QUIET_END) {
    const before = Math.floor((prev.phaseTotal - prev.phaseLeft) / BOOST_EVERY);
    const now = Math.floor((cur.phaseTotal - cur.phaseLeft) / BOOST_EVERY);
    // Pas en même temps que « moitié » / « bientôt fini » : même phrase, deux fois.
    if (now > before && now > 0 && !has('half') && !has('almost') && !has('tough')) cues.push('boost');
  }
  // Petit conseil entre deux « boost » : le style Essentiel n'a pas de phrase pour lui (muet).
  // Seulement sur un LONG effort continu (6 min et plus) et jamais collé à un autre repère
  // (moitié, passage dur, bientôt fini) : le but est de combler un silence, pas d'en ajouter.
  if (isAmrap && cur.phaseLeft > TIP_QUIET_END && cur.phaseTotal >= TIP_MIN_EFFORT) {
    const elapsedNow = cur.phaseTotal - cur.phaseLeft;
    const before = Math.floor((prev.phaseTotal - prev.phaseLeft - TIP_OFFSET) / BOOST_EVERY);
    const now = Math.floor((elapsedNow - TIP_OFFSET) / BOOST_EVERY);
    // Repères voisins : ceux de la séance si l'AMRAP EST la séance, sinon la moitié de l'effort.
    const neighbours = isContinuous ? [0.5, TOUGH_AT, 0.9] : [0.5];
    const crowded = neighbours.some((f) => Math.abs(cur.phaseTotal * f - elapsedNow) < TIP_APART);
    if (now > before && now > 0 && !crowded && !cues.some((c) => c === 'boost')) cues.push('tip');
  }

  if (nextCue) cues.push(nextCue);
  return cues;
};

// « La moitié » seule est ambiguë pendant un effort qui n'est pas toute la
// séance (moitié de quoi ?) : « work_half » dit « moitié de l'effort ».
const PHASE_HALF = { work: 'work_half', rest: 'rest_half', emom: 'emom_half' };
const EMOM_HALF_MIN_TOTAL = 90;
const PHASE_LAST_10S = { work: 'last_10s', rest: 'rest_last_10s', emom: 'emom_last_10s' };
