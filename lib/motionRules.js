// Règles de MOUVEMENT de Flex Timer (lot 4 du plan composants/effets, 09/12/2026).
// UN seul endroit qui dit : quel mouvement pour quel déplacement, de quelle durée, et quand tout
// doit rester immobile. Fichier PUR (aucun import React Native / Reanimated) : testable en Node
// (E:\ftb\ambiance\tools\test-motion-rules.mjs). Les courbes et ressorts sont désignés par leur NOM ;
// `hooks/useMotion.js` les relie aux vrais objets de `lib/animations.js`.
//
// Principes (CLAUDE.md, brief de DA) :
//  - position, taille, transparence SEULEMENT (transform / opacity), sur le fil d'interface ;
//  - jamais de boucle permanente : seules exceptions = le reflet des squelettes et l'ambiance de saison ;
//  - effets courts (0,2 à 0,5 s), qui ne bloquent JAMAIS un appui ; un seul effet important à la fois ;
//  - cascade de 8 éléments au plus ;
//  - « Réduire les animations » (Android) = tout arrive d'emblée à sa place ; le mode allégé coupé
//    (niveau 2 : téléphone chaud ou batterie faible) fait pareil ; chaque écran doit être beau SANS effet ;
//  - le Profil est la référence (« très cool à naviguer ») : ses valeurs d'arrivée sont reprises telles quelles.

export const LEVEL_NORMAL = 0;
export const LEVEL_SLOW = 1;
export const LEVEL_OFF = 2;

/** Un mouvement par TYPE de déplacement. Les durées sont en millisecondes, les distances en dp. */
export const MOTION = Object.freeze({
  // Toucher : enfoncement à ressort (PressTap). Plus l'objet est petit, plus il s'enfonce.
  press: Object.freeze({ spring: 'springEnergetic', scale: 0.96, scaleSmall: 0.94, scaleRound: 0.9 }),

  // Arrivée d'un bloc (cascade) : monte de quelques pixels en apparaissant. Valeurs du Profil.
  enter: Object.freeze({ duration: 460, rise: 22, scaleFrom: 0.97, easing: 'easeImpact', base: 90, step: 70, max: 8 }),

  // Changement de choix (puce, onglet) : fondu de la teinte ; la pastille d'un sélecteur glisse à ressort.
  select: Object.freeze({ fade: 180, pill: Object.freeze({ damping: 15, stiffness: 230, mass: 0.8 }) }),

  // Transitions entre écrans (lot 5) : entrer ≠ revenir ≠ changer de rubrique. Jamais l'intro,
  // la transition de lancement ni le décompte.
  screen: Object.freeze({
    push: Object.freeze({ duration: 280, dx: 28, easing: 'easeImpact' }),
    back: Object.freeze({ duration: 240, dx: -20, easing: 'easeImpact' }),
    tab: Object.freeze({ duration: 220, dx: 36, easing: 'easeImpact' }),
  }),

  // Feuille du bas.
  sheet: Object.freeze({ spring: 'springSheet' }),

  // Reflet qui traverse un squelette (E1) : la SEULE boucle des écrans de chargement.
  shimmer: Object.freeze({ period: 1400, width: 0.55, angle: 18, peak: 0.1, pause: 350 }),

  // En-tête qui se replie au défilement (E2).
  header: Object.freeze({ collapseOver: 64, spring: 'springSheet' }),
});

/**
 * Les types qui comptent comme un effet IMPORTANT : on n'en joue qu'un à la fois
 * (une transition d'écran pendant une cascade d'entrée → la cascade attend ou saute).
 */
export const IMPORTANT = Object.freeze(['enter', 'screen']);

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
