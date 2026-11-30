import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, useWindowDimensions, BackHandler } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useNavigation } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  withDelay,
  cancelAnimation,
  Easing,
} from 'react-native-reanimated';

import TickRing from '../components/common/TickRing';
import GradientBackground from '../components/common/GradientBackground';
import Confetti from '../components/common/Confetti';
import AmbianceBackdrop from '../components/common/AmbianceBackdrop';
import useAmbiance from '../hooks/useAmbiance';
import ConfirmSheet from '../components/common/ConfirmSheet';
import Button from '../components/common/Button';
import {
  shouldPromptBatteryOptimization,
  markBatteryPromptSeen,
  openBatteryOptimizationSettings,
} from '../lib/batteryOptimization';
import {
  shouldPromptNotificationPermission,
  markNotificationPromptShown,
  openNotificationSettings,
} from '../lib/notificationPrompt';
import { useTimers } from '../contexts/TimersContext';
import { computeSessionStats } from '../lib/timer-engine';
import { applyOrder } from '../lib/mixReorder';
import { buildHistoryEntry, clearSessionDraft } from '../lib/sessionDraft';
import { recordPlannedLoads } from '../lib/loadJournal';
import { recordSessionFacts } from '../lib/trophyFacts';
import { goHomeClean } from '../lib/navigation';
import { formatClock } from '../lib/formatters';
import { fonts } from '../lib/fonts';
import { BOTTOM_GAP, PAIR_GAP, SIDE_GAP } from '../lib/buttonTokens';
import { useUiScale, scaled, useLayoutLevel } from '../lib/responsive';
import { haptic } from '../hooks/useHaptic';
import { loadCooldownMap, getCooldownStatus } from '../lib/cooldown';
import { loadIsPremium } from '../lib/premium';
import { denyCooldown } from '../hooks/usePremiumGate';
import BadgeUnlockSheet from '../components/common/BadgeUnlockSheet';
import { pendingBadges, markBadgeSeen } from '../lib/badgeCelebration';
import { notifyHistoryChanged } from '../lib/history';

const springEnergetic = { stiffness: 380, damping: 22, mass: 1 };

const HISTORY_KEY = 'flexTimer_history';

