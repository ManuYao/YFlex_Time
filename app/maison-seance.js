import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Animated, { ReduceMotion, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import TickRing from '../components/common/TickRing';
import Reveal from '../components/common/Reveal';
import AppIcon from '../components/common/AppIcon';
import BodyMap from '../components/common/BodyMap';
import SoftScrollView from '../components/common/SoftScroll';
import LeaveMixSheet from '../components/common/LeaveMixSheet';
import ExerciseFigure from '../components/common/ExerciseFigure';
import {
  HOME_BODY_IDLE,
  HOME_PAGE,
  HOME_PREPARE_SECONDS,
  HOME_REST_BONUS_SECONDS,
  MIN_HOME_SECONDS,
  afterName,
  buildHomeSession,
  getZone,
  repsAt,
  restLabel,
  secondsLeft,
  stepLabel,
  summarizeHome,
  targetLabel,
  workMs,
  zoneFills,
} from '../lib/homeWorkoutShape';
import { homeLine, homeTickCue } from '../lib/homeVoiceTexts';
import { cutVoice, forgetPhoneLine, releaseVoiceSoon, resumePhoneLine, speakPhone, stopVoiceCoach } from '../lib/voiceCoach';
import { useSettings } from '../contexts/SettingsContext';
import { getCachedPremium } from '../lib/premium';
import { recordHomeSession } from '../lib/homeHistory';
import { formatBigSeconds, formatClock, formatSpan } from '../lib/formatters';
import { SOFT_EDGE } from '../lib/softEdge';
import { SPACE } from '../lib/spacing';
import { BOTTOM_GAP, PAIR_GAP, ROUND_SIZE, SIDE_GAP } from '../lib/buttonTokens';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';
import useStill from '../hooks/useStill';
import { easeCalm } from '../lib/animations';
import { useSound } from '../hooks/useSound';
import useTrophySheet from '../hooks/useTrophySheet';

const FLAT = [HOME_PAGE, HOME_PAGE, HOME_PAGE];
const KEEP_AWAKE_TAG = 'maison';
const TICK_MS = 100;
// En dessous, la série passée d'un appui n'a pas été faite : elle ne compte pas.
const MIN_WORK_MS = 1000;
const RING_OFF = 'rgba(255,255,255,0.16)';
const SEG_OFF = 'rgba(255,255,255,0.2)';
// La confirmation verte de fin de séance : arrivée, temps affiché, départ (ms).
const SAVED_IN_MS = 900;
const SAVED_HOLD_MS = 5000;
const SAVED_OUT_MS = 1100;

/**
 * La séance Maison : prépare-toi → série → repos → … → terminé, en tournées ou en séries
 * (maquette M16 du 29/12/2026). L'horloge compte avec Date.now() ; le personnage ne fait qu'afficher.
 */
export default function MaisonSeance() {
  const router = useRouter();
  // `picks` = la liste montrée à l'écran d'avant (ordre et objectifs compris).
  const { zones, level, format, turns, picks, order } = useLocalSearchParams();
  const session = useMemo(
    () => buildHomeSession({ zones, level, format, turns, picks, order }),
    [zones, level, format, turns, picks, order]
  );
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { playCountdown, playGo } = useSound();
  const { announce, trophySheet } = useTrophySheet('timer');
  const { settings } = useSettings();

  const [phase, setPhase] = useState('prepare');
  const [stepIndex, setStepIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ms, setMs] = useState(0);
  const [bonusMs, setBonusMs] = useState(0);
  const [restartKey, setRestartKey] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState(null); // 'ok', 'short' (trop courte pour compter) ou rien
  const [areaH, setAreaH] = useState(0);
  const [areaY, setAreaY] = useState(0);

  // Temps de la phase en cours : `acc` + ce qui court depuis `since` (null en pause).
  const clock = useRef({ acc: 0, since: Date.now() });
  const lastSeen = useRef(Date.now()); // dernier instant où l'horloge a tourné (voir pauseAt)
  const done = useRef([]); // séries entamées, pour l'historique et l'écran de fin
  const rested = useRef(0); // repos réellement pris (ms)
  const beeped = useRef(0);
  const ended = useRef(false);
  const wasPaused = useRef(false); // déjà en pause quand la question « Quitter ? » s'est ouverte
  const heard = useRef(0); // l'instant de l'horloge au repère de voix précédent
  const endSpoken = useRef(false);

  const elapsed = () => clock.current.acc + (clock.current.since != null ? Date.now() - clock.current.since : 0);

  // La voix dit toujours où l'on en est (lib/homeVoiceTexts.js) ; muette si le coach est coupé.
  const tell = (moment, i) => {
    if (!settings.voiceCoach) return;
    speakPhone(homeLine(moment, session, i, { style: settings.voiceStyle, detail: settings.voiceDetail }));
  };

  const resetClock = () => {
    clock.current = { acc: 0, since: Date.now() };
    lastSeen.current = Date.now();
    beeped.current = 0;
    heard.current = 0;
    setMs(0);
    setBonusMs(0);
    setPaused(false);
  };

  // `at` : l'instant où la pause a vraiment commencé. Quand on quitte l'appli, le téléphone peut
  // livrer l'événement avec du retard : on ne compte alors rien de plus que le dernier tour d'horloge
  // vu (le temps passé hors de l'appli ne compte jamais).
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
  // Reprendre ne rate jamais : même si l'horloge tournait déjà, l'écran sort de la pause.
  const resume = () => {
    if (clock.current.since == null) {
      clock.current = { acc: clock.current.acc, since: Date.now() };
      lastSeen.current = Date.now();
    }
    setPaused(false);
    resumePhoneLine();
  };

  const count = session.steps.length;
  const step = session.steps[Math.min(stepIndex, count - 1)];
  const item = step.item;
  const restTotalMs = (phase === 'prepare' ? HOME_PREPARE_SECONDS : step.restSeconds) * 1000 + bonusMs;

  const workEntry = (it, spent, complete) => ({
    id: it.id,
    group: it.zone,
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
      sets: done.current.filter((d) => d.complete).length,
      zones: summarizeHome(session, done.current),
    });
    setLeaving(false);
    setPhase('done');
    if (auto) {
      playGo();
      haptic.success();
    }
    const entry = await recordHomeSession({ session, done: done.current, restMs: rested.current, now: Date.now() });
    setSaved(entry ? (entry.pendingDelete ? 'short' : 'ok') : null);
    if (entry) announce();
  };

  // Fin d'une série (compteur plein, ou « passer »).
  const finishWork = (spent, auto) => {
    if (spent >= MIN_WORK_MS) done.current.push(workEntry(item, spent, true));
    if (stepIndex >= count - 1) {
      endSpoken.current = true;
      tell('end', stepIndex);
      finishSession(auto);
      return;
    }
    if (auto) {
      playGo();
      haptic.medium();
    }
    resetClock();
    setPhase('rest');
    tell('rest', stepIndex);
  };

  // Fin de « prépare-toi » ou du repos.
  const startWork = (auto) => {
    if (phase === 'rest') {
      rested.current += elapsed();
      setStepIndex((i) => i + 1);
    }
    playGo();
    if (auto) haptic.medium();
    resetClock();
    setPhase('work');
    tell('work', phase === 'rest' ? stepIndex + 1 : stepIndex);
  };

  useEffect(() => {
    if (phase === 'done' || paused) return undefined;
    const id = setInterval(() => {
      lastSeen.current = Date.now();
      setMs(elapsed());
    }, TICK_MS);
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
    const cue = homeTickCue({ phase, item, totalMs: total, prevMs: heard.current, ms });
    heard.current = ms;
    if (cue) tell(cue, stepIndex);
  }, [ms]);

  // La première annonce, puis la voix rendue quand on quitte l'écran (la phrase de fin, elle, se termine).
  useEffect(() => {
    tell('prepare', 0);
    return () => {
      if (!endSpoken.current) stopVoiceCoach();
      forgetPhoneLine();
      releaseVoiceSoon();
    };
  }, []);

  useEffect(() => {
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      // Rien ne compte hors de l'appli : la pause part du dernier tour d'horloge vu (+ un souffle).
      if (state !== 'active') pauseAt(lastSeen.current + 2 * TICK_MS);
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

  // Premium : la page des statistiques (chapitre Corps) ; sinon l'historique, où la séance est rangée.
  const toStats = () => {
    if (getCachedPremium() === true) router.replace({ pathname: '/analysis', params: { chapter: 'body' } });
    else router.replace('/history');
  };

  // Ce qui a été fait jusqu'ici, la série en cours comprise.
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

  if (phase === 'done') {
    return (
      <Finished
        session={session}
        result={result}
        saved={saved}
        screenW={screenW}
        onStats={toStats}
        onDone={toMaison}
        trophySheet={trophySheet}
      />
    );
  }

  const ring = Math.round(Math.min(200, screenH * 0.235, screenW * 0.55));
  const bigSize = Math.round(ring * 0.5);

  const working = phase === 'work';
  const preparing = phase === 'prepare';
  const nextStep = session.steps[Math.min(stepIndex + 1, count - 1)];
  // Pendant le repos, on montre déjà la série suivante.
  const shown = phase === 'rest' ? nextStep : step;
  const zone = getZone(shown.item.zone);
  const reps = working ? repsAt(item, ms) : 0;
  const timed = item.kind === 'time';
  const total = working ? workMs(item) : restTotalMs;
  // Un temps (exercice tenu, repos, départ) s'écrit « 1:29 » à partir d'une minute.
  const left = secondsLeft(total, ms);
  const clockRing = (timed || !working) && left >= 60;
  const big = working && !timed ? reps : formatBigSeconds(left);
  const bigFont = clockRing ? Math.round(bigSize * 0.78) : bigSize;
  // Petit anneau : le mot (DÉPART, REPOS) rétrécit et descend, il ne touche jamais les graduations.
  const smallRing = ring < 200 ? { fontSize: Math.round(ring * 0.058), letterSpacing: 1.5, marginBottom: -Math.round(bigFont * 0.12) } : null;
  const progress = working ? (timed ? ms / total : reps / item.target) : 1 - ms / total;
  const sessionMs = done.current.reduce((sum, d) => sum + d.ms, 0) + rested.current + (preparing ? 0 : ms);
  const head = preparing ? 'PRÉPARE-TOI' : working ? stepLabel(session, step) : restLabel(session, step);

  return (
    <GradientBackground colors={FLAT} inherit={false}>
      {/* La lueur s'arrête avant le personnage : une image posée dessus la couperait net. */}
      {working ? <Glow color={zone.color} width={screenW} height={areaY > 0 ? areaY - 8 : screenH * 0.3} /> : null}
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="close" haptic={haptic.light} onPress={askToLeave} accessibilityLabel="Quitter la séance" />
          <View style={styles.head}>
            <Text style={styles.headText}>{head}</Text>
            <Segments session={session} stepIndex={stepIndex} phase={phase} />
          </View>
          <View style={styles.ghost} />
        </View>

        {working ? (
          <View style={styles.titleBlock}>
            <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {item.name}
            </Text>
            <Text style={[styles.zoneLine, { color: zone.text }]} numberOfLines={1}>
              {item.hint ? `${zone.name} · ${item.hint}` : zone.name}
            </Text>
          </View>
        ) : null}

        <View style={[styles.ringWrap, { width: ring, height: ring }]}>
          <TickRing
            progress={Math.max(0, Math.min(1, progress))}
            size={ring}
            colorActive={working ? zone.color : '#FFFFFF'}
            colorInactive={RING_OFF}
          />
          <View style={styles.ringCenter} pointerEvents="none">
            {!working ? <Text style={[styles.ringLabel, smallRing]}>{preparing ? 'DÉPART' : 'REPOS'}</Text> : null}
            <Text style={[styles.ringBig, { fontSize: bigFont, lineHeight: Math.round(bigFont * 1.18) }]} numberOfLines={1}>
              {big}
            </Text>
            {working ? <Text style={styles.ringSub}>{timed ? (clockRing ? 'minutes' : 'secondes') : `sur ${item.target}`}</Text> : null}
          </View>
        </View>

        {!working ? (
          <View style={styles.next}>
            <Text style={styles.nextLabel}>{preparing ? 'PREMIER EXERCICE' : stepLabel(session, shown)}</Text>
            <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {shown.item.name}
            </Text>
            <Text style={[styles.zoneLine, { color: zone.text }]} numberOfLines={1}>
              {shown.item.hint ? `${targetLabel(shown.item)} · ${shown.item.hint}` : targetLabel(shown.item)}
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
            key={shown.item.id}
            id={shown.item.id}
            width={screenW}
            height={areaH}
            playing={!paused}
            restartKey={`${restartKey}-${phase}-${stepIndex}`}
            label={working ? shown.item.name : `Mouvement à venir : ${shown.item.name}`}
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
                  {afterName(session, stepIndex)}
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
                accessibilityLabel="Recommencer la série"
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
                accessibilityLabel="Série terminée"
              />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.hint}>{paused ? 'En pause' : 'Regarde le mouvement et mets-toi en position'}</Text>
            <View style={styles.pair}>
              {/* En pause, « Reprendre » est LE bouton (plein) ; « Passer » passe au second plan. */}
              <Button
                variant={paused ? 'solid' : 'glass'}
                label={paused ? 'Reprendre' : `+ ${formatSpan(HOME_REST_BONUS_SECONDS)}`}
                haptic={paused ? haptic.medium : haptic.light}
                onPress={paused ? resume : () => setBonusMs((b) => b + HOME_REST_BONUS_SECONDS * 1000)}
                style={styles.flex}
              />
              <Button
                variant={paused ? 'glass' : 'solid'}
                label="Passer"
                haptic={paused ? haptic.light : haptic.medium}
                onPress={() => startWork(false)}
                style={styles.flex}
              />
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

// La progression : un trait par série, rangés par tour (tournées) ou par exercice (séries).
function Segments({ session, stepIndex, phase }) {
  const groups = session.format === 'tours' ? session.turns : session.items.length;
  const per = session.format === 'tours' ? session.items.length : session.turns;
  // Beaucoup de séries (jusqu'à 6 × 6) : les traits se resserrent pour tenir entre les deux boutons.
  const dense = groups * per > 24;
  const gap = dense ? 2 : 3;
  const groupGap = dense ? 6 : 10;
  const width = Math.max(3, Math.min(16, Math.floor((210 - (groups - 1) * groupGap) / (groups * per)) - gap));
  const colorOf = (i) => {
    if (phase === 'prepare') return SEG_OFF;
    if (i < stepIndex || (i === stepIndex && phase === 'rest')) return '#FFFFFF';
    return i === stepIndex ? getZone(session.steps[i].item.zone).color : SEG_OFF;
  };
  return (
    <View style={[styles.segments, { gap: groupGap }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: groups }, (_, g) => (
        <View key={g} style={[styles.segmentGroup, { gap }]}>
          {Array.from({ length: per }, (_, n) => (
            <View key={n} style={[styles.segment, { width, backgroundColor: colorOf(g * per + n) }]} />
          ))}
        </View>
      ))}
    </View>
  );
}

// L'écran de fin : ce qui a été travaillé, et ce qui part dans les statistiques.
function Finished({ session, result, saved, screenW, onStats, onDone, trophySheet }) {
  const worked = (result?.zones || []).filter((z) => z.names.length);
  const fills = useMemo(() => zoneFills(worked.map((z) => z.zone.id)), [result]);
  const total = session.steps.length;
  const full = result?.sets === total;
  const sub = full
    ? `${session.turns} ${session.format === 'tours' ? 'tours' : 'séries'} de ${session.items.length} exercices`
    : `${result?.sets || 0} séries sur ${total}`;

  return (
    <GradientBackground colors={FLAT} inherit={false}>
      <Glow color="#FFFFFF" width={screenW} height={220} />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <SoftScrollView
          fadingEdgeLength={SOFT_EDGE}
          style={styles.flex}
          contentContainerStyle={styles.doneBody}
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
        >
          <Reveal index={0} style={styles.doneHead}>
            <Text style={styles.doneTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              SÉANCE TERMINÉE
            </Text>
            <Text style={styles.doneSub}>{sub}</Text>
          </Reveal>

          <View style={styles.doneRing}>
            <TickRing progress={1} size={190} colorActive="#FFFFFF" colorInactive={RING_OFF} animateIn />
            <View style={styles.ringCenter} pointerEvents="none">
              <Text style={styles.ringLabel}>DURÉE</Text>
              <Text style={[styles.ringBig, { fontSize: 66, lineHeight: 79 }]} numberOfLines={1}>
                {formatClock(result?.seconds || 0)}
              </Text>
            </View>
          </View>

          {worked.length ? (
            <Reveal index={2} style={styles.doneList}>
              <Text style={styles.doneSection}>Ce que tu as travaillé</Text>
              <View style={styles.doneBodies}>
                <BodyMap side="front" height={118} fills={fills} idle={HOME_BODY_IDLE} stroke={HOME_PAGE} />
                <BodyMap side="back" height={118} fills={fills} idle={HOME_BODY_IDLE} stroke={HOME_PAGE} />
              </View>
              {worked.map((z) => (
                <View key={z.zone.id} style={styles.doneRow}>
                  <View style={styles.doneRowText}>
                    <Text style={[styles.doneZone, { color: z.zone.text }]}>{worked.length > 1 ? z.zone.short : z.zone.name}</Text>
                    <Text style={styles.doneNames}>{z.names.join(', ')}</Text>
                  </View>
                  <View style={styles.doneRowFigures}>
                    <Text style={styles.doneSets}>
                      {z.sets} {z.sets > 1 ? 'SÉRIES' : 'SÉRIE'}
                    </Text>
                    <Text style={styles.doneUnit}>
                      {[z.reps ? `${z.reps} répétitions` : '', z.heldSeconds ? `${formatSpan(z.heldSeconds)} tenues` : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                </View>
              ))}
            </Reveal>
          ) : null}
        </SoftScrollView>

        {saved === 'ok' ? <SavedNotice /> : null}
        {saved === 'short' ? (
          <View style={styles.saved}>
            <Text style={styles.savedShort}>Trop courte pour compter dans tes stats</Text>
          </View>
        ) : null}
        <View style={styles.pair}>
          {saved === 'ok' ? (
            <Button variant="glass" label="Voir mes stats" haptic={haptic.light} onPress={onStats} style={styles.flex} />
          ) : null}
          <Button variant="solid" label="Terminé" haptic={haptic.medium} onPress={onDone} style={styles.flex} />
        </View>
      </SafeAreaView>
      {trophySheet}
    </GradientBackground>
  );
}

// « Ajouté à tes stats » : monte en douceur, reste 5 s, puis continue de monter en s'effaçant. Sa
// place reste réservée, rien ne saute en dessous. Mouvement réduit ou économie d'énergie : le fondu
// seul, jamais d'apparition sèche (sans `ReduceMotion.Never`, Reanimated saute le fondu et l'attente).
function SavedNotice() {
  const still = useStill();
  const p = useSharedValue(0);
  const y = useSharedValue(still ? 0 : 14);
  useEffect(() => {
    const fade = (to, duration) =>
      withTiming(to, { duration, easing: easeCalm, reduceMotion: ReduceMotion.Never });
    p.value = withSequence(
      ReduceMotion.Never,
      fade(1, SAVED_IN_MS),
      withDelay(SAVED_HOLD_MS, fade(0, SAVED_OUT_MS), ReduceMotion.Never)
    );
    y.value = still
      ? 0
      : withSequence(
          ReduceMotion.Never,
          fade(0, SAVED_IN_MS),
          withDelay(SAVED_HOLD_MS, fade(-10, SAVED_OUT_MS), ReduceMotion.Never)
        );
    return () => {
      cancelAnimation(p);
      cancelAnimation(y);
    };
  }, [still]);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: y.value }] }));
  return (
    <Animated.View style={[styles.saved, style]} accessibilityLiveRegion="polite">
      <AppIcon name="check" size={18} color="#7EE0A5" />
      <Text style={styles.savedText}>Ajouté à tes stats</Text>
    </Animated.View>
  );
}

// Lueur en haut : elle s'éteint avant les bords de son rectangle.
function Glow({ color, width, height }) {
  return (
    <Svg width={width} height={height} style={styles.glow} pointerEvents="none">
      <Defs>
        <RadialGradient id="maisonGlow" cx="50%" cy="0%" rx="50%" ry="100%" fx="50%" fy="0%">
          <Stop offset="0" stopColor={color} stopOpacity={color === '#FFFFFF' ? '0.07' : '0.2'} />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#maisonGlow)" />
    </Svg>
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
  headText: { fontFamily: fonts.sansExtraBold, fontSize: 12, letterSpacing: 2.2, color: '#D6D6DE' },
  segments: { flexDirection: 'row' },
  segmentGroup: { flexDirection: 'row' },
  segment: { height: 4, borderRadius: 2 },
  titleBlock: { alignItems: 'center', paddingHorizontal: SPACE.xl, paddingTop: SPACE.lg },
  name: { fontFamily: fonts.sansExtraBold, fontSize: 24, letterSpacing: -0.5, color: '#FFFFFF', textAlign: 'center', alignSelf: 'stretch' },
  zoneLine: { fontFamily: fonts.sansSemibold, fontSize: 14, marginTop: 2, textAlign: 'center' },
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
  doneBody: { flexGrow: 1, alignItems: 'stretch', paddingHorizontal: SPACE.xl, paddingTop: SPACE.xl, paddingBottom: SPACE.lg },
  doneHead: { alignItems: 'center' },
  doneTitle: {
    alignSelf: 'stretch',
    fontFamily: fonts.display,
    fontSize: 50,
    lineHeight: 59,
    color: '#FFFFFF',
    textAlign: 'center',
    includeFontPadding: false,
  },
  doneSub: { fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 22, color: '#B4B4BE', textAlign: 'center' },
  doneRing: { width: 190, height: 190, alignSelf: 'center', marginTop: SPACE.lg },
  doneList: { marginTop: SPACE.lg },
  doneSection: { fontFamily: fonts.sansExtraBold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  doneBodies: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: SPACE.sm },
  doneRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.lg, paddingTop: SPACE.md },
  doneRowText: { flex: 1, minWidth: 0 },
  doneRowFigures: { alignItems: 'flex-end' },
  doneZone: { fontFamily: fonts.sansExtraBold, fontSize: 17, lineHeight: 22 },
  doneNames: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 18, color: '#B4B4BE' },
  doneSets: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: '#FFFFFF', includeFontPadding: false },
  doneUnit: { fontFamily: fonts.sansSemibold, fontSize: 13, lineHeight: 16, color: '#B4B4BE' },
  saved: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: SPACE.sm },
  savedText: { fontFamily: fonts.sansSemibold, fontSize: 14, color: '#7EE0A5' },
  savedShort: { fontFamily: fonts.sansSemibold, fontSize: 14, color: '#B4B4BE' },
});
