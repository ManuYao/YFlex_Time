import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { withAlpha } from '../../lib/profileLookShape';

const GLOW_H = 560;
// Couleur du fond du Profil en bas de la lueur (GradientBackground « ambiance »).
const PAGE_INK = '#0A0A0A';

// Lueur de couleur en haut du Profil (style « Ta couleur », retouche du 08/12/2026) : un
// dégradé en diagonale, de la couleur du profil en haut à gauche vers le fond, comme la
// maquette. Plus de disque ni d'ovale : le dégradé natif est lisse, sans bord. Un second
// dégradé, vertical, fond le bas de la lueur dans le fond de la page (aucune arête).
// Dessin FIXE : aucune animation, rien en boucle.
function ProfileGlow({ color = '#FFFFFF', neutral = false }) {
  const strong = neutral ? 0.12 : 0.42;
  return (
    <View style={styles.root} pointerEvents="none">
      <LinearGradient
        colors={[withAlpha(color, strong), withAlpha(color, strong * 0.4), withAlpha(color, 0)]}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.7 }}
        style={styles.layer}
      />
      <LinearGradient
        colors={['rgba(10,10,10,0)', PAGE_INK]}
        start={{ x: 0.5, y: 0.4 }}
        end={{ x: 0.5, y: 1 }}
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
