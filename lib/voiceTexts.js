// ─────────────────────────────────────────────────────────────────────────
//  TEXTES DU COACH VOCAL — c'est ICI qu'on modifie ce que dit la voix.
// ─────────────────────────────────────────────────────────────────────────
// Refonte du 09/12/2026 (retour de testeurs : « il dit juste allez, go, c'est
// parti », « il dit la moitié, mais la moitié de quoi ? », « on y va fort peut
// porter à confusion »). Principe : le style Motivant DONNE D'ABORD
// L'INFORMATION (tour en cours, temps restant, durée du repos : on a le
// téléphone dans la poche et on ne voit pas l'écran), puis ajoute UN court mot
// d'encouragement. Les phrases de ce fichier sont donc des MOTS D'APPUI à la
// suite de l'information, pas des phrases qui remplacent l'information.
// L'information elle-même est construite dans motivatingText (plus bas), avec
// les mêmes morceaux que le style Essentiel.
//
// Chaque ligne entre guillemets est une variante possible. Pour une même
// situation, l'app en tire une au hasard (jamais deux fois la même de suite).
// Ajouter une variante = ajouter une ligne entre guillemets, séparée par une
// virgule.
//
// RÈGLES D'ÉCRITURE (à garder pour tout futur « pack de mots ») :
//  - COURT : en TABATA une phase peut durer 10 secondes, une phrase trop
//    longue déborde sur la suivante ;
//  - jamais de mot à double sens ou qui peut mal se comprendre à l'oreille
//    (« on y va fort », « envoie », « tout donner », « ça pique »…) ;
//  - jamais un chiffre dans un mot d'appui (l'information est dite avant) ;
//  - jamais un mot qui dit de FORCER sur un repos ou sur une blessure
//    possible : on encourage la régularité, la technique, le souffle.
//
// Le réglage de la voix elle-même (grave/aigu, vitesse) est dans
// lib/voiceCoach.js, tout en haut (VOICE_TUNING).

