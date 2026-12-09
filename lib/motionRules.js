// Règles de MOUVEMENT de Flex Timer (lot 4 du plan composants/effets, 09/12/2026).
// UN seul endroit qui dit : quel mouvement pour quel déplacement, de quelle durée, et quand tout
// doit rester immobile. Fichier PUR (aucun import React Native / Reanimated) : testable en Node
// (E:\ftb\ambiance\tools\test-motion-rules.mjs). Les courbes et ressorts sont désignés par leur NOM ;
// les composants les relient aux vrais objets de `lib/animations.js`.
//
// Principes (CLAUDE.md, brief de DA) :
//  - position, taille, transparence SEULEMENT (transform / opacity), sur le fil d'interface ;
//  - jamais de boucle permanente : seules exceptions = le reflet des squelettes et l'ambiance de saison ;
//  - effets CALMES (0,4 à 0,8 s) qui ne bloquent JAMAIS un appui ; un seul effet important à la fois ;
//  - cascade de 8 éléments au plus ;
//  - « Réduire les animations » (Android) = tout arrive d'emblée à sa place ; le mode allégé coupé
//    (niveau 2 : téléphone chaud ou batterie faible) fait pareil ; chaque écran doit être beau SANS effet.
//
// 09/12/2026, retour de l'utilisateur après un essai sur téléphone : « les animations sont trop vives,
// trop rapides, j'ai l'impression que tout est pressé. Ça charge tranquillement, ça apparaît
// tranquillement, pas brutal. » => toutes les durées ont été rallongées (≈ ×1,5), les départs
// espacés, les courbes adoucies (`easeCalm` : départ doux, longue fin). Le Profil n'est plus la
// référence de vitesse (il était à 90 / 70 / 460 ms) : il suit ces règles comme tout le reste.

export const LEVEL_NORMAL = 0;
export const LEVEL_SLOW = 1;
export const LEVEL_OFF = 2;

