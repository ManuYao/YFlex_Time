import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import TickRing from '../components/common/TickRing';
import Reveal from '../components/common/Reveal';
import LeaveMixSheet from '../components/common/LeaveMixSheet';
import ExerciseFigure from '../components/common/ExerciseFigure';
import {
  GROUP_LABELS,
  HOME_PAGE,
  HOME_PREPARE_SECONDS,
  HOME_REST_BONUS_SECONDS,
  MIN_HOME_SECONDS,
  buildHomeSession,
  repsAt,
  secondsLeft,
  targetLabel,
  variationTurn,
  workMs,
} from '../lib/homeWorkoutShape';
import { getCachedPremium } from '../lib/premium';
import { recordHomeSession } from '../lib/homeHistory';
import { formatClock } from '../lib/formatters';
import { SPACE } from '../lib/spacing';
import { BOTTOM_GAP, PAIR_GAP, ROUND_SIZE, SIDE_GAP } from '../lib/buttonTokens';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';
import { useSound } from '../hooks/useSound';
import useTrophySheet from '../hooks/useTrophySheet';

const FLAT = [HOME_PAGE, HOME_PAGE, HOME_PAGE];
const KEEP_AWAKE_TAG = 'maison';
const TICK_MS = 100;
// En dessous, l'exercice passé d'un appui n'a pas été fait : il ne compte pas.
const MIN_WORK_MS = 1000;
const RING_OFF = 'rgba(255,255,255,0.16)';

/**
 * La séance Maison : prépare-toi → exercice → repos → … → terminé (maquette M5, 28/12/2026).
 * L'horloge compte avec Date.now() ; le personnage (ExerciseFigure) ne fait qu'afficher.
 */
