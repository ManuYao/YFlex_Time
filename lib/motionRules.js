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
  // de la droite vers la gauche comme dans l'exemple. Le vrai contenu est révélé par le MÊME bord, dans le même sens et
  // à la même seconde (`wipeRevealOffset` ci-dessous) : aucun fondu global à part, donc aucune impression de
  // clignotement (retour du 09/12 : « l'apparition dans le même sens que le balai, la fin synchronisée »).
  // `delay` = petit temps pour que le calque de fonte soit monté avant le départ.
  // 10/12/2026 (« on enlève le glissement de fin ») : le squelette ne glisse plus de droite à gauche, il S'ÉTEINT en fondu
  // (`duration`) sur place ; PUIS les blocs arrivent un à un comme sur Mix et Partage (Reveal). `duration` doit rester égal à
  // `CALM.lead` (lib/calmFrames.js) : c'est le temps que les blocs attendent avant de partir.
  wipe: Object.freeze({ duration: 400, soft: 0.5, delay: 60, easing: 'easeCalm' }),

  // TEMPS MINIMUM DU SQUELETTE (retour du 09/12 sur l'OTA 19.4.56 : « il n'attend pas de faire l'animation complète, il
  // passe à autre chose, c'est pas beau et ça ressemble pas à notre maquette »). La planche montre le squelette
  // 2,4 s avant la fonte ; sur le téléphone les données sont déjà là, alors le squelette ne restait que quelques
  // images derrière le rideau. Maintenant il reste visible au moins `minShow` ms DEPUIS QUE L'ÉCRAN EST DÉCOUVERT
  // (= un passage complet du reflet, `shimmer.period`) ; `minShowSwap` pour un changement de rubrique.
  skeleton: Object.freeze({ minShow: 1800, minShowSwap: 1400 }),

  // Transitions entre écrans (lot 5) : entrer ≠ revenir ≠ changer de rubrique. Jamais l'intro,
  // la transition de lancement ni le décompte.
  screen: Object.freeze({
    push: Object.freeze({ duration: 460, dx: 28, easing: 'easeCalm' }),
    back: Object.freeze({ duration: 400, dx: -20, easing: 'easeCalm' }),
    tab: Object.freeze({ duration: 440, dx: 28, easing: 'easeCalm' }),
  }),

  // RIDEAU EN BIAIS (lot 5, 09/12/2026 : « transition entre pages », ses images : une lame en parallélogramme balaie
  // l'écran, la page change derrière, puis la lame repart ; décision « oui, pour TOUS les changements de page »).
  // `cover` = la lame couvre l'écran, `exit` = elle le découvre, `slant` = inclinaison des bords (degrés),
  // `widthFactor` = largeur de la lame en largeur d'écran (assez large pour couvrir malgré l'inclinaison),
  // `calmCap` = attente maximale que le téléphone ait fini de construire la nouvelle page avant de découvrir
  // (lib/calmFrames.js), `failSafe` = au bout de ce temps la navigation part quoi qu'il arrive (jamais bloqué).
  // La page change à l'instant où la lame couvre tout (à mi-course). JAMAIS : intro, transition « FLEX », décompte,
  // séance (lib/pageCurtainShape.js, `CURTAIN_EXCLUDED`).
  // Copie fidèle de la planche validée (section 5, « validé à 3 000 000 % ») : lame de 1,7 écran de large, clip
  // (0 0, 88 % 0, 100 % 100 %, 12 % 100 %) = `lean` 0,12, courbe (.45, 0, .55, 1), 0,9 s en tout, la page change à
  // mi-course. Seule différence voulue : si la nouvelle page n'est pas encore construite, la lame attend (retenue).
  curtain: Object.freeze({ cover: 400, exit: 400, holdMin: 100, pathWait: 500, lean: 0.12, widthFactor: 1.7, calmCap: 700, failSafe: 3200 }),

  // Feuille du bas.
  sheet: Object.freeze({ spring: 'springSheet' }),

  // Reflet qui traverse un squelette (E1) : la SEULE boucle des écrans de chargement. Il suit l'exemple Motion
  // (09/12/2026) : une bande de lumière douce, droite, qui traverse CHAQUE bloc, sans pause, en continu.
  shimmer: Object.freeze({ period: 1800, width: 0.55, angle: 0, peak: 0.1, pause: 0 }),

  // En-tête qui se replie au défilement (E2, VALIDÉ le 09/12 : « top » ; RÉÉCRIT le 16/12, voir `headerFold`). Copie de la
  // planche (section 6) : sur les `collapseOver` premiers pixels le grand titre, qui RESTE en haut à gauche, passe de 100 %
  // à `titleScale` de sa taille (26 → 18) et la ligne d'explication s'efface ; il suit le doigt. En remontant, tout revient.
  header: Object.freeze({ collapseOver: 64, titleScale: 0.7 }),

  // APPARITION AU DÉFILEMENT (E24, 09/12/2026, exemple `react-text-scroll-word-reveal`) : un bloc ou une ligne de
  // texte qui entre par le bas de l'écran monte de `rise` dp en s'éclaircissant, au rythme du doigt. `zone` = part
  // de la hauteur de l'écran, au-dessus du bord du bas, où l'élément finit de se révéler. Ce qui est déjà à l'écran
  // à l'ouverture n'est pas concerné (c'est la cascade d'entrée). PAS de flou : Android < 12 ne sait pas le faire
  // et Reanimated ne le garantit pas ; le fondu + la montée font le même effet de « mise au point ».
  // `zone` 0,40 (retour du 09/12 : « trop rapide » à 0,22) : l'apparition s'étale sur près de la moitié de l'écran.
  scrollReveal: Object.freeze({ rise: 16, scaleFrom: 0.985, zone: 0.4, minOpacity: 0 }),

  // BOUTON QUI S'OUVRE EN BOÎTE (E25, 09/12/2026, exemple `react-family-dialog`) : le bouton touché se transforme en
  // fenêtre de confirmation (même point de départ, même couleur), puis se referme sur lui. Un seul effet important
  // à la fois ; le fond s'assombrit (`scrim`) ; le texte du bouton s'efface dans le 1er tiers. DEUX TEMPS (retour du
  // 09/12 : « une micro impression de saccade » quand le texte arrivait pendant que la fenêtre grandissait) :
  // à l'ouverture la fenêtre grandit, PUIS son texte apparaît sur place (`textIn` ms, à `textGap` de la durée, sans
  // aucun déplacement) ; à la fermeture le texte s'efface d'abord (`textOut` ms), PUIS la fenêtre rétrécit.
  morph: Object.freeze({ duration: 520, closeDuration: 420, scrim: 0.55, textGap: 0.94, textIn: 260, textOut: 140, easing: 'easeCalm' }),

  // COMPTEUR À ROULEAU (E26, 09/12/2026) : quand un chiffre change, l'ancien monte et s'efface pendant que le nouveau
  // monte depuis le bas ; chaque colonne démarre `step` ms après sa voisine de droite (les unités d'abord). `travel` =
  // distance parcourue, en part de la hauteur de ligne. Fenêtre découpée à la hauteur d'une ligne.
  counter: Object.freeze({ duration: 650, step: 90, travel: 0.6, easing: 'easeCalm' }),

  // VAGUE DE CASES (E27, 09/12/2026, grille de l'activité) : les cases apparaissent en diagonale depuis le coin en
  // haut à gauche (grossissent de `scaleFrom` à 1 en s'éclaircissant). `step` = écart entre deux diagonales, réduit
  // pour que la vague entière ne dépasse jamais `maxTotal` ms.
  gridWave: Object.freeze({ step: 26, duration: 520, scaleFrom: 0.55, maxTotal: 1100, easing: 'easeCalm' }),

  // CARTE AGRANDIE (10/12/2026, Profil › Stats › Activité) : toucher le CENTRE d'une carte l'agrandit légèrement (lift,
  // 6 %) au premier plan ; le fond se floute (blur, bas : un flou fort fait ressortir des bandes sur le dégradé) et
  // s'assombrit (scrim). On referme en touchant le fond ou avec le retour d'Android : la carte redevient elle-même.
  focus: Object.freeze({ duration: 460, closeDuration: 360, lift: 1.06, scrim: 0.5, blur: 24, easing: 'easeCalm' }),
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
  if (isStill(reduced, level)) return { animate: false, duration: 0, soft: 0, delay: 0, minShow: 0 };
  const w = MOTION.wipe;
  return { animate: true, duration: w.duration, soft: w.soft, delay: w.delay, minShow: MOTION.skeleton.minShow };
}

