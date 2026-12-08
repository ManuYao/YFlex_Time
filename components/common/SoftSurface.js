import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import {
  SURFACE_END,
  SURFACE_HIGHLIGHT,
  SURFACE_RADIUS,
  SURFACE_START,
  softSurface,
} from '../../lib/softSurface';

/**
 * SoftSurface — la surface « verre doux » de l'app (piste D, 08/12/2026) : une carte, une ligne ou
 * un bandeau SANS bordure dure ni cercle décoratif. Un dégradé translucide teinté par `color`
 * (la couleur du mode ou du Profil), plus clair vers le haut, et un reflet d'un pixel en haut.
 * Règles et valeurs : lib/softSurface.js (pure, testée).
 *
 * Props : color (hex, sinon blanc translucide), level 1 | 2 | 3 (1 = carte principale, 2 = surface
 * calme, 3 = plus marqué : bouton, bandeau), radius (défaut 26), style, ...le reste d'une View.
 *
 * Translucidité par alpha seulement : pas de BlurView (bandes sur un dégradé, batterie). Le grain du
 * fond (GradientBackground) se devine donc à travers, comme dans la maquette.
 */
function SoftSurface({ color, level = 2, radius = SURFACE_RADIUS.card, style, children, ...rest }) {
  const colors = softSurface(color, level);
  return (
    <View
      {...rest}
      style={[{ borderRadius: radius, overflow: 'hidden', boxShadow: SURFACE_HIGHLIGHT }, style]}
    >
      <LinearGradient
        colors={colors}
        start={SURFACE_START}
        end={SURFACE_END}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

export default memo(SoftSurface);
