// Surfaces « verre doux » de Flex Timer (piste D, choisie par l'utilisateur le 08/12/2026) :
// plus de bordure dure ni de cercle décoratif dans un coin ; une teinte (la couleur du mode ou du
// Profil) qui s'éclaircit vers le haut, et un reflet d'un pixel en haut. Règles PURES, sans React
// Native (test Node : E:\ftb\ambiance\tools\test-soft-surface.mjs).
//
// Translucidité par ALPHA et dégradé seulement : jamais de vrai flou (BlurView fait des bandes sur
// un dégradé et coûte de la batterie). Sans couleur donnée, la surface est blanche translucide.

export const SURFACE_RADIUS = Object.freeze({ card: 26, row: 24, tile: 20 });

// Reflet d'un pixel en haut d'une surface (boxShadow intérieur, Android 10+ ; avant : rien, sans casse).
export const SURFACE_HIGHLIGHT = 'inset 0 1px 0 rgba(255,255,255,0.07)';

// Élément choisi (ligne, tuile) : anneau intérieur clair, sans bordure (la taille ne bouge pas).
export const SURFACE_SELECTED = 'inset 0 0 0 1.5px rgba(255,255,255,0.55)';

// Champ de saisie (pseudo, bio, poids…) : verre doux, sans contour dur. À étaler dans le style.
export const SOFT_FIELD = Object.freeze({
  backgroundColor: 'rgba(255,255,255,0.07)',
  borderRadius: SURFACE_RADIUS.tile,
  boxShadow: SURFACE_HIGHLIGHT,
});

// Dégradé en DIAGONALE (comme la lueur du Profil) : la teinte est la plus présente en haut à gauche
// et se fond dans le décor vers le bas à droite, au lieu d'un bloc uniforme. Utilisé par les composants.
export const SURFACE_START = Object.freeze({ x: 0, y: 0 });
export const SURFACE_END = Object.freeze({ x: 1, y: 1 });

// Opacités [haut, bas] par niveau. 1 = carte principale, 2 = surface calme, 3 = bouton ou bandeau
// (plus marqué). Allégées le 08/12 au retour de l'utilisateur (« trop fortes, des blocs sortis de
// l'app ») : le bas tend vers presque rien, pour que la surface se fonde dans le fond.
const TINTED = {
  1: [0.13, 0.025],
  2: [0.08, 0.015],
  3: [0.17, 0.06],
};
const NEUTRAL = {
  1: [0.065, 0.012],
  2: [0.045, 0.01],
  3: [0.1, 0.035],
};

const HEX = /^#?([0-9a-f]{6})$/i;

/** `#9575FF` + 0.3 → `rgba(149,117,255,0.3)` ; valeur illisible → blanc translucide. */
export const tint = (hex, alpha) => {
  const m = HEX.exec(String(hex ?? ''));
  const v = m ? parseInt(m[1], 16) : 0xffffff;
  const a = Math.max(0, Math.min(1, Number(alpha) || 0));
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
};

/**
 * Dégradé d'une surface : `[haut, bas]` en rgba, prêt pour LinearGradient (de haut en bas, un peu
 * en diagonale côté composant). `level` hors 1..3 retombe sur 2.
 */
export const softSurface = (color, level = 2) => {
  const lv = level === 1 || level === 3 ? level : 2;
  const table = HEX.test(String(color ?? '')) ? TINTED : NEUTRAL;
  const [top, bottom] = table[lv];
  return [tint(color, top * previewMul[0]), tint(color, bottom * previewMul[1])];
};

/**
 * Aperçu de TEXTURE, pour la galerie de test seulement (lot 10 bis : juger les textures sur le
 * téléphone) : multiplie les opacités [haut, bas] de toutes les surfaces. « actuel » = [1, 1], rien ne
 * change. « mat » remonte surtout le bas : le dégradé devient plus uniforme. La galerie remet
 * « actuel » en partant. À retirer avec les outils de test avant la 30.0.0.
 */
export const SURFACE_PREVIEWS = Object.freeze({
  actuel: Object.freeze([1, 1]),
  leger: Object.freeze([0.7, 0.7]),
  marque: Object.freeze([1.4, 1.4]),
  mat: Object.freeze([0.9, 2.2]),
});
let previewId = 'actuel';
let previewMul = SURFACE_PREVIEWS.actuel;
export const setSurfacePreview = (id) => {
  previewId = SURFACE_PREVIEWS[id] ? id : 'actuel';
  previewMul = SURFACE_PREVIEWS[previewId];
};
export const getSurfacePreview = () => previewId;

/** Fond d'un interrupteur éteint : la teinte à 26 %, ou un gris translucide sans couleur. */
export const trackOff = (color) => (HEX.test(String(color ?? '')) ? tint(color, 0.18) : 'rgba(255,255,255,0.10)');

/** Halo discret autour d'un interrupteur allumé (anneau de 4 px, jamais une lueur étalée). */
export const trackOnRing = (color) => `0 0 0 4px ${tint(color, 0.12)}`;