/**
 * Où commence la rampe de la fonte (coordonnées du calque, depuis la gauche) : `gw` quand rien n'a fondu, `-bord` quand
 * tout a fondu. À gauche de ce point le squelette est plein ; la rampe (largeur `bord` = `gw * soft`) s'étend à droite ;
 * à droite de la rampe le squelette a disparu. Le front avance de la DROITE vers la GAUCHE.
 */
export function wipeEdgeStart(wipe, gw, soft = MOTION.wipe.soft) {
  'worklet';
  if (!(gw > 0)) return 0;
  const edge = Math.max(24, gw * soft);
  return gw - wipe * (gw + edge);
}

/**
 * Révélation du contenu le long de la MÊME rampe que la fonte du squelette (même sens, même fin). `wipe` = avancement
 * (0 → 1), `gw` = largeur du calque, `soft` = largeur du bord. Rend le décalage horizontal de la « fenêtre » qui laisse
 * voir le contenu : `gw` quand rien n'est révélé, 0 quand tout l'est. La fenêtre commence au DÉBUT de la rampe ; un
 * voile (de la couleur du fond, opaque au bord de la fenêtre puis qui s'efface sur toute la rampe) cache son bord net :
 * le contenu apparaît donc en douceur, complémentaire du squelette qui s'efface (opacité squelette + opacité contenu = 1,
 * comme dans la planche). Aucun masque natif.
 */