export const VOICE_TEXTS = {
  // ═══ CHANGEMENTS DE PHASE ═══
  // Début d'un effort : dit APRÈS « Tour 3 sur 8. » quand il y a des tours.
  work: [
    'Go !',
    'Départ !',
    'À toi !',
    'Lance-toi !',
  ],
  // Début d'un repos : dit APRÈS « Repos. 30 secondes. ».
  rest: [
    'Souffle.',
    'Respire.',
    'Récupère bien.',
    'Relâche les épaules.',
  ],
  // Début du dernier tour : dit APRÈS « Dernier tour. ».
  last_round: [
    'Reste concentré !',
    'Garde ta technique !',
    'Termine proprement !',
    'Tu y es presque !',
  ],

  // ═══ PENDANT UN EFFORT ═══
  // Moitié d'un effort qui n'est pas toute la séance (travail d'un TABATA
  // long, bloc d'effort d'un MIX) : dit APRÈS « Encore 40 secondes. ».
  work_half: [
    'Garde ce rythme.',
    'Reste régulier.',
    'Tu es dans le rythme.',
  ],
  // AMRAP (un seul effort qui dure toute la séance) : dit APRÈS
  // « Moitié. Encore 10 minutes. ».
  half: [
    'Garde ton rythme.',
    'Reste régulier.',
    'Belle cadence.',
  ],
  // Dit APRÈS « Encore 2 minutes. » (90 % d'un AMRAP).
  almost: [
    'Tiens bon.',
    'Reste concentré.',
    'La fin approche.',
  ],
  // Dit APRÈS « 10 secondes. ».
  last_10s: [
    "Jusqu'au bout.",
    'Tiens bon.',
    'Accélère.',
  ],
  // « Tiens bon » : à 70 % de la séance (ou d'un long effort d'un MIX), le passage où l'on
  // pense à abandonner. Style Motivant uniquement (l'Essentiel n'a pas de phrase ici).
  // Dit APRÈS « Encore 6 minutes. » (sans le temps dans un MIX : sa durée est incertaine).
  tough: [
    'Passage difficile, reste avec moi.',
    'Accroche-toi, tu en es capable.',
    "C'est maintenant que ça se joue.",
  ],
  // Départ réussi, à 25 % d'une séance d'au moins 6 min. Style Motivant uniquement.
  // Dit APRÈS « Un quart de la séance. Encore 18 minutes. ».
  good_start: [
    'Beau départ.',
    'Garde ce souffle.',
    'Bon rythme.',
  ],
  // Petit conseil de technique sur un long effort (AMRAP). Style Motivant uniquement.
  // Dit APRÈS « Encore 7 minutes. ».
  tip: [
    'Relâche les épaules, respire.',
    'Souffle régulier, ne bloque pas ta respiration.',
    'Une répétition à la fois, tu gères.',
    'Garde une belle technique, pas besoin de courir.',
  ],
  // Rappel régulier sur un long effort (AMRAP), toutes les 1, 2 ou 3 min : dit APRÈS
  // « Encore 12 minutes. » (c'est surtout l'occasion de donner le temps restant).
  boost: [
    'Reste régulier.',
    'Tu gères.',
    'Respire.',
    'Solide.',
    'Garde ta technique.',
  ],

  // ═══ PENDANT UN REPOS ═══
  // On récupère, puis on se prépare. Jamais « effort », jamais « pousse ».
  // Dit APRÈS « Encore 30 secondes de repos. ».
  rest_half: [
    'Respire profondément.',
    'Relâche les épaules.',
    'Récupère bien.',
  ],
  // Dit APRÈS « Tour 3 dans 10 secondes. ».
  rest_last_10s: [
    'Prépare-toi.',
    'Reviens en position.',
    'Concentre-toi.',
  ],

  // ═══ EMOM : pendant un tour ═══
  // L'effort est au DÉBUT du tour ; ensuite on termine ses répétitions et
  // on souffle en attendant la vague suivante. Dit APRÈS « Encore 30 secondes. ».
  emom_half: [
    'Si tu as fini, souffle.',
    'Termine proprement.',
    'Relâche si tu as terminé.',
  ],
  // Dit APRÈS « Tour 4 dans 10 secondes. ».
  emom_last_10s: [
    'Prépare-toi.',
    'Mets-toi en place.',
  ],

  // ═══ REPÈRES DE TOUTE LA SÉANCE ═══
  // Ils sont dits SANS mot d'appui (information seule : « Moitié de la séance.
  // Encore 12 minutes. », « Fin dans 2 minutes. »), comme le style Essentiel :
  // ils tombent souvent pile avec un changement de phase, la phrase serait trop
  // longue (voir motivatingText).

  // ═══ FIN DE SÉANCE ═══
  end: [
    'Terminé. Bravo, belle séance !',
    'Séance terminée, bien joué !',
    'Terminé, respect !',
  ],
};

// Phrases entières en plus de celles de VOICE_TEXTS (morceaux d'information
// propres au style Motivant). Lues par lib/voiceLexicon.js pour fabriquer les
// clips de la voix humaine.
export const MOTIVATING_INFO_LITERALS = [
  'Un quart de la séance.',
];

// « Encore N tours » : le nombre est inséré à la place de {n}.
// Annoncé au début d'un effort (EMOM) : ton d'effort.
export const REMAINING_TEMPLATES = [
  'Plus que {n} tours.',
  'Encore {n} tours, reste concentré.',
  'Encore {n} tours, tu gères.',
];
// Annoncé au début d'un repos : ton calme, simple information.
export const REMAINING_REST_TEMPLATES = [
  'Il reste {n} tours.',
  'Encore {n} tours après ce repos.',
  'Plus que {n} tours, récupère bien.',
];

