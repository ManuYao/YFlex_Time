import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Circle } from 'react-native-svg';

// Halo de couleur en haut du Profil (style « Ta couleur ») : deux taches floues de la couleur
// du mode le plus joué. Dessin FIXE (aucune animation, rien en boucle) : il ne coûte qu'un
// rendu. Pas de rgba() dans un SVG (piège n°12) : couleur pleine + stopOpacity.
function ProfileGlow({ color = '#FFFFFF', neutral = false }) {
  const strong = neutral ? 0.1 : 0.42;
  const soft = neutral ? 0.05 : 0.2;
  return (
    <View style={styles.root} pointerEvents="none">
      <Svg width={620} height={620} style={styles.main}>
        <Defs>
          <RadialGradient id="pgMain" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={strong} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={310} cy={310} r={310} fill="url(#pgMain)" />
      </Svg>
      <Svg width={420} height={420} style={styles.side}>
        <Defs>
          <RadialGradient id="pgSide" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={soft} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={210} cy={210} r={210} fill="url(#pgSide)" />
      </Svg>
    </View>
  );
}

export default memo(ProfileGlow);

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  main: { position: 'absolute', left: -170, top: -200 },
  side: { position: 'absolute', right: -210, top: 110 },
});