export default function EndSession() {
  const router = useRouter();
  const { timerId, elapsed, ctx: ctxParam } = useLocalSearchParams();
  const { timers } = useTimers();
  const baseTimer = timers.find((t) => t.id === timerId);
  const elapsedNum = Number(elapsed) || 0;
  const savedRef = useRef(false);
  const { height: screenH } = useWindowDimensions();
  const ui = useUiScale();
  // Ambiance de saison : null si l'utilisateur l'a désactivée (« Aucune ») — l'écran reste alors
  // exactement comme avant (confettis aux 4 couleurs des modes, pas de décor).
  const { ambiance } = useAmbiance();
  const confettiColors = ambiance
    ? [ambiance.accent, ambiance.accent2, '#FFFFFF', ambiance.accent]
    : undefined;

  // (V) Mise en page réduite — voir lib/responsive.js. Le bilan de séance
  // empile beaucoup (badge, BRAVO, anneau, 3 stats) au-dessus de boutons
  // qui doivent rester atteignables : en réduit le contenu défile et les
  // actions restent fixes en bas.
  const level = useLayoutLevel();
  const isMini = level === 'mini';
  const isReduced = isMini || level === 'compact';
  const ring = scaled(isMini ? 150 : level === 'compact' ? 200 : 260, ui);
  const bravoSize = scaled(isMini ? 44 : level === 'compact' ? 66 : 92, ui);

  // (V) Le temps au centre de l'anneau était figé à 56 px quelle que soit la
  // taille de l'anneau : dans un anneau réduit, "00:12" ne tenait plus sur
  // la largeur et repassait à la ligne au milieu du cercle. Le facteur vient
  // de la place réelle : 5 caractères de mono à ~0,6 em, dans le diamètre
  // utile (~72 % du cercle). Plafonné à 56 pour que le plein écran ne bouge
  // pas d'un pixel.
  const durationSize = Math.min(56, Math.round(ring * 0.22));
  // Idem pour "DURÉE TOTALE" : à 10 px avec 3 px d'interlettrage, le libellé
  // dépassait le cercle et se coupait en deux lignes.
  const durationLabelSize = ring < 210 ? 9 : 10;
  const durationLabelSpacing = ring < 210 ? 1.4 : 3;

  // Une seule fois, à la fin de la première séance (jamais pendant l'effort,
  // jamais au lancement) : proposer d'exclure l'app de l'optimisation
  // batterie pour que le chrono en arrière-plan reste fiable partout.
  // Exclusif avec le rappel notifications juste en dessous : jamais les
  // deux feuilles empilées à la fin d'une même séance, la batterie passe
  // en premier (elle ne se propose qu'une fois, contrairement à l'autre).
  const [batterySheet, setBatterySheet] = useState(false);
  const [notificationSheet, setNotificationSheet] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const id = setTimeout(async () => {
      const showBattery = await shouldPromptBatteryOptimization();
      if (cancelled) return;
      if (showBattery) {
        setBatterySheet(true);
        return;
      }
      const showNotif = await shouldPromptNotificationPermission();
      if (!cancelled && showNotif) setNotificationSheet(true);
    }, 2200);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, []);
  const closeBatterySheet = () => {
    setBatterySheet(false);
    markBatteryPromptSeen();
  };
  // Rappel mensuel tant que la permission n'est pas accordée (voir
  // lib/notificationPrompt.js) : "Plus tard" et "Autoriser" marquent tous
  // les deux la date de ce rappel — le prochain revient dans 30 jours dans
  // les deux cas, seule la destination du CTA change.
  const closeNotificationSheet = () => {
    setNotificationSheet(false);
    markNotificationPromptShown();
  };
  const confirmNotificationSheet = () => {
    markNotificationPromptShown();
    openNotificationSettings();
  };

  let ctx;
  if (ctxParam) {
    try {
      ctx = JSON.parse(ctxParam);
    } catch {}
  }

  // MIX réorganisé en cours de séance (lib/mixReorder.js) : les stats se calculent sur
  // l'ordre réellement joué, pas sur l'ordre d'origine du MIX.
  const timer = useMemo(
    () =>
      baseTimer && baseTimer.id === 'mix' && baseTimer._mix && ctx?.mixOrder
        ? {
            ...baseTimer,
            _mix: { ...baseTimer._mix, blocks: applyOrder(baseTimer._mix.blocks || [], ctx.mixOrder) },
          }
        : baseTimer,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseTimer, ctxParam]
  );

  const [badgeQueue, setBadgeQueue] = useState([]);
  const badgeTotalRef = useRef(0);

  const stats = timer
    ? computeSessionStats(timer, elapsedNum, ctx)
    : { roundsLabel: '—', workTotal: 0, restTotal: 0, completedRounds: 0, totalRounds: 0 };

  useEffect(() => {
    if (!timer || savedRef.current) return;
    savedRef.current = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(HISTORY_KEY);
        const list = raw ? JSON.parse(raw) : [];
        // Même construction que la récupération d'une séance interrompue
        // (lib/sessionDraft.js) : une seule définition de l'entrée d'historique.
        list.push(buildHistoryEntry({ timer, elapsed: elapsedNum, ctx }));
        await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(list));
        // Journal des charges : les exercices du Planning menés jusqu'au bout (lib/loadJournal.js).
        await recordPlannedLoads({ timer, elapsed: elapsedNum, ctx });
        // Exercices menés jusqu'au bout : ils rejoignent la collection (trophée « Collectionneur »).
        await recordSessionFacts({ timer, elapsed: elapsedNum, ctx });
        // La séance est enregistrée : le brouillon n'a plus lieu d'être (sinon
        // elle serait récupérée une deuxième fois au prochain démarrage).
        await clearSessionDraft();
        notifyHistoryChanged();

        // Paliers de badge franchis PAR cette séance : le comptage se fait
        // sur la liste qu'on vient d'écrire, pas sur une relecture — inutile
        // de repasser par AsyncStorage pour une valeur qu'on a en main.
        const fresh = await pendingBadges('timer');
        if (fresh.length) {
          badgeTotalRef.current = fresh.length;
          setBadgeQueue(fresh);
        }
      } catch {}
    })();
  }, []);

  const closeBadge = async () => {
    const current = badgeQueue[0];
    if (current) await markBadgeSeen(current.timerId, current.tier);
    setBadgeQueue((q) => q.slice(1));
  };

  useEffect(() => {
    if (!timer) {
      router.replace('/home');
    }
  }, [timer]);

  // Retour d'Android = même effet que « Accueil ». Le chrono a REMPLACÉ les écrans d'avant :
  // il n'y a que ce bilan dans la pile, donc sans cet écouteur le retour quittait l'application.
  // Un seul abonnement : les feuilles ouvertes ensuite (trophée, batterie, notifications)
  // s'abonnent après et passent avant ; un écran posé par-dessus (trophées, Premium) n'est pas
  // concerné (isFocused) et garde son propre retour.
  const navigation = useNavigation();
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused()) return false;
      haptic.light();
      goHomeClean(router, { lastTimerId: timerId });
      return true;
    });
    return () => sub.remove();
  }, []);

  // "Refaire la séance" contournait le cooldown (TABATA/MIX) : ce bouton
  // renvoyait direct vers /countdown sans jamais passer par handleLaunch de
  // Home, là où sont normalement vérifiés/consommés les quotas.
  const handleReplay = async () => {
    const isPremium = await loadIsPremium();
    if (!isPremium) {
      const map = await loadCooldownMap();
      const status = getCooldownStatus(map, timer.id);
      if (status.isLocked) {
        // Pop-up Premium commun : on reste sur le bilan, rien ne nous éjecte vers la page Premium.
        denyCooldown();
        return;
      }
    }
    // Même vibration que le bouton Lancer de l'accueil : c'est un lancement.
    haptic.medium();
    router.replace({ pathname: '/countdown', params: { timerId: timer.id } });
  };

  if (!timer) {
    return (
      <GradientBackground
        colors={['#3A3A3A', '#0A0A0A', '#000000']}
        textMode="light"
        ambient
      >
        <SafeAreaView style={styles.safe} />
      </GradientBackground>
    );
  }

  const dateLabel = formatDateLabel(new Date());
  const restValue = stats.restTotal > 0 ? formatClock(stats.restTotal) : '—';
  const workValue = formatClock(stats.workTotal);

  // SÉANCE TERMINÉE pulse opacity 0.5↔1
  const statusOpacity = useSharedValue(0.5);
  useEffect(() => {
    statusOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.5, { duration: 1000, easing: Easing.inOut(Easing.ease) })
      ),
      -1
    );
    return () => cancelAnimation(statusOpacity);
  }, []);
  const statusStyle = useAnimatedStyle(() => ({ opacity: statusOpacity.value }));

  // Badge entry y -20→0 + opacity
  const badgeY = useSharedValue(-20);
  const badgeOpacity = useSharedValue(0);
  useEffect(() => {
    badgeY.value = withTiming(0, { duration: 500, easing: Easing.out(Easing.cubic) });
    badgeOpacity.value = withTiming(1, { duration: 500 });
  }, []);
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ translateY: badgeY.value }],
  }));

  // Badge dot pulse scale 1↔1.5 + opacity 0.6↔1, cycle 2s
  const dotScale = useSharedValue(1);
  const dotOpacity = useSharedValue(0.6);
  useEffect(() => {
    dotScale.value = withRepeat(
      withSequence(
        withTiming(1.5, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) })
      ),
      -1
    );
    dotOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.6, { duration: 1000, easing: Easing.inOut(Easing.ease) })
      ),
      -1
    );
    return () => {
      cancelAnimation(dotScale);
      cancelAnimation(dotOpacity);
    };
  }, []);
  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: dotScale.value }],
    opacity: dotOpacity.value,
  }));

  // BRAVO scale 0.3 → 1.15 → 1, opacity 0→1, delay 150
  const bravoScale = useSharedValue(0.3);
  const bravoOpacity = useSharedValue(0);
  useEffect(() => {
    bravoScale.value = withDelay(
      150,
      withSequence(
        withTiming(1.15, { duration: 420, easing: Easing.bezier(0.22, 1.5, 0.36, 1) }),
        withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) })
      )
    );
    bravoOpacity.value = withDelay(150, withTiming(1, { duration: 400 }));
  }, []);
  const bravoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: bravoScale.value }],
    opacity: bravoOpacity.value,
  }));

  // Tagline entry y 15→0 + opacity, delay 500
  const tagY = useSharedValue(15);
  const tagOpacity = useSharedValue(0);
  useEffect(() => {
    tagY.value = withDelay(500, withTiming(0, { duration: 400, easing: Easing.out(Easing.cubic) }));
    tagOpacity.value = withDelay(500, withTiming(1, { duration: 400 }));
  }, []);
  const tagStyle = useAnimatedStyle(() => ({
    opacity: tagOpacity.value,
    transform: [{ translateY: tagY.value }],
  }));

  // Ring entry scale 0.7→1, delay 600
  const ringScale = useSharedValue(0.7);
  const ringOpacity = useSharedValue(0);
  useEffect(() => {
    ringScale.value = withDelay(600, withSpring(1, springEnergetic));
    ringOpacity.value = withDelay(600, withTiming(1, { duration: 400 }));
  }, []);
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  return (
    <GradientBackground
      colors={[timer.color, '#0A0A0A', '#000000']}
      textMode="light"
      ambient
    >
      {/* Décor de la saison derrière le bilan (rien si l'ambiance est désactivée ; en mode
          allégé, seulement la lueur de la saison, figée) */}
      <AmbianceBackdrop tone="light" />
      <Confetti colors={confettiColors} />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.statusBar}>
          <Animated.Text style={[styles.statusText, statusStyle]}>
            SÉANCE TERMINÉE
          </Animated.Text>
        </View>

        <BodyContainer isReduced={isReduced}>
          <Animated.View style={[styles.badge, badgeStyle]}>
          <Animated.View style={[styles.badgeDot, { backgroundColor: timer.color }, dotStyle]} />
          <Text style={[styles.badgeName, { color: timer.color }]}>
            {timer.name}
          </Text>
          <Text style={styles.badgeDate}>· {dateLabel}</Text>
        </Animated.View>

        <Animated.Text
          style={[
            styles.bravo,
            {
              textShadowColor: timer.color + '88',
              fontSize: bravoSize,
              // Anton monte plus haut et descend plus bas que sa taille
              // nominale : avec lineHeight = fontSize la boîte est trop
              // courte, Android rogne le glyphe et le laisse déborder sur
              // les textes voisins (même cause que le saut du WheelPicker).
              lineHeight: Math.round(bravoSize * 1.18),
            },
            bravoStyle,
          ]}
        >
          BRAVO
        </Animated.Text>
        <Animated.Text style={[styles.tagline, tagStyle]}>
          Tu l'as fait jusqu'au bout
        </Animated.Text>

        <Animated.View
          style={[
            styles.ringWrap,
            { width: ring, height: ring, marginBottom: scaled(28, ui) },
            ringStyle,
          ]}
        >
          <TickRing
            progress={1}
            size={ring}
            colorActive={timer.color}
            colorInactive="rgba(255,255,255,0.12)"
            animateIn
          />
          <View style={styles.ringCenter} pointerEvents="none">
            <Text
              numberOfLines={1}
              style={[
                styles.durationLabel,
                { fontSize: durationLabelSize, letterSpacing: durationLabelSpacing },
              ]}
            >
              DURÉE TOTALE
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.durationValue,
                { fontSize: durationSize, lineHeight: Math.round(durationSize * 1.1) },
              ]}
            >
              {formatClock(elapsedNum)}
            </Text>
            {/* Le tag du mode est de l'informatif : c'est ce qui saute en
                premier quand le cercle devient trop petit pour tout loger. */}
            {!isMini && (
              <View style={styles.intensityRow}>
                <View style={[styles.intensityBar, { backgroundColor: timer.color }]} />
                <Text style={[styles.intensityText, { color: timer.color }]} numberOfLines={1}>
                  {timer.tag}
                </Text>
                <View style={[styles.intensityBar, { backgroundColor: timer.color }]} />
              </View>
            )}
          </View>
        </Animated.View>

        <View style={styles.statsGrid}>
          <StatCell index={0} label="TOURS" value={stats.roundsLabel} color="#FFFFFF" />
          <StatCell index={1} label="TRAVAIL" value={workValue} color="#1FC777" />
          <StatCell index={2} label="REPOS" value={restValue} color="#4A90FF" />
        </View>
      </BodyContainer>

      {/* Système de boutons (lib/buttonTokens.js) : « Accueil » en verre à la
          largeur de son texte, l'action à la couleur du mode prend le reste. */}
      <View style={styles.actions}>
        <Button
          variant="glass"
          label="Accueil"
          haptic={haptic.light}
          onPress={() => goHomeClean(router, { lastTimerId: timer.id })}
        />
        <Button
          variant="accent"
          color={timer.color}
          tone={timer.textMode}
          icon="play"
          label="Refaire la séance"
          onPress={handleReplay}
          style={styles.actionMain}
        />
      </View>
      </SafeAreaView>

      {/* Trophée(s) débloqué(s) par CETTE séance. Passe avant la proposition
          batterie : jamais deux feuilles empilées, et la médaille est le
          moment fort de l'écran. */}
      {badgeQueue.length > 0 && (
        <BadgeUnlockSheet
          screenH={screenH}
          trophyId={badgeQueue[0].timerId}
          tier={badgeQueue[0].tier}
          position={badgeTotalRef.current - badgeQueue.length + 1}
          total={badgeTotalRef.current}
          onClose={closeBadge}
        />
      )}

      {batterySheet && badgeQueue.length === 0 && (
        <ConfirmSheet
          screenH={screenH}
          title="Chrono en arrière-plan"
          body="Pour que le chrono et ses bips restent fiables écran éteint ou dans une autre appli, autorise Flex Timer à ignorer l'optimisation de batterie. Modifiable plus tard dans Paramètres › Timers."
          confirmLabel="Autoriser"
          cancelLabel="Plus tard"
          destructive={false}
          onConfirm={openBatteryOptimizationSettings}
          onClose={closeBatterySheet}
        />
      )}

      {notificationSheet && (
        <ConfirmSheet
          screenH={screenH}
          title="Notifications désactivées"
          body="Sans les notifications, tu ne verras pas ton chrono défiler quand tu quittes l'app. Active-les dans les réglages pour en profiter."
          confirmLabel="Autoriser"
          cancelLabel="Plus tard"
          destructive={false}
          onConfirm={confirmNotificationSheet}
          onClose={closeNotificationSheet}
        />
      )}
    </GradientBackground>
  );
}