/** Un mouvement par TYPE de déplacement. Les durées sont en millisecondes, les distances en dp. */
export const MOTION = Object.freeze({
  // Toucher : enfoncement à ressort doux (PressTap, `springPress`). Plus l'objet est petit, plus il s'enfonce.
  press: Object.freeze({ spring: 'springPress', scale: 0.96, scaleSmall: 0.94, scaleRound: 0.9 }),

  // Arrivée d'un bloc (cascade) : monte de quelques pixels en apparaissant, sans se presser.
  enter: Object.freeze({ duration: 700, rise: 18, scaleFrom: 0.98, easing: 'easeCalm', base: 140, step: 110, max: 8 }),

  // Changement de choix (puce, onglet) : fondu de la teinte ; la pastille d'un sélecteur glisse à ressort doux.
  select: Object.freeze({ fade: 260, slide: 480, pill: Object.freeze({ damping: 20, stiffness: 150, mass: 0.9 }) }),

  // Changement de rubrique (Moi / Stats / Communauté) : l'ancien contenu s'efface (`out`), un squelette
  // tient la place pendant que le nouveau se monte derrière, puis le squelette FOND de droite à gauche
  // (`wipe`, ci-dessous) pendant que le nouveau contenu apparaît dessous.
  swap: Object.freeze({ out: 220, easing: 'easeCalm' }),

  // FONTE DU SQUELETTE (E1b, 09/12/2026 : « cette animation de folie », exemple Motion `react-skeleton-shimmer`) :
  // quand le contenu est prêt, le squelette ne s'éteint pas d'un coup, il se dissout d'un bord à l'autre, avec un
  // bord TRÈS doux (`soft` = largeur de la zone qui se dissout, en part de la largeur de l'écran de chargement),
  // de la droite vers la gauche comme dans l'exemple. Le vrai contenu arrive dessous (`contentDelay` puis `contentFade`).
  // `delay` = petit temps pour que le calque de fonte soit monté avant le départ.
  wipe: Object.freeze({ duration: 1000, soft: 0.5, delay: 90, contentDelay: 160, contentFade: 700, easing: 'easeCalm' }),

  // Transitions entre écrans (lot 5) : entrer ≠ revenir ≠ changer de rubrique. Jamais l'intro,
  // la transition de lancement ni le décompte.
  screen: Object.freeze({
    push: Object.freeze({ duration: 460, dx: 28, easing: 'easeCalm' }),
    back: Object.freeze({ duration: 400, dx: -20, easing: 'easeCalm' }),
    tab: Object.freeze({ duration: 440, dx: 28, easing: 'easeCalm' }),
  }),

  // Feuille du bas.
  sheet: Object.freeze({ spring: 'springSheet' }),

  // Reflet qui traverse un squelette (E1) : la SEULE boucle des écrans de chargement. Il suit l'exemple Motion
  // (09/12/2026) : une bande de lumière douce, droite, qui traverse CHAQUE bloc, sans pause, en continu.
  shimmer: Object.freeze({ period: 1800, width: 0.55, angle: 0, peak: 0.1, pause: 0 }),

  // En-tête qui se replie au défilement (E2, VALIDÉ le 09/12 : « top »).
  header: Object.freeze({ collapseOver: 64, spring: 'springSheet' }),

  // APPARITION AU DÉFILEMENT (E24, 09/12/2026, exemple `react-text-scroll-word-reveal`) : un bloc ou une ligne de
  // texte qui entre par le bas de l'écran monte de `rise` dp en s'éclaircissant, au rythme du doigt. `zone` = part
  // de la hauteur de l'écran, au-dessus du bord du bas, où l'élément finit de se révéler. Ce qui est déjà à l'écran
  // à l'ouverture n'est pas concerné (c'est la cascade d'entrée). PAS de flou : Android < 12 ne sait pas le faire
  // et Reanimated ne le garantit pas ; le fondu + la montée font le même effet de « mise au point ».
  scrollReveal: Object.freeze({ rise: 16, scaleFrom: 0.985, zone: 0.22, minOpacity: 0 }),

  // BOUTON QUI S'OUVRE EN BOÎTE (E25, 09/12/2026, exemple `react-family-dialog`) : le bouton touché se transforme en
  // fenêtre de confirmation (même point de départ, même couleur), puis se referme sur lui. Un seul effet important
  // à la fois ; le fond s'assombrit (`scrim`) ; le texte du bouton s'efface dans le 1er tiers, celui de la fenêtre
  // arrive dans le dernier tiers (`contentIn` = part de la durée où le contenu de la fenêtre apparaît).
  morph: Object.freeze({ duration: 520, closeDuration: 420, scrim: 0.55, contentIn: 0.4, easing: 'easeCalm' }),

  // COMPTEUR À ROULEAU (E26, 09/12/2026) : quand un chiffre change, l'ancien monte et s'efface pendant que le nouveau
  // monte depuis le bas ; chaque colonne démarre `step` ms après sa voisine de droite (les unités d'abord). `travel` =
  // distance parcourue, en part de la hauteur de ligne. Fenêtre découpée à la hauteur d'une ligne.
  counter: Object.freeze({ duration: 650, step: 90, travel: 0.6, easing: 'easeCalm' }),

  // VAGUE DE CASES (E27, 09/12/2026, grille de l'activité) : les cases apparaissent en diagonale depuis le coin en
  // haut à gauche (grossissent de `scaleFrom` à 1 en s'éclaircissant). `step` = écart entre deux diagonales, réduit
  // pour que la vague entière ne dépasse jamais `maxTotal` ms.
  gridWave: Object.freeze({ step: 26, duration: 520, scaleFrom: 0.55, maxTotal: 1100, easing: 'easeCalm' }),
});

/**
 * Les types qui comptent comme un effet IMPORTANT : on n'en joue qu'un à la fois
 * (une transition d'écran pendant une cascade d'entrée → la cascade attend ou saute).
 */
