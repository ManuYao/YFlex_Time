import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { TILE_RADIUS } from './profileTheme';

/**
 * Rubrique « Communauté » du Profil : de la couleur et un rythme (09/12/2026, préparation avant la
 * refonte globale). Chaque bloc a SA teinte (couleurs déjà dans l'app : cyan du chef d'orchestre,
 * orange de la pyramide, violet du partage, vert EMOM, rose du combo, jaune TABATA) au lieu de
 * quatre tuiles blanches identiques. La teinte est un dégradé qui s'éteint vers le coin opposé :
 * aucun bord de lueur visible (règle « DA actuelle »).
 */
export const COMMUNITY = {
  find: '#4DD8E8',
  ranking: '#FF9A4D',
  profile: '#9575FF',
  mix: '#1FC777',
  publish: '#FF5FA2',
  feed: '#FFC933',
};

export const RANK_COLORS = ['#F0C954', '#C9CED8', '#D9935B'];

// Rythme vertical : un bloc d'accueil (hero) collé à ce qui suit, puis de l'air entre les sections.
export const SECTION_GAP = 30;
export const ROW_GAP = 12;

/** `#RRGGBB` + opacité → `rgba(...)` (jamais dans react-native-svg : l'alpha y est ignoré). */
export function withAlpha(hex, alpha) {
  const h = String(hex || '#FFFFFF').replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * Tuile arrondie à fond teinté. Le dégradé est le premier enfant (derrière tout), il est coupé par
 * les coins arrondis de la tuile et finit presque à zéro.
 */
export function CommunityTile({ tint, strength = 0.22, radius = TILE_RADIUS, style, children }) {
  return (
    <View style={[styles.tile, { borderRadius: radius }, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(tint, strength), withAlpha(tint, 0.03)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.05)' },
});