// Pendant le repos qui précède le DERNIER tour (ou le dernier tour d'un bloc de MIX) :
// on prévient pour que la personne se prépare dans sa tête. Style Essentiel : une seule
// phrase carrée ; style Motivant : variantes.
export const NEXT_IS_LAST_ESSENTIAL = 'Le prochain tour est le dernier.';
export const NEXT_IS_LAST_TEMPLATES = [
  'Le prochain tour est le dernier. Prépare-toi.',
  "Plus qu'un tour après ce repos. Concentre-toi.",
  'Dernier tour juste après ce repos.',
];

// ═══ MIX : changement d'exercice ═══
// L'annonce elle-même (« Bloc 2 sur 5 : Pompes. 4 tours. ») est celle du style
// Essentiel : elle dit où l'on en est. Ces mots d'appui viennent APRÈS, sur le
// premier et le dernier bloc seulement.
export const BLOCK_TAILS = {
  first_block: [
    'Bonne séance.',
    'Mets-toi dans le rythme.',
  ],
  last_block_start: [
    'Reste concentré.',
    'Termine proprement.',
  ],
  // Dix secondes avant la fin d'un bloc, pour se préparer.
  next_block: [
    'Prépare-toi.',
    'Reste concentré.',
  ],
};

const NUMBER_WORDS = {
  2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq',
  6: 'six', 7: 'sept', 8: 'huit', 9: 'neuf', 10: 'dix',
};

// Mémoire du dernier texte dit par situation, pour ne jamais répéter la
// même variante deux fois de suite (module-level : survit aux re-renders).
const lastBySituation = {};

// Niveau d'annonces (réglage « Ton coach »). 'discreet' (PAR DÉFAUT) = le
// comportement d'avant la V1.2, jugé parfait par l'utilisateur : « Tour 3 sur
// 8. », « Repos. 30 secondes. », sans durée d'effort. 'detailed' = V1.2 : en
// plus la durée de l'effort et du repos, annoncée une fois puis quand elle
// change. Même moments de parole dans les deux, seules les phrases changent.
let detail = 'discreet';
export const setVoiceDetail = (d) => {
  if (d === 'discreet' || d === 'detailed') detail = d;
};
const isDiscreet = () => detail === 'discreet';

// Durées déjà annoncées par type de phase (voir phaseDurationToSay).
const announcedDurations = {};

export const resetVoiceMemory = () => {
  Object.keys(lastBySituation).forEach((k) => delete lastBySituation[k]);
  Object.keys(announcedDurations).forEach((k) => delete announcedDurations[k]);
};

// Un repos au moins aussi long se redit toujours : savoir qu'on a deux
// minutes devant soi sert à chaque fois.
const LONG_REST_ALWAYS = 45;

// Durée de la phase qui commence, à dire — ou null. V1.2 : la voix annonce le
// temps d'effort et de repos voulu, mais une seule fois tant qu'il ne change
// pas (un TABATA 20/10 ne le répète pas à chaque tour : verbeux quand
// l'information est nouvelle, silencieux quand on la connaît). Dans un MIX
// chaque bloc repart de zéro. Aucune durée pour un travail libre (BASIC) ni
// sans photo du moteur.
const phaseDurationToSay = (kind, cur, mode) => {
  if (!cur || cur.countUp || !(cur.phaseTotal > 0)) return null;
  const dur = Math.round(cur.phaseTotal);
  const key = `${kind}|${mode === 'mix' ? cur.currentRound : 0}`;
  const same = announcedDurations[key] === dur;
  announcedDurations[key] = dur;
  if (same && !(kind === 'rest' && dur >= LONG_REST_ALWAYS)) return null;
  return dur;
};

const pickFrom = (key, list, random) => {
  if (!list?.length) return null;
  if (list.length === 1) return list[0];
  const pool = list.filter((text) => text !== lastBySituation[key]);
  const chosen = pool[Math.floor(random() * pool.length)];
  lastBySituation[key] = chosen;
  return chosen;
};

