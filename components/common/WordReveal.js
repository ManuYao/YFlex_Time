import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { whenCalm } from '../../lib/calmFrames';
import { onSplashCleared } from '../../lib/splash';

// Rythme : un nouveau mot toutes les 110 ms, chaque mot met ~440 ms à apparaître (4 pas).
const STEP_MS = 110;
const SPAN = 4;
const RISE = 6;

/**
 * WordReveal — une phrase dont les mots apparaissent un à un (effet E17 du plan composants/effets,
 * lot 8, 14/12/2026). Réservé à UNE phrase d'accueil : la description de la carte affichée au démarrage.
 *
 * Chaque mot est sa propre vue (pas de texte animé lettre à lettre en natif) ; UNE seule valeur partagée
 * pour toute la phrase, chaque mot en lit sa part. Joué une fois, après l'intro de démarrage et quand
 * l'écran est calme ; jamais en boucle. `play` faux, « Réduire les animations » ou mode allégé coupé :
 * la phrase est posée d'emblée.
 *
 * Les mots passent à la ligne comme un texte (rangée qui s'enroule, centrée) : la phrase doit rester
 * courte (deux lignes). Props : text, style (style du texte), play, style de la rangée `rowStyle`.
 */
function WordReveal({ text, style, rowStyle, play = true }) {
  const still = useStill();
  const words = useMemo(() => String(text ?? '').split(/\s+/).filter(Boolean), [text]);
  const end = words.length + SPAN;
  const p = useSharedValue(play && !still ? 0 : end);

  useEffect(() => {
    if (!play || still) {
      cancelAnimation(p);
      p.value = end;
      return undefined;
    }
    let stop = null;
    const off = onSplashCleared(() => {
      stop = whenCalm(() => {
        p.value = withTiming(end, { duration: end * STEP_MS, easing: Easing.linear });
      });
    });
    return () => {
      off();
      if (stop) stop();
    };
  }, []);

  return (
    <View style={[styles.row, rowStyle]}>
      {words.map((w, i) => (
        <Word key={`${i}-${w}`} word={w} index={i} p={p} style={style} />
      ))}
    </View>
  );
}

function Word({ word, index, p, style }) {
  const anim = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (p.value - index) / SPAN));
    // Sortie douce (cubique) : le mot se pose sans à-coup.
    const e = 1 - (1 - t) * (1 - t) * (1 - t);
    return { opacity: e, transform: [{ translateY: (1 - e) * RISE }] };
  });
  return <Animated.Text style={[style, anim]}>{word}</Animated.Text>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 6,
  },
});

export default memo(WordReveal);
