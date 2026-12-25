import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { withAlpha } from '../../lib/profileLookShape';

const GLOW_H = 560;
// Lueur de couleur en haut du Profil (style « Ta couleur », retouche du 08/12/2026) : un
// dégradé en diagonale, de la couleur du profil en haut à gauche vers le fond, comme la
// maquette. Plus de disque ni d'ovale : le dégradé natif est lisse, sans bord. La lueur se fond
// en TRANSPARENT (jamais dans une couleur de fond opaque : un bloc opaque qui glissait avec le
// défilement cachait le grain du fond et se voyait comme une « div » qui bouge, retour du 08/12).
// Dessin FIXE : aucune animation, rien en boucle.
function ProfileGlow({ color = '#FFFFFF', neutral = false }) {
  const strong = neutral ? 0.12 : 0.42;
  return (
    <View style={styles.root} pointerEvents="none">
      <LinearGradient
        colors={[withAlpha(color, strong), withAlpha(color, strong * 0.35), withAlpha(color, 0)]}
        locations={[0, 0.4, 0.7]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 1 }}
        style={styles.layer}
      />
    </View>
  );
}

export default memo(ProfileGlow);

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  layer: { position: 'absolute', top: 0, left: 0, right: 0, height: GLOW_H },
});
