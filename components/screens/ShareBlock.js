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

/**
 * Enveloppe d'un bloc du Profil. Hors mode partage : le bloc tel quel, rien ne change. En mode
 * partage (le crayon) : un appui sur le bloc le montre aux autres ou le cache. Même grammaire que
 * le reste de l'app (liseré fin comme les tuiles du Menu, graduations de l'anneau, capitales
 * espacées) : caché = assombri, étiquette « PRIVÉ » ; visible = lueur violette, une rangée de
 * graduations qui s'allument en bas, étiquette « VISIBLE ». La personne voit TOUJOURS son Profil
 * complet : seul le violet dit ce que les autres voient.
 */
export default function ShareBlock({ edit, on, onPress, radius = 24, style, children }) {
  const still = useProfileStill();
  const lit = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    lit.value = still ? (on ? 1 : 0) : withTiming(on ? 1 : 0, FADE);
  }, [on, still]);

  const onStyle = useAnimatedStyle(() => ({ opacity: lit.value }));
  const offStyle = useAnimatedStyle(() => ({ opacity: 1 - lit.value }));

  if (!edit) return children;
  const inset = Math.max(14, radius * 0.7);
  return (
    <View style={style}>
      {children}
      <PressTap
        onPress={() => {
          haptic.medium();
          onPress?.();
        }}
        tapScale={0.985}
        containerStyle={StyleSheet.absoluteFill}
        style={[styles.layer, { borderRadius: radius }]}
        accessibilityRole="switch"
        accessibilityState={{ checked: !!on }}
        accessibilityLabel={on ? 'Visible par les autres, toucher pour cacher' : 'Caché, toucher pour montrer'}
      >
        {/* Caché : le bloc s'efface un peu, liseré gris très fin. */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.off, { borderRadius: radius }, offStyle]} pointerEvents="none" />
        {/* Visible : lueur violette, liseré violet, graduations allumées. */}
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
        <View style={styles.tagRow} pointerEvents="none">
          <Animated.View style={[styles.tagWrap, offStyle]}>
            <Text style={styles.tagOff}>PRIVÉ</Text>
          </Animated.View>
          <Animated.View style={[styles.tagWrap, styles.tagOnWrap, onStyle]}>
            <View style={styles.dot} />
            <Text style={styles.tagOn}>VISIBLE</Text>
          </Animated.View>
        </View>
      </PressTap>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { flex: 1, overflow: 'hidden' },
  off: { backgroundColor: 'rgba(0,0,0,0.34)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  on: { overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(183,163,255,0.6)' },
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
  tagRow: { position: 'absolute', top: 9, left: 0, right: 0, alignItems: 'center' },
  tagWrap: { position: 'absolute', top: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  tagOnWrap: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9,
    backgroundColor: 'rgba(12,8,30,0.55)',
  },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: VIOLET_SOFT },
  tagOn: { fontFamily: fonts.monoBold, fontSize: 9, letterSpacing: 3, color: '#FFFFFF' },
  tagOff: { fontFamily: fonts.monoBold, fontSize: 9, letterSpacing: 3, color: 'rgba(255,255,255,0.55)' },
});
