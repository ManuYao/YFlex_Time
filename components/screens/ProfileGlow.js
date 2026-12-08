import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Ellipse } from 'react-native-svg';

// Brume de couleur en haut du Profil (style « Ta couleur », retouche du 09/12/2026) : deux
// grandes taches OVALES très diffuses, plus de disque net. Le dégradé suit la forme de l'ellipse
// et son bord se perd doucement, comme la brume de la maquette. Dessin FIXE (aucune animation,
// rien en boucle). Pas de rgba() dans un SVG (piège n°12) : couleur pleine + stopOpacity.
function ProfileGlow({ color = '#FFFFFF', neutral = false }) {
  const strong = neutral ? 0.08 : 0.34;
  const soft = neutral ? 0.04 : 0.14;
  return (
    <View style={styles.root} pointerEvents="none">
      <Svg width={760} height={420} style={styles.main}>
        <Defs>
          <RadialGradient id="pgMain" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={strong} />
            <Stop offset="0.5" stopColor={color} stopOpacity={strong * 0.5} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={380} cy={210} rx={380} ry={210} fill="url(#pgMain)" />
      </Svg>
      <Svg width={560} height={300} style={styles.side}>
        <Defs>
          <RadialGradient id="pgSide" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={soft} />
            <Stop offset="0.5" stopColor={color} stopOpacity={soft * 0.5} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={280} cy={150} rx={280} ry={150} fill="url(#pgSide)" />
      </Svg>
    </View>
  );
}

export default memo(ProfileGlow);

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  main: { position: 'absolute', left: -180, top: -120 },
  side: { position: 'absolute', right: -200, top: 150 },
});
