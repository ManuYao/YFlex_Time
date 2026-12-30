import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import TickRing from '../components/common/TickRing';
import Reveal from '../components/common/Reveal';
import ExerciseFigure from '../components/common/ExerciseFigure';
import { STRETCHES, STRETCH_SECONDS, readStretches, stretchSeconds, stretchSteps } from '../lib/homeStretchShape';
import { HOME_PAGE, secondsLeft } from '../lib/homeWorkoutShape';
import { stretchLine } from '../lib/homeVoiceTexts';
import { cutVoice, forgetPhoneLine, releaseVoiceSoon, resumePhoneLine, speakPhone, stopVoiceCoach } from '../lib/voiceCoach';
import { useSettings } from '../contexts/SettingsContext';
import { formatSpan } from '../lib/formatters';
import { SPACE } from '../lib/spacing';
import { BOTTOM_GAP, PAIR_GAP, ROUND_SIZE, SIDE_GAP } from '../lib/buttonTokens';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';
import useStill from '../hooks/useStill';
import { useSound } from '../hooks/useSound';

const FLAT = [HOME_PAGE, HOME_PAGE, HOME_PAGE];
const KEEP_AWAKE_TAG = 'etirements';
const TICK_MS = 100;
const STEP_MS = STRETCH_SECONDS * 1000;
const RING_OFF = 'rgba(255,255,255,0.16)';

/**
 * La séance d'étirements : 30 secondes par position (et par côté), l'une après l'autre.
 * Rien n'est enregistré dans l'historique. L'horloge compte avec Date.now().
 */