// Tire un texte pour une situation. `random` injectable pour les tests.
export const pickText = (situation, { random = Math.random } = {}) => {
  const remaining = situation.match(/^remaining_(rest_)?(\d+)$/);
  if (situation === 'remaining_rest_1') return pickFrom('next_is_last', NEXT_IS_LAST_TEMPLATES, random);
  if (remaining) {
    const word = NUMBER_WORDS[Number(remaining[2])];
    if (!word) return null;
    const [key, list] = remaining[1]
      ? ['remaining_rest', REMAINING_REST_TEMPLATES]
      : ['remaining', REMAINING_TEMPLATES];
    return pickFrom(key, list, random).replace('{n}', word);
  }
  return pickFrom(situation, VOICE_TEXTS[situation], random);
};

// ═════════════════════════════════════════════════════════════════════════
//  STYLE « ESSENTIEL » — l'autre façon de parler du coach.
// ═════════════════════════════════════════════════════════════════════════
// Style PAR DÉFAUT. Au lieu des phrases motivantes ci-dessus (style
// « Motivant », au choix et jamais supprimé), le coach donne juste l'info,
// tranchée, en une ou deux secondes : « Tour 3 sur 8. », « Repos. 30
// secondes. », « Reprise dans 10 secondes. ».
// Règle : court, mais on doit toujours comprendre DE QUOI on parle sans
// regarder l'écran (« 2 sur 3 » tout seul ne voulait rien dire — retour
// utilisateur). D'où « Tour », « de repos », « Reprise dans », « Fin dans ».
// Même moment de parole que le style Motivant (mêmes repères, décidés dans
// lib/voiceCues.js) — seule la phrase change. Pas de variantes au hasard :
// une info carrée se dit toujours pareil.
// Les nombres restent en chiffres : la synthèse vocale les lit très bien.

// 30 → « 30 secondes » ; 90 → « 1 minute 30 » ; 120 → « 2 minutes ».
// Au-delà d'une minute on arrondit à 5 s près : « 1 minute 12 » à l'oral
// n'apporte rien de plus que « 1 minute 10 ».
export const spokenDuration = (sec) => {
  let s = Math.max(0, Math.round(sec));
  if (s >= 60) s = Math.round(s / 5) * 5;
  // Au-delà d'une heure : en HEURES (« 1 heure 15 », jamais « 75 minutes »), règle
  // de l'utilisateur pour tout ce qui s'écrit ou se dit. Pas de clip pour ça : voix du téléphone.
  if (s > 3600) {
    const total = Math.round(s / 300) * 5; // minutes, au pas de 5
    const h = Math.floor(total / 60);
    const r = total % 60;
    const hours = `${h} heure${h > 1 ? 's' : ''}`;
    return r ? `${hours} ${r}` : hours;
  }
  if (s < 60) return `${s} seconde${s > 1 ? 's' : ''}`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  const min = `${m} minute${m > 1 ? 's' : ''}`;
  return r ? `${min} ${r}` : min;
};

// Nom d'un bloc de MIX à voix haute : le nom écrit dans le Mix Builder, ou
// son type s'il n'en a pas. Un nom tout en majuscules (« BURPEES ») risque
// d'être épelé lettre par lettre par la synthèse vocale : on le remet en
// minuscules (sauf les sigles courts).
const TYPE_NAMES = { amrap: 'Amrap', emom: 'Émom', tabata: 'Tabata', rest: 'Repos' };
export const spokenBlockName = (label, type) => {
  const clean = (label || '').trim();
  if (!clean) return TYPE_NAMES[type] || 'Bloc';
  if (clean.length > 4 && clean === clean.toUpperCase()) {
    return clean.charAt(0) + clean.slice(1).toLowerCase();
  }
  return clean;
};