function StatCell({ index, label, value, color }) {
  const y = useSharedValue(20);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.9);
  useEffect(() => {
    const d = 900 + index * 60;
    y.value = withDelay(d, withSpring(0, springEnergetic));
    opacity.value = withDelay(d, withTiming(1, { duration: 300 }));
    scale.value = withDelay(d, withSpring(1, springEnergetic));
  }, []);
  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: y.value }, { scale: scale.value }],
  }));
  return (
    <Animated.View style={[styles.statCell, animStyle]}>
      <Text style={styles.statCellLabel}>{label}</Text>
      <Text style={[styles.statCellValue, { color }]}>{value}</Text>
    </Animated.View>
  );
}

// Apparition en fondu après les stats (même rythme que StatCell), pour que la
// rangée ne soit pas déjà là pendant que le reste du bilan se met en place.
function LateFade({ delay, style, children }) {
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: 400 }));
  }, []);
  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

/* (V) Le bilan défile en fenêtre réduite, pas en plein écran : centré et
   figé quand tout rentre (c'est un écran de récompense, il doit se poser),
   défilant dès que la hauteur manque — sinon l'anneau et les stats passent
   sous les boutons d'action, qui eux restent fixes en bas. */
function BodyContainer({ isReduced, children }) {
  if (!isReduced) return <View style={styles.body}>{children}</View>;
  return (
    <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.bodyScrollContent}>
      {children}
    </ScrollView>
  );
}

