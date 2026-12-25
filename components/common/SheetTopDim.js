import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { SHEET_BACKDROP, useSheetTopDims } from '../../lib/sheetDim';

// Une bande par feuille ouverte : deux feuilles l'une sur l'autre s'assombrissent comme leurs voiles.
function Strip({ height, opacity }) {
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View pointerEvents="none" style={[styles.strip, { height }, style]} />;
}

/** Monté une fois à la racine (app/_layout.js). Voir lib/sheetDim.js. */
export default function SheetTopDim() {
  const strips = useSheetTopDims();
  return strips.map((s) => <Strip key={s.id} height={s.height} opacity={s.opacity} />);
}

const styles = StyleSheet.create({
  strip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: SHEET_BACKDROP,
  },
});