// Le bloc qui suit (s'il n'est pas un repos) est-il le DERNIER bloc d'exercice du MIX ?
// `exerciseIndex` = nombre d'exercices commencés (le courant compris) : le suivant est
// le dernier quand il n'en reste qu'un après celui-là.
const isLastExerciseNext = (cur) =>
  !!cur.nextBlock && cur.nextBlock.type !== 'rest' &&
  cur.exerciseTotal > 1 && cur.exerciseIndex + 1 === cur.exerciseTotal;

// « Tractions, Tabata, 20 kilos » : nom, mode du timer, charge du Planning.
const MODE_NAMES = { amrap: 'Amrap', emom: 'Émom', tabata: 'Tabata', basic: 'Basic' };
const nextBlockDetail = (next) => {
  const parts = [spokenBlockName(next.label, next.type)];
  if (MODE_NAMES[next.type]) parts.push(MODE_NAMES[next.type]);
  if (next.weight > 0) {
    const kg = String(next.weight).replace('.', ',');
    parts.push(`${kg} ${next.weight > 1 ? 'kilos' : 'kilo'}`);
  }
  return parts.join(', ');
};

// « Tour 3 sur 8. » — dans un MIX, ce sont les tours À L'INTÉRIEUR du bloc.
const roundInfo = ({ cur, mode }) => {
  const round = mode === 'mix' ? cur.subRound : cur.currentRound;
  const total = mode === 'mix' ? cur.subTotalRounds : cur.totalRounds;
  if (!round || !total || total < 2) return null;
  return `Tour ${round} sur ${total}.`;
};

// Ce que contient un bloc : ses tours (TABATA, EMOM) avec la durée de chacun
// quand elle est fixe, ou la durée du bloc. La durée dite ici compte comme
// annoncée : le premier « Travail » du bloc ne la répète pas.
const blockDetail = (cur) => {
  if (cur.subTotalRounds > 1 && cur.blockType !== 'amrap' && cur.blockType !== 'rest') {
    if (!isDiscreet() && (cur.blockType === 'tabata' || cur.blockType === 'emom') && !cur.countUp && cur.phaseTotal > 0) {
      phaseDurationToSay('work', cur, 'mix');
      return `${cur.subTotalRounds} tours de ${spokenDuration(cur.phaseTotal)}`;
    }
    return `${cur.subTotalRounds} tours`;
  }
  return spokenDuration(cur.blockTotal);
};

// Temps annoncé « à la louche » pour les repères de toute la séance : un repère retardé de
// quelques secondes (bips, changement de phase) ne doit pas donner « 1 minute 57 ».
const rounded = (sec) => spokenDuration(sec >= 60 ? Math.round(sec / 30) * 30 : Math.round(sec / 5) * 5);

// Tour qui arrive, pendant un repos ou à la fin d'un tour d'EMOM : « Tour 3 » ou « Dernier tour ».
const comingRound = ({ cur, mode }) => {
  const round = mode === 'mix' ? cur.subRound : cur.currentRound;
  const total = mode === 'mix' ? cur.subTotalRounds : cur.totalRounds;
  if (!round || !total || round >= total) return null;
  return round + 1 === total ? 'Dernier tour' : `Tour ${round + 1}`;
};

// Où l'on en est dans un MIX, où le temps de SÉANCE est incertain : les tours du bloc,
// sinon le temps qu'il reste sur le bloc, sinon son numéro.
const mixWhere = (ctx) => {
  const { cur } = ctx;
  if (cur.blockType !== 'amrap') {
    const round = roundInfo(ctx);
    if (round) return round;
  }
  if (!cur.countUp && cur.blockLeft > 0) return `Encore ${rounded(cur.blockLeft)} sur ce bloc.`;
  return `Bloc ${cur.exerciseIndex || cur.currentRound} sur ${cur.exerciseTotal || cur.totalRounds}.`;
};