export default function MaisonSeance() {
  const router = useRouter();
  const { zone, level } = useLocalSearchParams();
  // Lu une fois à l'ouverture : l'ordre ne doit pas changer au milieu d'une séance.
  const [turn] = useState(() => (getCachedPremium() === true ? variationTurn() : undefined));
  const session = useMemo(() => buildHomeSession(zone, level, { turn }), [zone, level, turn]);
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { playCountdown, playGo } = useSound();
  const { announce, trophySheet } = useTrophySheet('timer');

  const [phase, setPhase] = useState('prepare');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ms, setMs] = useState(0);
  const [bonusMs, setBonusMs] = useState(0);
  const [restartKey, setRestartKey] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [result, setResult] = useState(null);
  const [areaH, setAreaH] = useState(0);
  const [areaY, setAreaY] = useState(0);

  // Temps de la phase en cours : `acc` + ce qui court depuis `since` (null en pause).
  const clock = useRef({ acc: 0, since: Date.now() });
  const done = useRef([]); // exercices entamés, pour l'historique
  const rested = useRef(0); // repos réellement pris (ms)
  const beeped = useRef(0);
  const ended = useRef(false);
  const wasPaused = useRef(false); // déjà en pause quand la question « Quitter ? » s'est ouverte

  const elapsed = () => clock.current.acc + (clock.current.since != null ? Date.now() - clock.current.since : 0);

  const resetClock = () => {
    clock.current = { acc: 0, since: Date.now() };
    beeped.current = 0;
    setMs(0);
    setBonusMs(0);
    setPaused(false);
  };

  const pause = () => {
    if (clock.current.since == null) return;
    clock.current = { acc: elapsed(), since: null };
    setMs(clock.current.acc);
    setPaused(true);
  };
  const resume = () => {
    if (clock.current.since != null) return;
    clock.current = { acc: clock.current.acc, since: Date.now() };
    setPaused(false);
  };

  const item = session.items[index];
  const count = session.items.length;
  const restTotalMs =
    (phase === 'prepare' ? HOME_PREPARE_SECONDS : session.restSeconds) * 1000 + bonusMs;

  const workEntry = (it, spent, complete) => ({
    group: it.group,
    ms: spent,
    reps: repsAt(it, spent),
    complete,
  });

  // `auto` : la fin est venue de l'horloge. Sinon un bouton l'a demandée, et il a déjà vibré
  // (jamais deux vibrations pour un appui).
  const finishSession = async (auto) => {
    if (ended.current) return;
    ended.current = true;
    clock.current = { acc: elapsed(), since: null };
    setResult({
      seconds: Math.round((done.current.reduce((sum, d) => sum + d.ms, 0) + rested.current) / 1000),
      exercises: done.current.filter((d) => d.complete).length,
      reps: done.current.reduce((sum, d) => sum + d.reps, 0),
    });
    setLeaving(false);
    setPhase('done');
    if (auto) {
      playGo();
      haptic.success();
    }
    const entry = await recordHomeSession({ session, done: done.current, restMs: rested.current, now: Date.now() });
    if (entry) announce();
  };

  // Fin d'un exercice (compteur plein, ou « passer »).
  const finishWork = (spent, auto) => {
    if (spent >= MIN_WORK_MS) done.current.push(workEntry(item, spent, true));
    if (index >= count - 1) {
      finishSession(auto);
      return;
    }
    if (auto) {
      playGo();
      haptic.medium();
    }
    resetClock();
    setPhase('rest');
  };

  // Fin de « prépare-toi » ou du repos.
  const startWork = (auto) => {
    if (phase === 'rest') {
      rested.current += elapsed();
      setIndex((i) => i + 1);
    }
    playGo();
    if (auto) haptic.medium();
    resetClock();
    setPhase('work');
  };

  useEffect(() => {
    if (phase === 'done' || paused) return undefined;
    const id = setInterval(() => setMs(elapsed()), TICK_MS);
    return () => clearInterval(id);
  }, [phase, paused]);

  useEffect(() => {
    if (ended.current || paused || phase === 'done') return;
    const total = phase === 'work' ? workMs(item) : restTotalMs;
    if (ms >= total) {
      if (phase === 'work') finishWork(total, true);
      else startWork(true);
      return;
    }
    // Bips des 3 dernières secondes : repos, départ, et les exercices au temps (pas ceux qui se comptent).
    if (phase !== 'work' || item.kind === 'time') {
      const left = secondsLeft(total, ms);
      if (left >= 1 && left <= 3 && beeped.current !== left) {
        beeped.current = left;
        playCountdown(left);
      }
    }
  }, [ms]);

  useEffect(() => {
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pause();
    });
    return () => {
      sub.remove();
      try {
        deactivateKeepAwake(KEEP_AWAKE_TAG);
      } catch {}
    };
  }, []);

  const toMaison = useCallback(() => {
    if (router.dismissTo) router.dismissTo('/maison');
    else router.replace('/maison');
  }, [router]);

  // Ce qui a été fait jusqu'ici, l'exercice en cours compris.
  const workedMs = () =>
    done.current.reduce((sum, d) => sum + d.ms, 0) + (phase === 'work' ? elapsed() : 0);

  const askToLeave = () => {
    if (workedMs() < MIN_HOME_SECONDS * 1000) {
      goBackSafe(router, '/maison');
      return;
    }
    wasPaused.current = paused;
    pause();
    setLeaving(true);
  };

  const keepAndLeave = () => {
    if (phase === 'work') {
      const spent = Math.min(elapsed(), workMs(item));
      if (spent >= MIN_WORK_MS) done.current.push(workEntry(item, spent, false));
    } else if (phase === 'rest') {
      rested.current += elapsed();
    }
    finishSession(false);
  };

  // Retour d'Android, une étape à la fois : une feuille ouverte se ferme d'abord (elle a son propre
  // écouteur, d'où le `false`).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (leaving || (phase === 'done' && trophySheet)) return false;
      if (phase === 'done') toMaison();
      else askToLeave();
      return true;
    });
    return () => sub.remove();
  });

  const ring = Math.round(Math.min(200, screenH * 0.235, screenW * 0.55));
  const bigSize = Math.round(ring * 0.5);
  const figureW = screenW;
  const color = session.zone.color;

  if (phase === 'done') {
    return (
      <GradientBackground colors={FLAT} inherit={false}>
        <Glow color={color} width={screenW} height={screenH * 0.45} />
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <View style={styles.doneBody}>
            <Reveal index={0}>
              <Text style={[styles.kicker, { color: session.zone.text }]}>
                {session.zone.name.toUpperCase()} · {session.level.name.toUpperCase()}
              </Text>
            </Reveal>
            <Reveal index={1}>
              <Text style={styles.doneTitle}>SÉANCE{'\n'}TERMINÉE</Text>
            </Reveal>
            <View style={{ width: 230, height: 230, marginTop: SPACE.xl }}>
              <TickRing progress={1} size={230} colorActive={color} colorInactive={RING_OFF} animateIn />
              <View style={styles.ringCenter} pointerEvents="none">
                <Text style={styles.ringLabel}>DURÉE</Text>
                <Text style={[styles.ringBig, { fontSize: 72, lineHeight: 86 }]} numberOfLines={1}>
                  {formatClock(result?.seconds || 0)}
                </Text>
              </View>
            </View>
            <Reveal index={2} style={styles.stats}>
              <Stat value={`${result?.exercises || 0}/${count}`} label="EXERCICES" />
              <Stat value={String(result?.reps || 0)} label="RÉPÉTITIONS" />
            </Reveal>
          </View>
          <View style={styles.pair}>
            <Button
              variant="glass"
              label="Refaire"
              haptic={haptic.light}
              onPress={() => {
                ended.current = false;
                done.current = [];
                rested.current = 0;
                setResult(null);
                setIndex(0);
                setRestartKey((k) => k + 1);
                resetClock();
                setPhase('prepare');
              }}
              style={styles.flex}
            />
            <Button variant="solid" label="Terminé" haptic={haptic.medium} onPress={toMaison} style={styles.flex} />
          </View>
        </SafeAreaView>
        {trophySheet}
      </GradientBackground>
    );
  }

  const working = phase === 'work';
  const preparing = phase === 'prepare';
  const shownIndex = phase === 'rest' ? index + 1 : index;
  const shown = session.items[shownIndex];
  const reps = working ? repsAt(item, ms) : 0;
  const timed = item.kind === 'time';
  const total = working ? workMs(item) : restTotalMs;
  const big = working ? (timed ? secondsLeft(total, ms) : reps) : secondsLeft(total, ms);
  const progress = working ? (timed ? ms / total : reps / item.target) : 1 - ms / total;
  const sessionMs = done.current.reduce((sum, d) => sum + d.ms, 0) + rested.current + (preparing ? 0 : ms);
  const doneCount = phase === 'rest' ? index + 1 : index;

  return (
    <GradientBackground colors={FLAT} inherit={false}>
      {/* La lueur s'arrête avant le personnage : une image posée dessus la couperait net. */}
      {working ? <Glow color={color} width={screenW} height={areaY > 0 ? areaY - 8 : screenH * 0.3} /> : null}
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="close" haptic={haptic.light} onPress={askToLeave} accessibilityLabel="Quitter la séance" />
          <View style={styles.head}>
            <Text style={styles.headText}>
              {preparing ? 'PRÉPARE-TOI' : working ? `EXERCICE ${index + 1} SUR ${count}` : `${doneCount} SUR ${count} TERMINÉ${doneCount > 1 ? 'S' : ''}`}
            </Text>
            <View style={styles.segments}>
              {session.items.map((it, i) => (
                <View
                  key={`${it.id}-${i}`}
                  style={[styles.segment, i < doneCount || (working && i === index) ? styles.segmentOn : null]}
                />
              ))}
            </View>
          </View>
          <View style={styles.ghost} />
        </View>

        {working ? (
          <View style={styles.titleBlock}>
            <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {item.name}
            </Text>
            <Text style={[styles.muscles, { color: session.zone.text }]} numberOfLines={1}>
              {item.hint ? `${GROUP_LABELS[item.group]} · ${item.hint}` : GROUP_LABELS[item.group]}
            </Text>
          </View>
        ) : null}

        <View style={[styles.ringWrap, { width: ring, height: ring }]}>
          <TickRing
            progress={Math.max(0, Math.min(1, progress))}
            size={ring}
            colorActive={working ? color : '#FFFFFF'}
            colorInactive={RING_OFF}
          />
          <View style={styles.ringCenter} pointerEvents="none">
            {!working ? <Text style={styles.ringLabel}>{preparing ? 'DÉPART' : 'REPOS'}</Text> : null}
            <Text style={[styles.ringBig, { fontSize: bigSize, lineHeight: Math.round(bigSize * 1.18) }]} numberOfLines={1}>
              {big}
            </Text>
            {working ? <Text style={styles.ringSub}>{timed ? 'secondes' : `sur ${item.target}`}</Text> : null}
          </View>
        </View>

        {!working ? (
          <View style={styles.next}>
            <Text style={styles.nextLabel}>{preparing ? 'PREMIER EXERCICE' : 'PROCHAIN EXERCICE'}</Text>
            <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {shown.name}
            </Text>
            <Text style={[styles.muscles, { color: session.zone.text }]} numberOfLines={1}>
              {shown.hint ? `${targetLabel(shown)} · ${shown.hint}` : targetLabel(shown)}
            </Text>
          </View>
        ) : null}

        <View
          style={styles.area}
          onLayout={(e) => {
            const { height, y } = e.nativeEvent.layout;
            setAreaH(Math.floor(height));
            if (working) setAreaY(y);
          }}
        >
          <ExerciseFigure
            key={`${shown.id}-${shownIndex}`}
            id={shown.id}
            width={figureW}
            height={areaH}
            playing={!paused}
            restartKey={`${restartKey}-${working ? 'work' : 'preview'}`}
            label={working ? shown.name : `Mouvement à venir : ${shown.name}`}
          />
        </View>

        {working ? (
          <>
            <View style={styles.infoRow}>
              <View>
                <Text style={styles.nextLabel}>{paused ? 'EN PAUSE' : 'CHRONO'}</Text>
                <Text style={styles.clock}>{formatClock(Math.floor(sessionMs / 1000))}</Text>
              </View>
              <View style={styles.infoRight}>
                <Text style={styles.nextLabel}>ENSUITE</Text>
                <Text style={styles.after} numberOfLines={1}>
                  {session.items[index + 1]?.name || 'Terminé'}
                </Text>
              </View>
            </View>
            <View style={styles.controls}>
              <IconButton
                icon="reset"
                size={56}
                haptic={haptic.light}
                onPress={() => {
                  setRestartKey((k) => k + 1);
                  resetClock();
                }}
                accessibilityLabel="Recommencer l'exercice"
              />
              <IconButton
                icon={paused ? 'play' : 'pause'}
                size={84}
                iconSize={34}
                variant="solid"
                haptic={haptic.medium}
                onPress={paused ? resume : pause}
                accessibilityLabel={paused ? 'Reprendre' : 'Mettre en pause'}
              />
              <IconButton
                icon="skip"
                size={56}
                haptic={haptic.light}
                onPress={() => finishWork(Math.min(elapsed(), workMs(item)), false)}
                accessibilityLabel="Exercice terminé"
              />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.hint}>{paused ? 'En pause' : 'Regarde le mouvement et mets-toi en position'}</Text>
            <View style={styles.pair}>
              <Button
                variant="glass"
                label={paused ? 'Reprendre' : `+ ${HOME_REST_BONUS_SECONDS} s`}
                haptic={haptic.light}
                onPress={paused ? resume : () => setBonusMs((b) => b + HOME_REST_BONUS_SECONDS * 1000)}
                style={styles.flex}
              />
              <Button variant="solid" label="Passer" haptic={haptic.medium} onPress={() => startWork(false)} style={styles.flex} />
            </View>
          </>
        )}
      </SafeAreaView>

      {leaving ? (
        <LeaveMixSheet
          screenH={screenH}
          message="Tu peux garder ce que tu as fait dans ton historique."
          onKeep={keepAndLeave}
          onDiscard={() => {
            ended.current = true;
            goBackSafe(router, '/maison');
          }}
          onClose={() => {
            setLeaving(false);
            if (!ended.current && !wasPaused.current) resume();
          }}
        />
      ) : null}
    </GradientBackground>
  );
}

