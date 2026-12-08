import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import PressTap from '../common/PressTap';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';
import { useProfileStill } from './profileMotion';

// Violet du mode partage : « ce bloc est vu par les autres » (08/12/2026).
export const SHARE_VIOLET = '#9575FF';
const VIOLET_SOFT = '#B7A3FF';
const TICKS = 31;
const FADE = { duration: 260 };
const NO_TRIM = { top: 0, bottom: 0 };

/**
 * Enveloppe d'un bloc du Profil. L'arbre est TOUJOURS le même (un bloc qui change de forme à
 * l'ouverture du mode partage se remonterait et sauterait). Hors mode partage : rien de plus que
 * le bloc. En mode partage : un appui montre le bloc aux autres ou le cache.
 *
 * Même grammaire que le reste de l'app (liseré fin, graduations de l'anneau, capitales espacées) :
 * caché = assombri ; visible = lueur violette + graduations qui s'allument. L'étiquette PRIVÉ /
 * VISIBLE se pose À CHEVAL sur le liseré du haut, jamais sur le contenu.
 *
 * Hors mode partage, un bloc EN LIGNE garde un halo violet très discret DERRIÈRE lui (on voit d'un
 * coup d'œil ce que les autres voient, sans rouvrir le mode partage).
 *
 * `trim` = marges du bloc (haut / bas) à exclure de la surface touchable et colorée : sans ça le
 * voile couvrirait l'espace entre deux blocs et ils sembleraient collés.
 */
export default function ShareBlock({ edit, on, onPress, radius = 28, style, trim = NO_TRIM, children }) {
  const still = useProfileStill();
  const lit = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    lit.value = still ? (on ? 1 : 0) : withTiming(on ? 1 : 0, FADE);
  }, [on, still]);

  const onStyle = useAnimatedStyle(() => ({ opacity: lit.value }));
  const offStyle = useAnimatedStyle(() => ({ opacity: 1 - lit.value }));

  const top = trim.top || 0;
  const bottom = trim.bottom || 0;
  const inset = Math.max(14, radius * 0.7);
  return (
    <View style={style}>
      {/* Halo DERRIÈRE le bloc (rien par-dessus, le contenu garde ses couleurs) : il garde en mémoire
          ce qui est en ligne, même hors mode partage. */}
      <Animated.View
        style={[styles.fill, styles.halo, { top, bottom, borderRadius: radius }, onStyle]}
        pointerEvents="none"
      />
      {children}
      {edit && (
        <>
          <PressTap
            onPress={() => {
              haptic.medium();
              onPress?.();
            }}
            tapScale={0.985}
            containerStyle={[styles.fill, { top, bottom }]}
            style={[styles.layer, { borderRadius: radius }]}
            accessibilityRole="switch"
            accessibilityState={{ checked: !!on }}
            accessibilityLabel={on ? 'Visible par les autres, toucher pour cacher' : 'Caché, toucher pour montrer'}
          >
            <Animated.View style={[StyleSheet.absoluteFill, styles.off, { borderRadius: radius }, offStyle]} pointerEvents="none" />
            <Animated.View style={[StyleSheet.absoluteFill, styles.on, { borderRadius: radius }, onStyle]} pointerEvents="none">
              <LinearGradient
                colors={['rgba(149,117,255,0.34)', 'rgba(104,64,226,0.10)', 'rgba(149,117,255,0.22)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={[styles.ticks, { paddingHorizontal: inset }]}>
                {Array.from({ length: TICKS }, (_, i) => (
                  <View key={i} style={[styles.tick, i % 5 === 0 && styles.tickLong]} />
                ))}
              </View>
            </Animated.View>
          </PressTap>
          <View style={[styles.legendRow, { top: top - 8 }]} pointerEvents="none">
            <Animated.View style={[styles.legend, styles.legendOff, offStyle]}>
              <Text style={styles.legendOffText}>PRIVÉ</Text>
            </Animated.View>
            <Animated.View style={[styles.legend, styles.legendOn, onStyle]}>
              <View style={styles.dot} />
              <Text style={styles.legendOnText}>VISIBLE</Text>
            </Animated.View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0 },
  halo: { backgroundColor: 'rgba(149,117,255,0.03)', boxShadow: '0 0 16px 1px rgba(149,117,255,0.30)' },
  layer: { flex: 1, overflow: 'hidden' },
  off: { backgroundColor: 'rgba(0,0,0,0.34)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  on: { overflow: 'hidden', borderWidth: 1.5, borderColor: 'rgba(183,163,255,0.75)' },
  ticks: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  tick: { width: 1.5, height: 5, borderRadius: 1, backgroundColor: 'rgba(183,163,255,0.55)' },
  tickLong: { height: 9, backgroundColor: VIOLET_SOFT },
  // Étiquette à cheval sur le liseré du haut, calée à droite.
  legendRow: { position: 'absolute', right: 16, height: 16, width: 90, alignItems: 'flex-end' },
  legend: {
    position: 'absolute',
    top: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 16,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  legendOff: { backgroundColor: '#17171A', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  legendOn: { backgroundColor: SHARE_VIOLET },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#FFFFFF' },
  legendOnText: { fontFamily: fonts.monoBold, fontSize: 8.5, letterSpacing: 2.5, color: '#FFFFFF' },
  legendOffText: { fontFamily: fonts.monoBold, fontSize: 8.5, letterSpacing: 2.5, color: 'rgba(255,255,255,0.6)' },
});