// Phrase « Essentiel » d'un repère. `ctx` = { prev, cur, mode } (photos de
// lib/voiceCues.js). Renvoie null quand ce style n'a rien à dire.
export const conciseText = (situation, ctx) => {
  const { cur } = ctx;
  // Repos d'avant le dernier tour : on prévient (moment où l'on se prépare dans sa tête).
  if (situation === 'remaining_rest_1') return NEXT_IS_LAST_ESSENTIAL;
  if (situation.startsWith('remaining_rest_')) return null; // « Tour X sur Y » le dira au prochain effort
  if (situation.startsWith('remaining_')) return roundInfo(ctx);
  switch (situation) {
    // ── Changements de phase ──
    case 'work': {
      if (isDiscreet()) return roundInfo(ctx) || 'Go.';
      const dur = phaseDurationToSay('work', cur, ctx.mode);
      const head = roundInfo(ctx) || 'Go.';
      return dur ? `${head} Travail, ${spokenDuration(dur)}.` : head;
    }
    case 'last_round': {
      const dur = isDiscreet() ? null : phaseDurationToSay('work', cur, ctx.mode);
      return dur ? `Dernier tour. Travail, ${spokenDuration(dur)}.` : 'Dernier tour.';
    }
    case 'rest': {
      if (isDiscreet()) {
        return cur.phaseTotal > 0 ? `Repos. ${spokenDuration(cur.phaseTotal)}.` : 'Repos.';
      }
      const dur = phaseDurationToSay('rest', cur, ctx.mode);
      return dur ? `Repos. ${spokenDuration(dur)}.` : 'Repos.';
    }

    // ── MIX : changement d'exercice ──
    case 'block_start':
      // Un bloc de repos n'est pas un bloc : pas de numéro (le compte à
      // l'écran, « B 3/10 », ne compte que les exercices).
      if (cur.blockType === 'rest') return `Repos. ${blockDetail(cur)}.`;
      return `Bloc ${cur.exerciseIndex || cur.currentRound} sur ${cur.exerciseTotal || cur.totalRounds} : ${spokenBlockName(cur.blockLabel, cur.blockType)}. ${blockDetail(cur)}.`;
    case 'last_block_start':
      return `Dernier bloc : ${spokenBlockName(cur.blockLabel, cur.blockType)}. ${blockDetail(cur)}.`;
    case 'next_block':
      if (!cur.nextBlock) return null;
      if (cur.nextBlock.type === 'rest') return 'Pause dans 10 secondes.';
      // Le prochain exercice est le dernier : on le dit pendant la pause qui précède.
      return isLastExerciseNext(cur)
        ? `Ensuite, dernier bloc : ${nextBlockDetail(cur.nextBlock)}.`
        : `Ensuite : ${nextBlockDetail(cur.nextBlock)}.`;

    // ── AMRAP : une seule phase qui EST la séance ──
    case 'half':
      return `Moitié. Encore ${rounded(cur.totalLeft)}.`;
    case 'almost':
    case 'boost':
      return `Encore ${rounded(cur.phaseLeft)}.`;
    // « Tiens bon » : le style Essentiel n'a pas de mot d'appui, mais sur un AMRAP il tient
    // la place d'un repère de temps.
    case 'tough':
      return cur.phase === 'amrap' || cur.subPhase === 'amrap' ? `Encore ${rounded(cur.phaseLeft)}.` : null;

    // ── Pendant un effort ──
    case 'work_half':
      return `Encore ${spokenDuration(cur.phaseLeft)}.`;
    case 'last_10s':
      return '10 secondes.';

    // ── Pendant un repos ──
    case 'rest_half':
      return `Encore ${spokenDuration(cur.phaseLeft)} de repos.`;
    case 'rest_last_10s': {
      // Pause d'un MIX : c'est l'exercice suivant qui arrive, pas un tour.
      if (ctx.mode === 'mix' && cur.blockType === 'rest' && cur.nextBlock && cur.nextBlock.type !== 'rest') {
        return isLastExerciseNext(cur)
          ? 'Dernier bloc dans 10 secondes.'
          : `${spokenBlockName(cur.nextBlock.label, cur.nextBlock.type)} dans 10 secondes.`;
      }
      const coming = comingRound(ctx);
      return coming ? `${coming} dans 10 secondes.` : 'Reprise dans 10 secondes.';
    }

    // ── EMOM ──
    case 'emom_half':
      return `Encore ${spokenDuration(cur.phaseLeft)}.`;
    case 'emom_last_10s':
      return `${comingRound(ctx) || 'Prochain tour'} dans 10 secondes.`;

    // ── Toute la séance (hors AMRAP) : un temps de séance annoncé seul se
    // confondrait avec celui de la phase en cours (« 23 secondes » en plein
    // repos de 10 s) — on dit donc de quoi il s'agit. ──
    case 'session_half':
      // « Mi-séance » seul s'entend mal à la synthèse vocale et ne dit pas ce
      // qui reste. Pas de temps dans un MIX (un bloc BASIC rend le total
      // incertain), ni quand la phase n'a plus 8 s devant elle (repos court de
      // TABATA) : la phrase courte laisse la place au tour suivant.
      return ctx.mode === 'mix' || cur.phaseLeft < 8
        ? 'Moitié de la séance.'
        : `Moitié de la séance. Encore ${rounded(cur.totalLeft)}.`;
    case 'session_almost':
      return `Fin dans ${rounded(cur.totalLeft)}.`;
    case 'session_last_10s':
      return 'Fin dans 10 secondes.';

    case 'end':
      return 'Terminé.';
    default:
      return null;
  }
};

