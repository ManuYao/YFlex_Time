import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { fonts } from '../../lib/fonts';
import { otaProgress, useOtaState } from '../../lib/otaState';
import FillText from './FillText';

// Pas de voile par-dessus un chrono, un décompte, un jeu, l'onboarding ou le tutoriel (mêmes routes que UpdateGate).
const HIDDEN_ROUTES = new Set(['/', '/index', '/onboarding', '/tutorial', '/season-recap', '/countdown', '/running', '/game-count', '/game-pyramid', '/game-combo', '/maison-seance', '/maison-etirement-seance']);

const SHOW_AFTER_MS = 350; // un téléchargement de rien du tout ne fait pas clignoter le voile
const BLOCK_FOR_MS = 9000; // ensuite il se réduit en pastille qui ne bloque plus rien
const GIVE_UP_MS = 40000; // filet : jamais bloqué si le système oublie de dire « terminé »

/**
 * Voile « Nouvelle version en route » pendant le téléchargement d'une mise à jour (11/12/2026).
 *
 * Pendant le téléchargement, la bibliothèque inonde l'app de messages (voir lib/otaState.js) et l'app rame quelques
 * secondes : le voile calme le jeu (on ne navigue pas, rien à redessiner dessous) et rassure avec une barre. Après
 * 9 s il devient une pastille qui laisse tout utilisable ; après 40 s il disparaît. Jamais sur un chrono ni un jeu.
 */
export default function OtaDownloadVeil() {
  const { downloading } = useOtaState();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const want = downloading && !HIDDEN_ROUTES.has(pathname);
  // 'off' | 'block' | 'pill'
  const [phase, setPhase] = useState('off');
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!want) {
      opacity.value = withTiming(0, { duration: 250 });
      const t = setTimeout(() => setPhase('off'), 280);
      return () => clearTimeout(t);
    }
    const t1 = setTimeout(() => {
      setPhase('block');
      opacity.value = withTiming(1, { duration: 300 });
    }, SHOW_AFTER_MS);
    const t2 = setTimeout(() => setPhase('pill'), SHOW_AFTER_MS + BLOCK_FOR_MS);
    const t3 = setTimeout(() => {
      opacity.value = withTiming(0, { duration: 250 });
      setPhase('off');
    }, SHOW_AFTER_MS + GIVE_UP_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [want, opacity]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const bar = useAnimatedStyle(() => ({ width: `${Math.round(Math.min(1, Math.max(0, otaProgress.value)) * 100)}%` }));

  if (phase === 'off') return null;
  const block = phase === 'block';

  return (
    <Animated.View
      pointerEvents={block ? 'auto' : 'none'}
      style={[block ? styles.full : [styles.pill, { top: insets.top + 8 }], fade]}
    >
      {block ? (
        // E14 (14/12) : le titre lui-même se remplit au fil du téléchargement, à la place de la barre.
        <View style={styles.content}>
          <FillText text="Nouvelle version en route" progress={otaProgress} style={styles.title} />
          <Text style={styles.sub}>Quelques secondes. L'app peut ralentir : laisse-la finir.</Text>
        </View>
      ) : (
        <View style={styles.pillContent}>
          <Text style={styles.pillTitle}>Nouvelle version en route</Text>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, bar]} />
          </View>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  full: {
    ...StyleSheet.absoluteFill,
    zIndex: 950,
    backgroundColor: 'rgba(10,10,10,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  content: { width: '100%', maxWidth: 360, alignItems: 'center', gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, textAlign: 'center' },
  sub: { color: 'rgba(255,255,255,0.65)', fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  pill: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 950,
    borderRadius: 18,
    backgroundColor: 'rgba(24,24,24,0.96)',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  pillContent: { gap: 8 },
  pillTitle: { color: '#FFFFFF', fontFamily: fonts.sansMedium, fontSize: 14 },
  track: { alignSelf: 'stretch', height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden', marginTop: 6 },
  fill: { height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' },
});
