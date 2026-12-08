import { fonts } from '../../lib/fonts';

/**
 * Grammaire visuelle commune du Profil, style « Ta couleur » (maquette B choisie par
 * l'utilisateur le 08/12/2026, après une première version jugée « trop rigide ») :
 *  - des TUILES de tailles variées (pleine largeur ou demi-largeur), très arrondies, sans
 *    bordure, sur un fond à peine éclairci ;
 *  - le titre d'une tuile est DANS la tuile, en casse normale (plus de petits titres en
 *    capitales au-dessus des cartes) ;
 *  - une seule couleur : celle du mode le plus joué (lib/profileLookShape.js), passée en
 *    `accent` aux composants. Le texte posé sur cette couleur est toujours sombre (ON_ACCENT).
 *    L'or reste réservé au Premium.
 */
export const TILE_RADIUS = 28;
export const TILE_GAP = 12;

export const tileStyle = {
  backgroundColor: 'rgba(255,255,255,0.06)',
  borderRadius: TILE_RADIUS,
  padding: 20,
};

export const tileTitleStyle = {
  fontFamily: fonts.sansExtraBold,
  fontSize: 17,
  color: '#FFFFFF',
};

export const tileLabelStyle = {
  fontFamily: fonts.sansBold,
  fontSize: 13,
  color: 'rgba(255,255,255,0.65)',
};

export const tileNoteStyle = {
  fontFamily: fonts.sansMedium,
  fontSize: 12.5,
  lineHeight: 17,
  color: 'rgba(255,255,255,0.55)',
};

// Grand chiffre (police des chiffres) : hauteur de ligne ×1,18 au moins (piège n°15).
export const bigNumberStyle = (size) => ({
  fontFamily: fonts.display,
  fontSize: size,
  lineHeight: Math.ceil(size * 1.18),
  color: '#FFFFFF',
  includeFontPadding: false,
});