export function wipeRevealOffset(wipe, gw, soft = MOTION.wipe.soft) {
  'worklet';
  if (!(gw > 0) || wipe >= 1) return 0;
  const t0 = wipeEdgeStart(wipe, gw, soft);
  return t0 < 0 ? 0 : t0 > gw ? gw : t0;
}

/**
 * En-tête qui se replie, version 2 (16/12/2026, comme la planche section 6). Le grand titre RESTE en haut à gauche et
 * rétrécit (`scale`, de 1 à `titleScale`) ; la ligne d'explication s'efface (`subOpacity`), plus vite que le titre ne
 * rétrécit (partie aux 6 dixièmes du repli). `y` = défilement (px ; rebond négatif = 0), `k` : 0 = déplié, 1 = replié.
 * Que des échelles et des opacités : la v1 animait une HAUTEUR (`maxHeight`), suspecte du plantage OutOfMemoryError du
 * 10/12. Ne capture rien : tout arrive en arguments (des nombres), appelable depuis un style animé.
 */
export function headerFold(y, over, titleScale) {
  'worklet';
  const k = !(y > 0) || !(over > 0) ? 0 : y >= over ? 1 : y / over;
  const s = titleScale > 0 && titleScale <= 1 ? titleScale : 1;
  return { k, scale: 1 - (1 - s) * k, subOpacity: k >= 0.6 ? 0 : 1 - k / 0.6 };
}

/** Les arrêts de la rampe (opacité du squelette, de pleine à vide, lisse) : le voile du contenu a EXACTEMENT les mêmes. */
export const WIPE_RAMP = Object.freeze([1, 0.9, 0.5, 0.1, 0]);

/**
 * Changement de rubrique : immobile → le nouveau contenu remplace l'ancien d'emblée (`animate: false`) ;
 * sinon l'ancien s'efface (`out`), puis le squelette fond (`wipe`) pendant que le nouveau contenu arrive.
 */
export function resolveSwap({ reduced = false, level = LEVEL_NORMAL } = {}) {
  if (isStill(reduced, level)) return { animate: false, out: 0, wipe: 0, delay: 0, soft: 0, minShow: 0 };
  const w = MOTION.wipe;
  return { animate: true, out: MOTION.swap.out, wipe: w.duration, delay: w.delay, soft: w.soft, minShow: MOTION.skeleton.minShowSwap };
}

/**
 * Avancement (0 → 1) d'un élément qui se révèle au défilement. `top` = distance de son bord haut au haut de l'écran
 * (position dans le contenu − défilement), `viewH` = hauteur visible. 0 tant qu'il est sous le bord du bas, 1 quand il
 * est remonté de `zone` × hauteur. Un élément déjà dans l'écran à l'ouverture est donc à 1 (aucun effet).
 * `height` (facultatif, 15/12/2026) = hauteur de la boîte : une boîte plus courte que la zone est entière dès qu'elle est
 * TOUT ENTIÈRE à l'écran (sinon la dernière boîte d'une page, qui ne peut pas remonter plus haut, restait à demi transparente).
 */