export const IMPORTANT = Object.freeze(['enter', 'screen', 'morph']);

/** Types qui peuvent tourner en boucle (exceptions de la règle « jamais de boucle »). */
export const LOOPING = Object.freeze(['shimmer']);

/** Immobile ? Vrai si « Réduire les animations » est actif ou si le mode allégé est coupé (niveau 2). */
export const isStill = (reduced, level = LEVEL_NORMAL) => !!reduced || (Number(level) || 0) >= LEVEL_OFF;

/** Moment (ms) où l'élément n° `index` d'une cascade commence à arriver. Au-delà de `max`, tout arrive ensemble. */
export const staggerDelay = (index, cfg = MOTION.enter) => {
  const i = Math.max(0, Math.min(Math.floor(Number(index) || 0), cfg.max - 1));
  return cfg.base + i * cfg.step;
};

/** Durée totale d'une cascade de `count` éléments (jusqu'à la fin du dernier). */
export const staggerTotal = (count, cfg = MOTION.enter) =>
  staggerDelay(Math.max(0, count - 1), cfg) + cfg.duration;

/**
 * Réglage d'un mouvement d'arrivée selon le contexte : immobile → tout est posé d'emblée
 * (`animate: false`, durée 0) ; sinon les valeurs de la règle.
 */
export function resolveEnter({ reduced = false, level = LEVEL_NORMAL, index = 0 } = {}) {
  if (isStill(reduced, level)) return { animate: false, delay: 0, duration: 0, rise: 0, scaleFrom: 1 };
  const c = MOTION.enter;
  return { animate: true, delay: staggerDelay(index), duration: c.duration, rise: c.rise, scaleFrom: c.scaleFrom };
}

/**
 * Le reflet des squelettes : immobile → pas de reflet (le bloc reste posé) ; mode allégé ralenti (niveau 1)
 * → période doublée ; sinon la règle.
 */
export function resolveShimmer({ reduced = false, level = LEVEL_NORMAL } = {}) {
  if (isStill(reduced, level)) return { animate: false, period: 0 };
  const s = MOTION.shimmer;
  return { animate: true, period: level === LEVEL_SLOW ? s.period * 2 : s.period, width: s.width, angle: s.angle, peak: s.peak, pause: s.pause };
}

/**
 * Fonte du squelette quand l'écran est prêt : immobile → le squelette disparaît et le contenu est posé d'emblée ;
 * sinon les durées de la règle `wipe`.
 */
export function resolveWipe({ reduced = false, level = LEVEL_NORMAL } = {}) {
  if (isStill(reduced, level)) return { animate: false, duration: 0, soft: 0, delay: 0, contentDelay: 0, contentFade: 0 };
  const w = MOTION.wipe;
  return { animate: true, duration: w.duration, soft: w.soft, delay: w.delay, contentDelay: w.contentDelay, contentFade: w.contentFade };
}

/**
 * Changement de rubrique : immobile → le nouveau contenu remplace l'ancien d'emblée (`animate: false`) ;
 * sinon l'ancien s'efface (`out`), puis le squelette fond (`wipe`) pendant que le nouveau contenu arrive.
 */
export function resolveSwap({ reduced = false, level = LEVEL_NORMAL } = {}) {
  if (isStill(reduced, level)) return { animate: false, out: 0, wipe: 0, delay: 0, contentDelay: 0, contentIn: 0, soft: 0 };
  const w = MOTION.wipe;
  return { animate: true, out: MOTION.swap.out, wipe: w.duration, delay: w.delay, contentDelay: w.contentDelay, contentIn: w.contentFade, soft: w.soft };
}

/**
 * Avancement (0 → 1) d'un élément qui se révèle au défilement. `top` = distance de son bord haut au haut de l'écran
 * (position dans le contenu − défilement), `viewH` = hauteur visible. 0 tant qu'il est sous le bord du bas, 1 quand il
 * est remonté de `zone` × hauteur. Un élément déjà dans l'écran à l'ouverture est donc à 1 (aucun effet).
 */