// Lueur de la couleur de la zone, en haut : elle s'éteint avant les bords de son rectangle.
function Glow({ color, width, height }) {
  return (
    <Svg width={width} height={height} style={styles.glow} pointerEvents="none">
      <Defs>
        <RadialGradient id="maisonGlow" cx="50%" cy="0%" rx="50%" ry="100%" fx="50%" fy="0%">
          <Stop offset="0" stopColor={color} stopOpacity="0.2" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#maisonGlow)" />
    </Svg>
  );
}

function Stat({ value, label }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.nextLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  glow: { position: 'absolute', top: 0, left: 0 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.lg,
  },
  ghost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  head: { alignItems: 'center', gap: SPACE.sm, flexShrink: 1 },
  headText: { fontFamily: fonts.sansExtraBold, fontSize: 11, letterSpacing: 2.4, color: 'rgba(255,255,255,0.66)' },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { width: 22, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)' },
  segmentOn: { backgroundColor: '#FFFFFF' },
  titleBlock: { alignItems: 'center', paddingHorizontal: SPACE.xl, paddingTop: SPACE.lg },
  name: { fontFamily: fonts.sansExtraBold, fontSize: 24, letterSpacing: -0.5, color: '#FFFFFF', textAlign: 'center', alignSelf: 'stretch' },
  muscles: { fontFamily: fonts.sansSemibold, fontSize: 13, marginTop: 2, textAlign: 'center' },
  ringWrap: { alignSelf: 'center', marginTop: SPACE.md },
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ringLabel: { fontFamily: fonts.sansExtraBold, fontSize: 12, letterSpacing: 4, color: 'rgba(255,255,255,0.66)' },
  ringBig: { fontFamily: fonts.display, color: '#FFFFFF', includeFontPadding: false, fontVariant: ['tabular-nums'] },
  ringSub: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.66)', marginTop: -6 },
  next: { alignItems: 'center', paddingHorizontal: SPACE.xl, paddingTop: SPACE.lg },
  nextLabel: { fontFamily: fonts.sansExtraBold, fontSize: 10, letterSpacing: 2.2, color: 'rgba(255,255,255,0.55)' },
  area: { flex: 1, minHeight: 0, marginTop: SPACE.sm },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACE.lg, paddingHorizontal: SPACE.xl },
  infoRight: { alignItems: 'flex-end', flexShrink: 1 },
  clock: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: '#FFFFFF', includeFontPadding: false, fontVariant: ['tabular-nums'] },
  after: { fontFamily: fonts.sansExtraBold, fontSize: 15, lineHeight: 36, color: '#FFFFFF' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
    paddingTop: SPACE.md,
    paddingBottom: BOTTOM_GAP,
  },
  hint: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.62)', textAlign: 'center', marginVertical: SPACE.sm },
  pair: { flexDirection: 'row', gap: PAIR_GAP, paddingHorizontal: SIDE_GAP, paddingBottom: BOTTOM_GAP },
  kicker: { fontFamily: fonts.sansExtraBold, fontSize: 11, letterSpacing: 2.4, textAlign: 'center' },
  doneBody: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.xl },
  doneTitle: {
    fontFamily: fonts.display,
    fontSize: 48,
    lineHeight: 57,
    color: '#FFFFFF',
    textAlign: 'center',
    includeFontPadding: false,
    marginTop: SPACE.sm,
  },
  stats: { flexDirection: 'row', gap: 48, marginTop: SPACE.xl },
  stat: { alignItems: 'center' },
  statValue: { fontFamily: fonts.display, fontSize: 40, lineHeight: 48, color: '#FFFFFF', includeFontPadding: false },
});
