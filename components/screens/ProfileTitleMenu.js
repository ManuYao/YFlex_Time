import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { LinearGradient } from 'expo-linear-gradient';

import PressTap from '../common/PressTap';
import AppIcon from '../common/AppIcon';
import ProfileTabs from './ProfileTabs';
import { fonts } from '../../lib/fonts';
import { easeCalm } from '../../lib/animations';
import { MOTION } from '../../lib/motionRules';
import { haptic } from '../../hooks/useHaptic';
import { useProfileStill } from './profileMotion';

// Titre « Profil » vivant (demande du 10/12/2026) : tant que les rubriques (Moi, Stats,
// Communauté) sont visibles dans la page, c'est un simple titre. Dès qu'on a assez défilé pour
// qu'elles disparaissent, le titre se met à flotter doucement et devient cliquable : un toucher
// fait redescendre les rubriques dans un petit panneau, sans remonter la page.
//
// Règle Reanimated (piège CollapsingHeader du 10/12) : dans les styles animés on ne capture que
// des valeurs partagées et des booléens, jamais un objet qui porte un gestionnaire ou une fonction.

const FLOAT = { duration: 1700, easing: Easing.inOut(Easing.quad) };
const OPEN = { duration: 320, easing: easeCalm };

// Suit le défilement : `live` devient vrai quand on a dépassé `threshold` (0 = pas encore mesuré).
export function useTitleLive(scrollY, threshold) {
  const [live, setLive] = useState(false);
  useAnimatedReaction(
    () => threshold.value > 0 && scrollY.value > threshold.value,
    (now, prev) => {
      if (now !== prev) runOnJS(setLive)(now);
    }
  );
  return live;
}

// Le titre : flotte et montre un petit chevron quand il est cliquable.
export function ProfileTitleButton({ live, open, onPress, label = 'Profil' }) {
  const still = useProfileStill();
  const on = useSharedValue(0);
  const bob = useSharedValue(0);

  useEffect(() => {
    on.value = withTiming(live ? 1 : 0, OPEN);
    cancelAnimation(bob);
    if (live && !still) {
      bob.value = withRepeat(withSequence(withTiming(-2.5, FLOAT), withTiming(2.5, FLOAT)), -1, true);
    } else {
      bob.value = withTiming(0, OPEN);
    }
    return () => cancelAnimation(bob);
  }, [live, still]);

  const wrap = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value * on.value }] }));
  const chevron = useAnimatedStyle(() => ({
    opacity: on.value,
    transform: [{ rotate: open.value * 180 + 'deg' }],
  }));

  return (
    <Animated.View style={wrap}>
      <PressTap
        onPress={live ? onPress : undefined}
        onHapticIn={live ? haptic.light : undefined}
        disabled={!live}
        accessibilityRole={live ? 'button' : 'header'}
        accessibilityLabel={live ? label + ', afficher les rubriques' : label}
        style={styles.titleTap}
      >
        <Animated.Text style={styles.title}>{label}</Animated.Text>
        <Animated.View style={[styles.chevron, chevron]}>
          <AppIcon name="down" size={14} color="rgba(255,255,255,0.7)" />
        </Animated.View>
      </PressTap>
    </Animated.View>
  );
}

// Le panneau des rubriques : posé sous le titre, par-dessus le contenu.
export function ProfileTitlePanel({ open, openSV, tab, onChange, badge, onClose }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      openSV.value = withTiming(1, OPEN);
    } else {
      openSV.value = withTiming(0, OPEN, (done) => {
        if (done) runOnJS(setMounted)(false);
      });
    }
  }, [open]);

  const anim = useAnimatedStyle(() => ({
    opacity: openSV.value,
    transform: [{ translateY: (1 - openSV.value) * -10 }, { scale: 0.96 + openSV.value * 0.04 }],
  }));

  if (!mounted) return null;
  return (
    <View style={styles.layer} pointerEvents="box-none">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fermer les rubriques" />
      <Animated.View style={[styles.panel, anim]} pointerEvents="box-none">
        <LinearGradient
          colors={['rgba(10,10,10,0.96)', 'rgba(10,10,10,0.82)', 'rgba(10,10,10,0)']}
          style={styles.backdrop}
          pointerEvents="none"
        />
        <View style={styles.panelRow}>
          <ProfileTabs
            value={tab}
            badge={badge}
            rowStyle={styles.noMargin}
            onChange={(id) => {
              onChange(id);
              onClose();
            }}
          />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  titleTap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
  },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  chevron: { width: 14, height: 14, marginLeft: -2 },
  layer: { ...StyleSheet.absoluteFill, zIndex: 20 },
  // Les rubriques reviennent EXACTEMENT comme dans la page (mêmes pastilles, même largeur), posées
  // juste sous le titre ; un fondu doux (fin à 0) les détache du contenu qui défile dessous.
  panel: { position: 'absolute', top: 0, left: 0, right: 0 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, height: 120 },
  panelRow: { paddingHorizontal: 20, paddingTop: 6 },
  noMargin: { marginBottom: 0 },
});