export function scrollRevealProgress(top, viewH, zone = MOTION.scrollReveal.zone) {
  'worklet';
  const span = Math.max(1, viewH * zone);
  const p = (viewH - top) / span;
  return p < 0 ? 0 : p > 1 ? 1 : p;
}

/** Écart (ms) entre deux diagonales de la vague, réduit pour tenir dans `maxTotal`. */
export function waveStep(rows, cols, cfg = MOTION.gridWave) {
  const diagonals = Math.max(1, (Math.max(1, rows) - 1) + (Math.max(1, cols) - 1));
  return Math.min(cfg.step, Math.max(0, (cfg.maxTotal - cfg.duration) / diagonals));
}

/** Moment (ms) où la case (ligne, colonne) commence à apparaître : sa diagonale × l'écart. */
export function waveDelay(row, col, rows, cols, cfg = MOTION.gridWave) {
  const r = Math.max(0, Math.min(Math.floor(Number(row) || 0), Math.max(1, rows) - 1));
  const c = Math.max(0, Math.min(Math.floor(Number(col) || 0), Math.max(1, cols) - 1));
  return Math.round((r + c) * waveStep(rows, cols, cfg));
}

/** Durée totale de la vague (jusqu'à la fin de la dernière case). Immobile : 0. */
export function waveTotal(rows, cols, { reduced = false, level = LEVEL_NORMAL } = {}, cfg = MOTION.gridWave) {
  if (isStill(reduced, level)) return 0;
  return waveDelay(rows - 1, cols - 1, rows, cols, cfg) + cfg.duration;
}

/** Compteur à rouleau : immobile → le chiffre change d'emblée (`animate: false`). */
export function resolveCounter({ reduced = false, level = LEVEL_NORMAL } = {}) {
  if (isStill(reduced, level)) return { animate: false, duration: 0, step: 0, travel: 0 };
  const c = MOTION.counter;
  return { animate: true, duration: c.duration, step: c.step, travel: c.travel };
}

/** Bouton qui s'ouvre en boîte : immobile → la fenêtre apparaît d'emblée (fondu court seulement). */
export function resolveMorph({ reduced = false, level = LEVEL_NORMAL } = {}) {
  if (isStill(reduced, level)) return { animate: false, duration: 120, closeDuration: 120, scrim: MOTION.morph.scrim, contentIn: 0 };
  const m = MOTION.morph;
  return { animate: true, duration: m.duration, closeDuration: m.closeDuration, scrim: m.scrim, contentIn: m.contentIn };
}

/** Apparition au défilement : immobile → l'élément est posé d'emblée. */
export function resolveScrollReveal({ reduced = false, level = LEVEL_NORMAL } = {}) {
  if (isStill(reduced, level)) return { animate: false, rise: 0, scaleFrom: 1, zone: MOTION.scrollReveal.zone };
  const s = MOTION.scrollReveal;
  return { animate: true, rise: s.rise, scaleFrom: s.scaleFrom, zone: s.zone };
}

/** Une boucle est-elle permise pour ce type de mouvement ? (jamais hors exceptions, jamais en immobile.) */
export const loopAllowed = (kind, reduced, level = LEVEL_NORMAL) => LOOPING.includes(kind) && !isStill(reduced, level);

/**
 * Transition d'écran selon la direction ('push' | 'back' | 'tab', 'tab' vers la droite si `forward`).
 * Immobile : un simple fondu court (jamais un glissement).
 */
export function resolveScreen(direction, { reduced = false, level = LEVEL_NORMAL, forward = true } = {}) {
  if (isStill(reduced, level)) return { dx: 0, duration: 120, fadeOnly: true };
  const base = MOTION.screen[direction] || MOTION.screen.push;
  const sign = direction === 'tab' && !forward ? -1 : 1;
  return { dx: base.dx * sign, duration: base.duration, fadeOnly: false };
}