// Phrase « Motivant » d'un repère. Refonte du 09/12/2026 : on dit D'ABORD
// l'information (la même que le style Essentiel : tour, temps restant, durée
// du repos), PUIS un court mot d'appui tiré de VOICE_TEXTS. Sans photo de
// l'état (`ctx.cur` absent), seul le mot d'appui est dit.
//
// Repères de séance (moitié, bientôt fini, dix dernières secondes) : information
// seule, sans mot d'appui. Ils tombent souvent pile avec un changement de phase
// (« Tour 6 sur 10. Go ! » vient juste après) : la phrase entière dépasserait
// la durée d'un tour de TABATA.
export const motivatingText = (situation, ctx = {}) => {
  const { cur } = ctx;
  const say = (key, table = VOICE_TEXTS) => pickFrom(`tail_${key}`, table[key], Math.random);
  // Plusieurs repères dits dans la MÊME phrase (`ctx.crowded`, ex. « Repos. » + « Il
  // reste trois tours. ») : on ne garde que l'information, sauf pour « tiens bon » et
  // « bien parti » dont le mot d'appui est justement le but. Une phrase sans information
  // garde toujours son mot.
  const KEEP_WHEN_CROWDED = ['good_start'];
  const withTail = (info, key, table) => {
    if (!info) return say(key, table);
    if (ctx.crowded && !KEEP_WHEN_CROWDED.includes(key)) return info;
    return `${info} ${say(key, table)}`;
  };
  const left = (sec) => spokenDuration(sec);
  // Un MIX a une durée de séance incertaine (un bloc BASIC compte en montant) :
  // pas de temps de SÉANCE restant dans un MIX (celui d'une phase reste exact).
  const sessionTimeKnown = cur && ctx.mode !== 'mix';
  switch (situation) {
    case 'block_start':
    case 'last_block_start': {
      if (!cur) return null;
      const info = conciseText(situation, ctx);
      // Un bloc de repos se présente comme un repos : pas de mot d'appui.
      if (cur.blockType === 'rest') return info;
      if (situation === 'last_block_start') return withTail(info, 'last_block_start', BLOCK_TAILS);
      return cur.currentRound === 1 ? withTail(info, 'first_block', BLOCK_TAILS) : info;
    }
    case 'next_block': {
      const next = cur?.nextBlock;
      if (!next) return null;
      if (next.type === 'rest') return conciseText('next_block', ctx);
      return `${conciseText('next_block', ctx)} ${pickFrom('next_block', BLOCK_TAILS.next_block, Math.random)}`;
    }

    // ── Changements de phase ──
    case 'work': {
      const info = cur ? roundInfo(ctx) : null;
      // V1.2 (réglage « détaillé ») : en plus, la durée de l'effort, annoncée une fois.
      const dur = !cur || isDiscreet() ? null : phaseDurationToSay('work', cur, ctx.mode);
      const head = [info, dur ? `Travail, ${left(dur)}.` : null].filter(Boolean).join(' ');
      return withTail(head, 'work');
    }
    case 'last_round': {
      const dur = !cur || isDiscreet() ? null : phaseDurationToSay('work', cur, ctx.mode);
      return withTail(dur ? `Dernier tour. Travail, ${left(dur)}.` : 'Dernier tour.', 'last_round');
    }
    case 'rest': {
      // La durée du repos est dite dès qu'elle est utile (au moins 15 s) : le
      // téléphone est dans la poche, on veut savoir combien de temps on souffle.
      const known = cur && !cur.countUp && cur.phaseTotal >= 15;
      return withTail(known ? `Repos. ${left(cur.phaseTotal)}.` : 'Repos.', 'rest');
    }

    // ── AMRAP : une seule phase qui EST la séance ──
    case 'half':
      return withTail(cur ? `Moitié. Encore ${rounded(cur.totalLeft)}.` : null, 'half');
    case 'almost':
      return withTail(cur ? `Encore ${rounded(cur.phaseLeft)}.` : null, 'almost');
    case 'boost':
    case 'tip': {
      // Le repère d'abord (le temps qu'il reste), puis le mot ou le conseil.
      if (!cur) return say(situation);
      const where = ctx.mode === 'mix' ? `Encore ${rounded(cur.phaseLeft)} sur ce bloc.` : `Encore ${rounded(cur.phaseLeft)}.`;
      return `${where} ${say(situation)}`;
    }
    case 'tough': {
      // Dit après un autre repère de la même phrase : le mot seul suffit.
      if (!cur || ctx.crowded) return say('tough');
      return `${sessionTimeKnown ? `Encore ${rounded(cur.totalLeft)}.` : mixWhere(ctx)} ${say('tough')}`;
    }
    case 'good_start': {
      const info = sessionTimeKnown
        ? `Un quart de la séance. Encore ${rounded(cur.totalLeft)}.`
        : cur ? 'Un quart de la séance.' : null;
      return withTail(info, 'good_start');
    }

    // ── Pendant un effort / un repos / un tour d'EMOM ──
    case 'work_half':
      return withTail(cur ? `Encore ${left(cur.phaseLeft)}.` : null, 'work_half');
    case 'last_10s':
      return withTail('10 secondes.', 'last_10s');
    case 'rest_half':
      return withTail(cur ? `Encore ${left(cur.phaseLeft)} de repos.` : null, 'rest_half');
    case 'rest_last_10s':
      return withTail(cur ? conciseText(situation, ctx) : 'Reprise dans 10 secondes.', 'rest_last_10s');
    case 'emom_half':
      return withTail(cur ? `Encore ${left(cur.phaseLeft)}.` : null, 'emom_half');
    case 'emom_last_10s':
      return withTail(cur ? conciseText(situation, ctx) : 'Prochain tour dans 10 secondes.', 'emom_last_10s');

    // ── Toute la séance : information seule (comme le style Essentiel) ──
    case 'session_half':
    case 'session_almost':
    case 'session_last_10s':
      return cur ? conciseText(situation, ctx) : null;

    default:
      return pickText(situation);
  }
};