const formatDateLabel = (d) => {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `Aujourd'hui · ${hh}:${mm}`;
};

const styles = StyleSheet.create({
  safe: { flex: 1 },

  statusBar: {
    paddingHorizontal: 24,
    paddingTop: 8,
    alignItems: 'center',
  },
  statusText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 4,
    color: 'rgba(255,255,255,0.55)',
  },

  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  // (V) Mise en page réduite — voir lib/responsive.js
  bodyScroll: {
    flex: 1,
  },
  bodyScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },

  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  badgeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  badgeName: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 3.3,
  },
  badgeDate: {
    fontFamily: fonts.sansSemibold,
    fontSize: 10,
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.4)',
    textTransform: 'uppercase',
  },

  bravo: {
    fontFamily: fonts.display,
    fontSize: 92,
    letterSpacing: -4,
    lineHeight: 92,
    includeFontPadding: false,
    color: '#FFFFFF',
    marginTop: 12,
    marginBottom: 8,
    textShadowOffset: { width: 0, height: 6 },
    textShadowRadius: 30,
  },
  tagline: {
    fontFamily: fonts.sansSemibold,
    fontSize: 12,
    letterSpacing: 3.6,
    color: 'rgba(255,255,255,0.65)',
    textTransform: 'uppercase',
    marginBottom: 24,
  },

  ringWrap: {
    width: 260,
    height: 260,
    marginBottom: 28,
  },
  ringCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    // Le contenu est centré dans un CERCLE : sans marge latérale il se pose
    // sur les graduations, et sans overflow caché un texte trop long
    // déborderait par-dessus le tagline au-dessus de l'anneau.
    paddingHorizontal: '14%',
    overflow: 'hidden',
  },
  durationLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  durationValue: {
    fontFamily: fonts.monoExtraBold,
    fontSize: 56,
    letterSpacing: -2.2,
    lineHeight: 56,
    includeFontPadding: false,
    color: '#FFFFFF',
  },
  intensityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  intensityBar: {
    width: 16,
    height: 2,
    borderRadius: 1,
  },
  intensityText: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.5,
    textTransform: 'uppercase',
  },

  statsGrid: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 360,
    gap: 8,
  },
  statCell: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
  },
  statCellLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1.8,
    color: 'rgba(255,255,255,0.50)',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  statCellValue: {
    fontFamily: fonts.monoExtraBold,
    fontSize: 14,
    letterSpacing: -0.2,
  },

  actions: {
    flexDirection: 'row',
    gap: PAIR_GAP,
    paddingHorizontal: SIDE_GAP,
    paddingBottom: BOTTOM_GAP,
  },
  actionMain: {
    flex: 1,
  },

  subtitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 12,
  },
});