export function scrollRevealProgress(top, viewH, zone = MOTION.scrollReveal.zone, height = 0) {
  'worklet';
  const zoneSpan = viewH * zone;
  const span = Math.max(1, height > 0 ? Math.min(zoneSpan, height) : zoneSpan);
  const p = (viewH - top) / span;
  return p < 0 ? 0 : p > 1 ? 1 : p;
}

/**
 * Effet de défilement d'une LISTE (30/12/2026) : où en est une ligne par rapport aux deux bords de la fenêtre.
 * `top`, `height` = sa place dans le contenu ; `scrollY`, `viewH`, `contentH` = le défilement. Elle rapetisse et
 * s'efface près du bord du bas (tant qu'il reste de la liste dessous) et près du bord du haut (dès qu'on a défilé).
 * Aux deux bouts de la liste, et dans une liste qui tient à l'écran, tout est plein.
 */
export function listEdge(top, height, scrollY, viewH, contentH) {
  'worklet';
  const full = { opacity: 1, scale: 1, shift: 0 };
  if (!(viewH > 0) || !(height > 0) || !(contentH > viewH)) return full;
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const zone = Math.min(120, viewH * 0.3);
  const rel = top - scrollY;
  const low = (1 - clamp((viewH - rel) / zone)) * clamp((contentH - viewH - scrollY) / zone);
  const high = (1 - clamp((rel + height) / zone)) * clamp(scrollY / zone);
  const raw = Math.max(low, high);
  if (raw <= 0) return full;
  const a = raw * raw * (3 - 2 * raw);
  return { opacity: 1 - 0.9 * a, scale: 1 - 0.14 * a, shift: (low >= high ? 1 : -1) * 16 * a };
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
  if (isStill(reduced, level)) return { animate: false, duration: 120, closeDuration: 120, scrim: MOTION.morph.scrim, textGap: 0, textIn: 0, textOut: 0 };
  const m = MOTION.morph;
  return { animate: true, duration: m.duration, closeDuration: m.closeDuration, scrim: m.scrim, textGap: m.textGap, textIn: m.textIn, textOut: m.textOut };
}

/** Carte agrandie : immobile → elle apparaît d'emblée à sa taille (fondu court seulement), sans grossir. */
export function resolveFocus({ reduced = false, level = LEVEL_NORMAL } = {}) {
  const f = MOTION.focus;
  if (isStill(reduced, level)) return { animate: false, duration: 120, closeDuration: 120, lift: 1, scrim: f.scrim, blur: f.blur };
  return { animate: true, duration: f.duration, closeDuration: f.closeDuration, lift: f.lift, scrim: f.scrim, blur: f.blur };
}

/**
 * Quelle case d'une grille est touchée ? (`x`, `y` en dp dans la grille ; `size` = côté d'une case, `gap` = espace.)
 * Rend { row, col } ou null (hors grille ou dans l'espace entre deux cases : on ne devine pas).
 */
export function gridCellAt(x, y, { rows, cols, size, gap }) {
  const pitch = size + gap;
  if (!(pitch > 0) || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0) return null;
  const col = Math.floor(x / pitch);
  const row = Math.floor(y / pitch);
  if (col >= cols || row >= rows) return null;
  if (x - col * pitch > size || y - row * pitch > size) return null;
  return { row, col };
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
 * Rideau en biais : seulement à pleine forme. Immobile (« Réduire les animations », mode allégé coupé) OU mode allégé
 * ralenti (téléphone qui chauffe : une transition à durée doublée serait pire que pas de transition) → pas de rideau,
 * la page change d'emblée avec le fondu court de la pile de navigation.
 */
export function resolveCurtain({ reduced = false, level = LEVEL_NORMAL } = {}) {
  // 10/12/2026 (« la transition peut ne plus apparaître au bout d'un moment ») : l'économie d'énergie la coupait dès le niveau 1
  // (téléphone qui chauffe). Elle ne coûte qu'un tracé glissé sur le fil d'interface : on la garde au niveau 1, et on ne la
  // coupe qu'au niveau 2 (comme tous les effets) ou en « réduire les animations ».
  if (isStill(reduced, level)) return { animate: false };
  return { animate: true, ...MOTION.curtain };
}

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
