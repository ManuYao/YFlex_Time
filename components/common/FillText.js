import { memo, useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from 'react-native-reanimated';

/**
 * FillText — texte qui se remplit pendant un téléchargement (effet E14 du plan composants/effets, lot 9,
 * 14/12/2026). Le texte est posé une fois en couleur éteinte ; une copie en couleur pleine, de MÊME largeur,
 * est découverte de gauche à droite selon `progress` (valeur partagée Reanimated, 0 → 1).
 *
 * Tout se passe sur le fil de l'interface : la progression ne redessine aucun composant React (important : le
 * téléchargement d'une mise à jour inonde déjà l'app de messages, voir lib/otaState.js). Les sauts de la
 * progression sont lissés (300 ms) pour que le remplissage avance d'un geste continu.
 *
 * Props : text, progress (valeur partagée), style (celui du texte, alignement compris), dimColor, fillColor.
 */
function FillText({ text, progress, style, dimColor = 'rgba(255,255,255,0.28)', fillColor = '#FFFFFF' }) {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e) => setWidth(Math.ceil(e.nativeEvent.layout.width)), []);

  const shown = useDerivedValue(() =>
    withTiming(Math.min(1, Math.max(0, Number(progress?.value) || 0)), { duration: 300 })
  );
  const clip = useAnimatedStyle(() => ({ width: shown.value * width }));

  return (
    <View accessible accessibilityLabel={text}>
      <Text onLayout={onLayout} style={[style, { color: dimColor }]}>
        {text}
      </Text>
      {width > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.clip, clip]}>
          <Text style={[style, { color: fillColor, width }]}>{text}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
});

export default memo(FillText);