export default function MaisonEtirementSeance() {
  const router = useRouter();
  const { picks } = useLocalSearchParams();
  const ids = useMemo(() => readStretches(picks), [picks]);
  const steps = useMemo(() => stretchSteps(ids), [ids]);
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { playCountdown, playGo } = useSound();
  const { settings } = useSettings();

  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(steps.length === 0);
  const [paused, setPaused] = useState(false);
  const [ms, setMs] = useState(0);
  const [area, setArea] = useState(0);
  const clock = useRef({ acc: 0, since: Date.now() });
  const lastSeen = useRef(Date.now()); // dernier instant où l'horloge a tourné (voir pauseAt)
  const beeped = useRef(0);
  const endSpoken = useRef(false);

  const elapsed = () => clock.current.acc + (clock.current.since != null ? Date.now() - clock.current.since : 0);

  const tell = (i) => {
    if (!settings.voiceCoach) return;
    const step = steps[i];
    speakPhone(stretchLine(step, step ? STRETCHES[step.id].name : '', { style: settings.voiceStyle }));
  };

  // `at` : l'instant où la pause a vraiment commencé (le temps passé hors de l'appli ne compte jamais).
  const pauseAt = (at) => {
    if (clock.current.since == null) return;
    const now = Date.now();
    const stop = Math.max(clock.current.since, Math.min(now, at ?? now));
    clock.current = { acc: clock.current.acc + (stop - clock.current.since), since: null };
    setMs(clock.current.acc);
    setPaused(true);
    cutVoice();
  };
  const pause = () => pauseAt(Date.now());
  // Reprendre ne rate jamais, et redit la phrase que la pause a coupée.
  const resume = () => {
    if (clock.current.since == null) {
      clock.current = { acc: clock.current.acc, since: Date.now() };
      lastSeen.current = Date.now();
    }
    setPaused(false);
    resumePhoneLine();
  };

  // `auto` : la fin est venue de l'horloge. Sinon un bouton l'a demandée, et il a déjà vibré.
  const next = (auto) => {
    if (auto) {
      playGo();
      haptic.medium();
    }
    // Passer : tout l'étirement saute, les deux côtés compris. L'horloge, elle, fait l'autre côté.
    let to = index + 1;
    if (!auto) while (to < steps.length && steps[to].id === steps[index].id) to += 1;
    if (to >= steps.length) {
      endSpoken.current = true;
      tell(steps.length);
      setDone(true);
      return;
    }
    clock.current = { acc: 0, since: Date.now() };
    lastSeen.current = Date.now();
    beeped.current = 0;
    setMs(0);
    setPaused(false);
    setIndex(to);
    tell(to);
  };

  useEffect(() => {
    if (done || paused) return undefined;
    const id = setInterval(() => {
      lastSeen.current = Date.now();
      setMs(elapsed());
    }, TICK_MS);
    return () => clearInterval(id);
  }, [done, paused]);

  useEffect(() => {
    if (done || paused) return;
    if (ms >= STEP_MS) {
      next(true);
      return;
    }
    const left = secondsLeft(STEP_MS, ms);
    if (left >= 1 && left <= 3 && beeped.current !== left) {
      beeped.current = left;
      playCountdown(left);
    }
  }, [ms]);

  useEffect(() => {
    if (!done) tell(0);
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pauseAt(lastSeen.current + 2 * TICK_MS);
    });
    return () => {
      sub.remove();
      if (!endSpoken.current) stopVoiceCoach();
      forgetPhoneLine();
      releaseVoiceSoon();
      try {
        deactivateKeepAwake(KEEP_AWAKE_TAG);
      } catch {}
    };
  }, []);

  const leave = useCallback(() => goBackSafe(router, '/maison-etirements'), [router]);
  const toMaison = () => {
    if (router.dismissTo) router.dismissTo('/maison');
    else router.replace('/maison');
  };

  const ring = Math.round(Math.min(180, screenH * 0.22, screenW * 0.5));
  const bigSize = Math.round(ring * 0.46);

  if (done) {
    return (
      <GradientBackground colors={FLAT} inherit={false}>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <Reveal index={0} style={styles.finished}>
            <Text style={styles.finishedTitle}>ÉTIREMENTS{'\n'}TERMINÉS</Text>
            <Text style={styles.finishedSub}>
              {ids.length} étirement{ids.length > 1 ? 's' : ''} · {formatSpan(stretchSeconds(ids))}
            </Text>
          </Reveal>
          <View style={styles.actions}>
            <Button variant="solid" label="Terminé" haptic={haptic.medium} onPress={toMaison} style={styles.flex} />
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  }

  const step = steps[index];
  const item = STRETCHES[step.id];
  const left = secondsLeft(STEP_MS, ms);
  const sideWord = item.sides ? (step.side === 1 ? '2e côté' : '1er côté') : 'secondes';
  const last = !steps.slice(index + 1).some((s) => s.id !== step.id);

  return (
    <GradientBackground colors={FLAT} inherit={false}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="close" haptic={haptic.light} onPress={leave} accessibilityLabel="Quitter les étirements" />
          <Text style={styles.topTitle}>Étirements</Text>
          <View style={styles.ghost} />
        </View>

        <Text style={[styles.rank, { color: item.color }]}>
          {step.rank} sur {step.total}
        </Text>
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {item.name}
        </Text>

        <View style={styles.area} onLayout={(e) => setArea(Math.floor(e.nativeEvent.layout.height))}>
          {/* Deuxième côté : le même personnage, en miroir. */}
          <View style={step.side === 1 && !item.moving ? styles.mirror : null}>
            <Breath still={item.moving || paused}>
              <ExerciseFigure
                key={step.id}
                id={step.id}
                width={screenW}
                height={area}
                playing={item.moving ? !paused : undefined}
                label={item.name}
              />
            </Breath>
          </View>
        </View>

        <View style={[styles.ringWrap, { width: ring, height: ring }]}>
          <TickRing progress={Math.max(0, Math.min(1, left / STRETCH_SECONDS))} size={ring} colorActive={item.color} colorInactive={RING_OFF} />
          <View style={styles.ringCenter} pointerEvents="none">
            <Text style={[styles.ringBig, { fontSize: bigSize, lineHeight: Math.round(bigSize * 1.18) }]}>{left}</Text>
            <Text style={styles.ringSub}>{paused ? 'en pause' : sideWord}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Button
            variant="glass"
            label={paused ? 'Reprendre' : 'Pause'}
            haptic={haptic.medium}
            onPress={paused ? resume : pause}
            style={styles.flex}
          />
          <Button variant="solid" label={last ? 'Terminer' : 'Suivant'} haptic={haptic.medium} onPress={() => next(false)} style={styles.flex} />
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}

// Le personnage tient la position : il respire à peine (rien en mouvement réduit).
function Breath({ still, children }) {
  const calm = useStill();
  const scale = useSharedValue(1);
  const off = still || calm;
  useEffect(() => {
    if (off) {
      scale.value = 1;
      return undefined;
    }
    scale.value = withRepeat(withTiming(1.018, { duration: 3200, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(scale);
  }, [off]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.lg,
    paddingBottom: SPACE.sm,
  },
  topTitle: { fontFamily: fonts.sansExtraBold, fontSize: 20, letterSpacing: -0.4, color: '#FFFFFF' },
  ghost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  rank: { fontFamily: fonts.sansExtraBold, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  name: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: '#FFFFFF',
    textAlign: 'center',
    paddingHorizontal: SPACE.xl,
  },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center', marginVertical: SPACE.sm },
  mirror: { transform: [{ scaleX: -1 }] },
  ringWrap: { alignSelf: 'center' },
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  ringBig: { fontFamily: fonts.display, color: '#FFFFFF', includeFontPadding: false },
  ringSub: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 18, color: '#B4B4BE' },
  actions: { flexDirection: 'row', gap: PAIR_GAP, paddingHorizontal: SIDE_GAP, paddingTop: SPACE.lg, paddingBottom: BOTTOM_GAP },
  flex: { flex: 1 },
  finished: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.xl, gap: SPACE.md },
  finishedTitle: {
    fontFamily: fonts.display,
    fontSize: 52,
    lineHeight: 62,
    color: '#FFFFFF',
    textAlign: 'center',
    includeFontPadding: false,
  },
  finishedSub: { fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 21, color: '#B4B4BE', textAlign: 'center' },
});
