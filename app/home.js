import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setCurtainAccent } from '../lib/pageCurtain';
import {
  BackHandler,
  Keyboard,
  View,
  Text,
  Pressable,
  InteractionManager,
  Dimensions,
  StyleSheet,
  AppState,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { usePendingRequests } from '../hooks/usePendingRequests';
import { BlurView, BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  FadeIn,
  FadeOut,
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import GradientBackground from '../components/common/GradientBackground';
import AmbianceBackdrop from '../components/common/AmbianceBackdrop';
import LaunchTransition from '../components/common/LaunchTransition';
import { WIND_SPRING } from '../components/common/AmbianceHalo';
import useAmbiance from '../hooks/useAmbiance';
import useSeasonIcon from '../hooks/useSeasonIcon';
import useHomeHints from '../hooks/useHomeHints';
import { setHomePillGap } from '../lib/homePillAnchor';
import { AMBIANCE_WIND_MAX, ambianceWind } from '../lib/ambianceMotion';
import HomeSkeleton from '../components/screens/HomeSkeleton';
import { SkeletonLayer } from '../components/common/Skeleton';
import TickRing from '../components/common/TickRing';
import WheelPicker from '../components/common/WheelPicker';
import DurationKeypad from '../components/common/DurationKeypad';
import NumberKeypad from '../components/common/NumberKeypad';
import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import PressTap from '../components/common/PressTap';
import Button from '../components/common/Button';
import IconButton from '../components/common/IconButton';
import AppIcon from '../components/common/AppIcon';
import StreakFlame from '../components/common/StreakFlame';
import ModeStatsSheet from '../components/common/ModeStatsSheet';
import ProgressionSheet from '../components/common/ProgressionSheet';
import BadgeUnlockSheet from '../components/common/BadgeUnlockSheet';
import CoachNudgeSheet from '../components/common/CoachNudgeSheet';
import SeasonNudgeSheet from '../components/common/SeasonNudgeSheet';
import { loadSeasonNudgeSeen, markSeasonNudgeSeen, shouldShowSeasonNudge } from '../lib/seasonNudge';
import GamesNudgeSheet from '../components/common/GamesNudgeSheet';
import FeastNudgeSheet from '../components/common/FeastNudgeSheet';
import { loadFeastNudgeState, markFeastNudgeShown, shouldShowFeastNudge } from '../lib/feastNudge';
import BodyGenderSheet from '../components/common/BodyGenderSheet';
import { loadBodyGender, markBodyGenderAsked } from '../lib/bodyGender';
import { shouldAskBodyGender } from '../lib/bodyGenderShape';
import { ambianceIdFor, isFeast, normalizeAmbianceMode } from '../lib/ambiance';
import { markGamesNudgeSeen, noteGamesNudgeLaunch } from '../lib/gamesNudge';
import { shouldShowGamesNudge } from '../lib/gamesNudgeShape';
import { isGameSession } from '../lib/gameHistoryShape';
import { loadHoldTip, markHoldTipSeen } from '../lib/holdTip';
import { HOLD_TOUR_STEPS, shouldShowHoldTip } from '../lib/holdTipShape';
import { openTutorialSettings } from '../lib/navigation';
import TutorialInviteSheet from '../components/common/TutorialInviteSheet';
import ModePickerSheet from '../components/common/ModePickerSheet';
import '../components/common/ConfirmSheet';
import PermissionPrimer from '../components/common/PermissionPrimer';
import { shouldShowPermissionPrimer } from '../lib/permissionPrimer';
import { announceTrophies, pendingBadges, markBadgeSeen } from '../lib/badgeCelebration';
import { loadHistory, countSessionsByTimer } from '../lib/history';
import { ensureSessionRecovered, takeRecoveredNotice } from '../lib/sessionDraft';
import { whenCalmAsync } from '../lib/calmAsync';
import MiniToast from '../components/common/MiniToast';
import { formatClock } from '../lib/formatters';
import { getTimerHero, getTimerDescription, getTimerBar } from '../lib/timers-config';
import PhaseBar from '../components/common/PhaseBar';
import { loadArchives } from '../lib/planning';
import { setCarriedLaunching } from '../lib/carriedBlock';
import { loadIsPremium } from '../lib/premium';
import { denyCooldown } from '../hooks/usePremiumGate';
import { applyLoadChoices, findProgressionAdvice, pauseProgression } from '../lib/progression';
import { recordTrophyFlag } from '../lib/trophyFacts';
import {
  loadCoachNudgeState,
  shouldShowCoachNudge,
  markCoachNudgeShown,
  dismissCoachNudgeForever,
} from '../lib/coachNudge';
import {
  HOME_TOUR_STEPS,
  loadTutorialState,
  markTutorialInviteShown,
  markTutorialOutcome,
  shouldInviteTutorial,
} from '../lib/tutorial';
import SpotlightTips from '../components/screens/SpotlightTips';
import { onSplashCleared } from '../lib/splash';
import { markAppReady } from '../lib/appReady';
import useIntroReveal from '../hooks/useIntroReveal';
import useStill from '../hooks/useStill';
import { easeCalm } from '../lib/animations';
import { MOTION } from '../lib/motionRules';
import { pendingSeasonKey } from '../lib/seasonRecap';
import { loadSeenSeasons } from '../lib/seasonRecapState';
import { waitForUpdateGateSettled } from '../lib/updateGateSignal';
import { formatValue } from '../lib/formatters';
import { getTimeRange } from '../lib/timeRanges';
import { getTokens } from '../lib/tokens';
import { fonts } from '../lib/fonts';
import { BOTTOM_GAP, buttonRecipe } from '../lib/buttonTokens';
import { useUiScale, scaled, useLayoutLevel, useLayoutSize, useWindowSize, useUsableHeight, homeFit, homeStatsMode } from '../lib/responsive';
import { createLatestThrottle, RESIZE_THROTTLE_MS } from '../lib/throttleLatest';
import { useTimers } from '../contexts/TimersContext';
import { useSettings } from '../contexts/SettingsContext';
import HoldOverlay from '../components/common/HoldOverlay';
import { SURFACE_HIGHLIGHT, SURFACE_RADIUS } from '../lib/softSurface';
import WordReveal from '../components/common/WordReveal';
import { SPACE } from '../lib/spacing';
import { holdDurations } from '../lib/rainMode';
import { useHaptic } from '../hooks/useHaptic';
import { useTimerHeat } from '../hooks/useTimerHeat';
import { useScreenReady } from '../hooks/useScreenReady';
import { resolveStartIndex } from '../lib/smartStart';
import { useLongPress } from '../hooks/useLongPress';
import { useLightLevel, slowFactor } from '../lib/lightMode';
import useScreenActive from '../hooks/useScreenActive';
import { useCooldown } from '../hooks/useCooldown';
import { usePremium } from '../hooks/usePremium';

import {
  D,
  easeImpact,
  easeInOut,
  popIn,
  popOut,
  slideInY,
  slideOutY,
  springBouncy,
  springSheet,
} from '../lib/animations';
import { SOFT_EDGE } from '../lib/softEdge';
import SoftScrollView from '../components/common/SoftScroll';

// Dimensions.get n'est lu qu'une fois, comme valeur de depart pour rootW/rootH
// ci-dessous : la source de verite reactive est l'onLayout de la racine (Q9).
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

// Badge streak (F) — à partir de ce nombre de lancements sur 7 jours
// glissants, la carte affiche une flamme + compteur. Voir lib/history.js.
const STREAK_THRESHOLD = 3;

// Appui long sur le cercle central — ouvre le panneau stats/badges (T).
const STATS_HOLD_MS = 1500;

// Statut de quota d'un compte Premium : toujours le MÊME objet (voir
// getCooldownStatus), pour ne pas défaire la mémoïsation des cartes.
const PREMIUM_COOLDOWN_STATUS = Object.freeze({
  limited: false,
  isLocked: false,
  remaining: Infinity,
  uses: 0,
  quota: Infinity,
  lockedUntil: null,
});

// (V) Largeur minimale d'un chip de réglage (label + valeur) pour rester
// lisible en row. En dessous, statsRow bascule en liste verticale — voir
// TimerCard.
const MIN_STAT_CHIP_W = 92;
const HOLD_RING_RADIUS = 156;
const HOLD_RING_STROKE = 4;
const HOLD_RING_CIRCUMFERENCE = 2 * Math.PI * HOLD_RING_RADIUS;

// Hoisté hors du composant : identité stable, évite de faire recalculer
// keyExtractor par le FlatList à chaque render de Home. getItemLayout dépend
// de rootW (largeur réellement mesurée) donc reste dans le composant (Q9).
const keyExtractor = (item) => item.id;

// Délai avant de proposer une surcharge progressive, compté à partir de la
// fin du splash : laisser l'accueil se poser, plutôt qu'une feuille qui saute
// dessus dès l'ouverture.
const PROGRESSION_DELAY_MS = 1500;
// Une seule proposition par lancement, même si l'accueil est remonté après
// une séance : revenir de /end-session ne doit pas rejouer le conseil.
let progressionCheckedThisLaunch = false;
// Dernier jour (toDateString) où le bilan de saison a été cherché ; null tant que
// la file du lancement n'est pas passée.
let seasonCheckedDay = null;

/**
 * Accueil — enveloppe de chargement + démarrage intelligent.
 *
 * À l'ouverture on se place sur le timer le PLUS UTILISÉ (celui qui a le plus de
 * flammes, lib/smartStart.js) au lieu de toujours tomber sur le premier. Il faut
 * donc connaître l'historique AVANT de monter le carrousel : `initialScrollIndex`
 * ne vaut qu'au montage, le changer après ferait voir le premier timer puis un
 * saut. Pendant cette lecture (quelques millisecondes), un squelette neutre
 * remplace l'ancien écran noir ; il s'efface en fondu quand l'accueil est monté
 * dessous (hooks/useScreenReady.js). Le montage lourd des cartes (60 graduations
 * SVG chacune) se fait derrière lui, pendant que le squelette continue de
 * respirer sur le fil d'interface — plus de micro-gel visible.
 *
 * Au retour d'une séance (`lastTimerId`), on n'attend pas l'historique : on
 * retrouve le timer qu'on vient de quitter, sans squelette ni délai.
 */
export default function Home() {
  const { timers, hydrated } = useTimers();
  const { heatMap, statsMap, loaded: heatLoaded } = useTimerHeat();
  const { lastTimerId } = useLocalSearchParams();
  const { ready, skeletonGone, wipe } = useScreenReady({
    dataReady: hydrated && (!!lastTimerId || heatLoaded),
    waitForInteractions: false,
    // Retour d'une séance : tout est déjà en mémoire, mais monter l'accueil d'un coup dans la
    // transition faisait un micro-gel sans rien à voir. On montre d'abord le squelette du
    // démarrage (peint avant le montage), l'accueil se monte derrière lui puis le squelette fond.
    paintFirst: !!lastTimerId,
  });

  // Figé une fois pour toutes à la première fois qu'on est prêt : relire
  // l'historique à chaque retour de focus ne doit jamais ramener l'écran sur un
  // autre timer sous les doigts de l'utilisateur.
  const startIndexRef = useRef(null);
  if (ready && startIndexRef.current === null) {
    startIndexRef.current = resolveStartIndex(
      timers.map((tt) => tt.id),
      { lastTimerId, heatMap, totalsMap: statsMap }
    );
  }

  // Fin de l'intro de démarrage : le vrai écran apparaît avec un petit zoom (lib/introReveal.js).
  // La valeur vaut 1 en temps normal (aucun effet) ; l'intro la fait passer de 0 à 1 une fois les
  // éléments disparus et le vide installé.
  const revealStyle = useIntroReveal();

  return (
    <Animated.View style={[styles.root, revealStyle]}>
      {ready && (
        <HomeScreen initialIndex={startIndexRef.current ?? 0} heatMap={heatMap} statsMap={statsMap} skeletonGone={skeletonGone} />
      )}
      {!skeletonGone && (
        <SkeletonLayer wipe={wipe} style={StyleSheet.absoluteFill}>
          <HomeSkeleton />
        </SkeletonLayer>
      )}
    </Animated.View>
  );
}

// Durée de la révélation du chrome une fois la page posée (voir HomeScreen).
const REVEAL_MS = 950;

// Style d'un élément du chrome : opacité = (creux guidé par le doigt) ×
// (révélation dans le temps, fenêtre [start, end] de 0 à 1, sortie douce).
// `rise` = petit glissement vertical, `shrink` = départ légèrement rétréci.
function useChromeReveal(scrollX, pageW, appear, start, end, rise, shrink) {
  return useAnimatedStyle(() => {
    const p = scrollX.value / pageW.value;
    const d = Math.abs(p - Math.round(p));
    const x = Math.min(1, Math.max(0, (0.34 - d) / 0.2));
    const gate = x * x * (3 - 2 * x);
    const a = Math.min(1, Math.max(0, (appear.value - start) / (end - start)));
    const e = 1 - (1 - a) * (1 - a) * (1 - a);
    if (rise === 0 && shrink === 0) return { opacity: gate * e };
    return {
      opacity: gate * e,
      transform: [{ translateY: (1 - e) * rise }, { scale: 1 - (1 - e) * shrink }],
    };
  });
}

function HomeScreen({ initialIndex, heatMap, statsMap, skeletonGone }) {
  useSeasonIcon(); // icône du lanceur selon la saison (hooks/useSeasonIcon.js)
  // L'accueil est monté, mesuré et posé : l'intro de démarrage peut se refermer sur un écran déjà
  // prêt (lib/appReady.js). Après les interactions et une image, pas au premier rendu.
  useEffect(() => {
    let raf = null;
    const task = InteractionManager.runAfterInteractions(() => {
      raf = requestAnimationFrame(() => markAppReady());
    });
    return () => {
      task.cancel?.();
      if (raf != null) cancelAnimationFrame(raf);
    };
  }, []);
  // Taille reelle de la racine : SCREEN_W/H (Dimensions window) ne correspond
  // pas forcement a la zone qu'occupe l'app (barres systeme, overlay Expo Go,
  // fenetre redimensionnee en split-screen/tablette pliable...). onLayout se
  // redeclenche a chaque resize, donc rootW/rootH restent justes en continu.
  const [rootH, setRootH] = useState(SCREEN_H);
  const [rootW, setRootW] = useState(SCREEN_W);
  // Pendant qu'on tire sur le bord de la fenêtre (flottante, écran partagé), onLayout arrive à
  // chaque pas et chacun refaisait tout l'accueil (5 cartes) : on ne l'applique qu'au plus toutes
  // les 100 ms. La 1ʳᵉ mesure et la dernière taille passent toujours (lib/throttleLatest.js).
  const rootLayoutThrottleRef = useRef(null);
  if (!rootLayoutThrottleRef.current) {
    rootLayoutThrottleRef.current = createLatestThrottle(({ w, h }) => {
      setRootH((prev) => (prev === h ? prev : h));
      setRootW((prev) => (prev === w ? prev : w));
    }, RESIZE_THROTTLE_MS);
  }
  useEffect(() => () => rootLayoutThrottleRef.current.cancel(), []);
  const router = useRouter();
  const haptic = useHaptic();
  const flatListRef = useRef(null);
  const blurTargetRef = useRef(null);
  const ctaRef = useRef(null);
  const [ctaRect, setCtaRect] = useState(null);
  // L'anneau de la carte active, mesuré au tap : point de départ de l'anneau qui voyage jusqu'au
  // décompte (components/common/LaunchTransition.js).
  const ringRef = useRef(null);
  const [ringRect, setRingRect] = useState(null);
  // Rangée de réglages de la carte active : zone éclairée par les bulles du tour guidé.
  const statsRef = useRef(null);
  // Bouton Profil du haut : zone éclairée par la 2ᵉ bulle de l'astuce du maintien.
  const profileRef = useRef(null);
  const { timers, updateStat, hydrated } = useTimers();
  const { settings, update: updateSetting } = useSettings();
  // Réglages À JOUR pour la file de démarrage (son effet ne dépend que de `hydrated` : sans ce
  // ref, il lirait les réglages du rendu où il a démarré, peut-être avant leur chargement).
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const { getStatus: getCooldownStatusRaw } = useCooldown();
  const { isPremium } = usePremium();
  // Premium débloque tout, sans jamais toucher au calcul de quota/lockout
  // lui-même (lib/cooldown.js reste ignorant de Premium) — le bypass se fait
  // uniquement ici, au point d'usage.
  const getCooldownStatus = useCallback(
    (timerId) => {
      // Constante partagée : un objet neuf à chaque appel annulait la mémoïsation
      // des cartes (elles se redessinaient toutes au moindre changement).
      if (isPremium) return PREMIUM_COOLDOWN_STATUS;
      return getCooldownStatusRaw(timerId);
    },
    [isPremium, getCooldownStatusRaw]
  );
  // activeIndex = page « visible » : bascule dès la mi-course du glissement
  // (fond, bouton Lancer, points et couleurs suivent ensemble). settledIndex =
  // page posée : ne change qu'à la fin du geste, il sert aux cartes (anneau
  // qui respire…) pour ne pas les re-rendre en plein milieu du doigt.
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [settledIndex, setSettledIndex] = useState(initialIndex);
  // Position horizontale du carrousel, lue sur le fil d'interface : sert à
  // piloter le fond (ScrollInkBackground) sans passer par le JavaScript.
  const scrollX = useSharedValue(initialIndex * SCREEN_W);
  // Largeur d'une page, côté fil d'interface (déclarée avant le gestionnaire de
  // défilement, qui la lit pour calculer le vent de l'ambiance).
  const pageW = useSharedValue(rootW || 1);
  // Vent de l'ambiance de saison : tant que 0, rien n'est écrit. Allumé 800 ms après
  // le montage (voir plus bas) pour ignorer le saut de positionnement du carrousel.
  const windOn = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      const x = e.contentOffset.x;
      scrollX.value = x;
      if (windOn.value === 1) {
        // Écart du carrousel par rapport à la page la plus proche, en dp : positif quand
        // le contenu part vers la droite (le doigt tire vers la droite). Retombe tout seul
        // à 0 quand le carrousel se pose, puisque l'écart est alors nul.
        const w = pageW.value;
        const dx = -(x - Math.round(x / w) * w);
        ambianceWind.value = Math.max(-AMBIANCE_WIND_MAX, Math.min(AMBIANCE_WIND_MAX, dx));
      }
    },
  });
  // « Chrome » = tout ce qui dépend du timer affiché (étiquette du haut,
  // points, bouton Lancer, braises). DISPARITION : guidée par le doigt, il
  // s'éteint quand on s'éloigne d'une page (c'est là que son contenu change).
  // RÉAPPARITION : une vraie animation dans le temps, lancée seulement quand
  // la page est posée, élément par élément (le haut, puis les points, puis le
  // gros bouton en dernier, plus lentement). Un glissé rapide ne le rallume
  // donc jamais à moitié : il attend l'arrêt, puis revient calmement.
  const appear = useSharedValue(1);
  const appearing = useSharedValue(0);
  useAnimatedReaction(
    () => {
      const p = scrollX.value / pageW.value;
      return Math.abs(p - Math.round(p));
    },
    (d) => {
      if (d >= 0.34) {
        // Zone cachée : on remet la révélation à zéro (invisible à cet instant).
        if (appear.value !== 0 || appearing.value !== 0) {
          cancelAnimation(appear);
          appear.value = 0;
          appearing.value = 0;
        }
      } else if (d < 0.01 && appear.value < 1 && appearing.value === 0) {
        appearing.value = 1;
        appear.value = withDelay(
          180,
          withTiming(1, { duration: REVEAL_MS, easing: Easing.linear })
        );
      }
    }
  );
  const topReveal = useChromeReveal(scrollX, pageW, appear, 0, 0.55, -6, 0, 1);
  const dotsReveal = useChromeReveal(scrollX, pageW, appear, 0.12, 0.62, 8, 0, 1);
  const ctaReveal = useChromeReveal(scrollX, pageW, appear, 0.32, 1, 16, 0.06, 1);
  const hintReveal = useChromeReveal(scrollX, pageW, appear, 0.55, 1, 0, 0, 1);
  const emberReveal = useChromeReveal(scrollX, pageW, appear, 0.3, 1, 0, 0, 0);
  // Retour sur l'accueil (depuis le Menu, le Profil…) : le timer et les commandes arrivent en douceur au lieu de
  // surgir. L'accueil reste monté dessous : on le remet à zéro une fois caché, et il rejoue au retour.
  const still = useStill();
  const arrive = useSharedValue(1);
  const leftHome = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (leftHome.current) {
        leftHome.current = false;
        const c = MOTION.enter;
        arrive.value = 0;
        arrive.value = withDelay(c.base, withTiming(1, { duration: c.duration, easing: easeCalm }));
        appear.value = 0;
        appear.value = withDelay(c.base, withTiming(1, { duration: REVEAL_MS, easing: Easing.linear }));
        appearing.value = 1;
      }
      return () => {
        if (still) return;
        leftHome.current = true;
        // Après le fondu de l'écran qui s'ouvre par-dessus : rien ne disparaît sous les yeux.
        const hide = () => withDelay(400, withTiming(0, { duration: 0 }));
        arrive.value = hide();
        appear.value = hide();
        appearing.value = 1;
      };
    }, [still])
  );
  const arriveStyle = useAnimatedStyle(() => {
    const c = MOTION.enter;
    return {
      opacity: arrive.value,
      transform: [{ translateY: (1 - arrive.value) * c.rise }, { scale: c.scaleFrom + (1 - c.scaleFrom) * arrive.value }],
    };
  });
  // Accueil épuré au fil du temps (lib/homeHintsShape.js) : les textes d'aide (étiquette du haut,
  // phrase du mode, « Glisse ou tape ») puis les points s'effacent chez un habitué. Fondu doux,
  // la place reste réservée : l'anneau et le bouton ne bougent jamais.
  const homeHints = useHomeHints(settledIndex);
  const hintsFade = useSharedValue(0);
  const dotsFade = useSharedValue(0);
  useEffect(() => {
    hintsFade.value = withTiming(homeHints.hints ? 1 : 0, { duration: 700, easing: Easing.out(Easing.cubic) });
    dotsFade.value = withTiming(homeHints.dots ? 1 : 0, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [homeHints.hints, homeHints.dots]);
  // Place de l'épingle (pastille du bloc emporté) : espace libre entre le bas de l'anneau et le haut des
  // cases Repos / Tours, mesuré en vrai (il change quand les aides s'effacent et que l'anneau grandit).
  // On re-mesure jusqu'à ce que ça ne bouge plus (au plus ~3 s) ; rien n'est publié si une des deux zones
  // n'est pas à l'écran, et la pastille retombe alors sur sa place de secours.
  useEffect(() => {
    let cancelled = false;
    const read = (ref) =>
      new Promise((resolve) => {
        const node = ref.current;
        if (!node?.measureInWindow) return resolve(null);
        node.measureInWindow((x, y, w, h) => resolve(w > 0 && h > 0 ? { y, h } : null));
      });
    (async () => {
      // 16 relevés sur ~2,4 s : le fondu des aides dure 0,75 s, puis l'anneau grandit.
      for (let i = 0; i < 16 && !cancelled; i += 1) {
        await new Promise((r) => setTimeout(r, 150));
        const [ring, stats] = await Promise.all([read(ringRef), read(statsRef)]);
        if (cancelled) return;
        if (!ring || !stats) {
          setHomePillGap(null);
          return;
        }
        const cur = { top: ring.y + ring.h, bottom: stats.y };
        setHomePillGap(cur);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [settledIndex, homeHints.hints, homeHints.dots, rootW, rootH]);
  // En quittant l'accueil, on oublie la mesure (elle ne vaut plus rien ailleurs).
  useEffect(() => () => setHomePillGap(null), []);
  const hintsStyle = useAnimatedStyle(() => ({ opacity: hintsFade.value }));
  const dotsStyle = useAnimatedStyle(() => ({ opacity: dotsFade.value }));
  const [picker, setPicker] = useState(null);
  const [statsOpen, setStatsOpen] = useState(false);
  // Aperçu rapide des 5 formats (components/common/ModePickerSheet.js) —
  // ouvert en tapant les points de pagination, qui ne sautent plus
  // directement (demande utilisateur, v14.15.0).
  const [modePickerOpen, setModePickerOpen] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  // Au lancement, tout le contenu de l'accueil (barres, carte) s'efface en fondu pendant que la
  // transition (LaunchTransition) prend la place sur le fond, qui lui reste en place : l'ambiance
  // continue de flotter derrière, et rien ne disparaît d'un coup.
  const contentFade = useSharedValue(1);
  const contentFadeStyle = useAnimatedStyle(() => ({ opacity: contentFade.value }));
  // Retour Android pendant la transition de lancement : on ANNULE le lancement (rien n'est consommé,
  // le quota ne l'est qu'après 40 s de chrono) au lieu de quitter l'accueil — c'était une cause du
  // « parfois je me retrouve dans le Profil » : le retour remontait la pile.
  useEffect(() => {
    if (!isLaunching) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      haptic.warning();
      setIsLaunching(false);
      contentFade.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) });
      return true;
    });
    return () => sub.remove();
  }, [isLaunching, haptic]);
  // La pastille du bloc emporté s'efface d'un coup dès qu'on lance (demande du 14/12/2026) ; elle revient en
  // fondu quand la séance est lancée, après le décompte.
  // Même chose tant qu'une feuille de l'accueil est ouverte (temps, trophées d'un mode, choix du mode, roue) et tant que le squelette de l'accueil est là :
  // la pastille ne reste pas par-dessus (demande du 14/12/2026).
  const carriedHidden = isLaunching || statsOpen || modePickerOpen || !!picker || !skeletonGone;
  useEffect(() => {
    setCarriedLaunching(carriedHidden);
    return () => setCarriedLaunching(false);
  }, [carriedHidden]);
  const [progression, setProgression] = useState(null);
  // Popup de découverte du coach vocal (lib/coachNudge.js) — proposée tant
  // que settings.voiceCoach est faux, avec un délai de 7 jours entre deux
  // propositions et un dismiss permanent séparé.
  const [showCoachNudge, setShowCoachNudge] = useState(false);
  // Alerte unique « ambiance de saison » (lib/seasonNudge.js) : conseille de la
  // désactiver sur un téléphone moins puissant.
  const [showSeasonNudge, setShowSeasonNudge] = useState(false);
  // Proposition annuelle « les fêtes, chacun à sa façon » (lib/feastNudgeShape.js) : l'id de la
  // fête du moment (Halloween, Noël, Saint-Valentin) quand elle est ouverte, sinon null.
  const [feastNudge, setFeastNudge] = useState(null);
  // Question « Femme ou homme ? » (lib/bodyGenderShape.js) : tant que rien n'est choisi, une fois par mois.
  const [showGenderNudge, setShowGenderNudge] = useState(false);
  // Proposition « Essaie les jeux » (lib/gamesNudge.js) : dernière de la file de démarrage.
  const [showGamesNudge, setShowGamesNudge] = useState(false);
  // Lu par handleScrollBeginDrag (callback stable, sans dépendance) pour
  // savoir si un swipe doit interrompre la popup — jamais lu par un render.
  const showCoachNudgeRef = useRef(false);
  useEffect(() => {
    showCoachNudgeRef.current = showCoachNudge;
  }, [showCoachNudge]);
  // Pop-up qui PROPOSE le tutoriel (lib/tutorial.js) — jamais imposé, voir
  // components/common/TutorialInviteSheet.js. Première de la file de démarrage.
  const [showTutorialInvite, setShowTutorialInvite] = useState(false);

  // Tour guidé niveau 1 : trois bulles posées sur CET écran (choisir un mode,
  // régler, lancer), sans rien lancer. 'off' | 'wait' (on laisse les animations
  // d'entrée finir) | 'on'. Déclenché par « C'est parti » du pop-up ci-dessus ou
  // par le paramètre `tour=1` (Paramètres › Revoir le tutoriel, via /tutorial).
  const { tour: tourParam, preview: previewParam, from: fromParam } = useLocalSearchParams();
  // Tutoriel ou aperçu lancé depuis Paramètres : à la fin, on y retourne (lib/navigation.js).
  const tourFromSettings = tourParam === '1' && fromParam === 'settings';
  const [tourPhase, setTourPhase] = useState(tourParam === '1' ? 'wait' : 'off');
  // Quelle visite en bulles : 'intro' = le tutoriel de démarrage, 'hold' = l'astuce du maintien
  // (lib/holdTipShape.js : maintenir le cercle d'un chrono pour voir ses trophées).
  const [tourKind, setTourKind] = useState('intro');
  // Vrai quand une proposition est ouverte en APERÇU depuis les Paramètres (`preview=…`) : rien
  // n'est alors enregistré comme « vu », elle pourra encore venir pour de vrai.
  const previewRef = useRef(false);
  useEffect(() => {
    if (tourParam === '1') setTourPhase((p) => (p === 'off' ? 'wait' : p));
  }, [tourParam]);
  useEffect(() => {
    if (tourPhase !== 'wait' || !hydrated) return undefined;
    const timer = setTimeout(() => setTourPhase('on'), 1300);
    return () => clearTimeout(timer);
  }, [tourPhase, hydrated]);
  // Aperçus à la demande, ouverts depuis Paramètres › À propos › Tutoriel (`preview=games|hold`) :
  // la personne relance elle-même une proposition ou une astuce, sans rien enregistrer.
  useEffect(() => {
    if (!hydrated || !previewParam) return undefined;
    const timer = setTimeout(() => {
      previewRef.current = true;
      if (previewParam === 'games') {
        setShowGamesNudge(true);
      } else if (previewParam === 'feast') {
        // Aperçu (outil de test de la feuille d'ambiance, en développement) : la fête du jour,
        // sinon Noël.
        const today = ambianceIdFor('auto', new Date());
        setFeastNudge(isFeast(today) ? today : 'christmas');
      } else if (previewParam === 'hold') {
        setTourKind('hold');
        setTourPhase('wait');
      }
      router.setParams({ preview: undefined });
    }, 700);
    return () => clearTimeout(timer);
  }, [previewParam, hydrated, router]);

  // Séance interrompue au dernier lancement (batterie vide, plantage) :
  // récupérée depuis le brouillon (lib/sessionDraft.js), annoncée UNE seule fois
  // (takeRecoveredNotice vide l'annonce dès qu'elle est prise : avant, la promesse
  // mémorisée rendait la même séance à chaque retour à l'accueil, donc le message
  // revenait après chaque séance).
  const [recoveredSession, setRecoveredSession] = useState(null);
  useEffect(() => {
    let cancelled = false;
    let hideTimer = null;
    ensureSessionRecovered().then(() => {
      if (cancelled) return; // l'annonce reste pour la prochaine ouverture de l'accueil
      const entry = takeRecoveredNotice();
      if (!entry) return;
      setRecoveredSession(entry);
      // Assez long pour passer le splash éventuel (il recouvre l'accueil).
      hideTimer = setTimeout(() => setRecoveredSession(null), 8000);
    });
    return () => {
      cancelled = true;
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, []);
  // Page "chrono fiable" avant le 3-2-1 (lib/permissionPrimer.js, moment
  // 'firstSession'). Calculée d'avance pour ne pas retarder le tap Lancer.
  const [primerLaunch, setPrimerLaunch] = useState(null);
  const primerDueRef = useRef(false);
  const activeIndexRef = useRef(initialIndex);

  const active = timers[activeIndex];
  // Le rideau entre les pages prend la couleur du mode affiché quand on revient ici (lib/pageCurtain.js).
  useEffect(() => {
    setCurtainAccent('/home', active.color);
  }, [active.color]);
  const activeHeat = heatMap[active.id] || 0;
  // Mode allégé (lib/lightMode.js) : braises (décor) ralenties au niveau 1, coupées au
  // niveau 2 (téléphone chaud ou batterie à 20 % ou moins). Les flammes de série restent.
  const lightLevel = useLightLevel();
  const t = getTokens(active.textMode);
  const activeCooldown = getCooldownStatus(active.id);
  // TopBar/BottomBar doivent s'effacer aussi bien pendant le morph de
  // lancement que pendant que le panneau stats/badges est ouvert — sinon le
  // CTA "Lancer X" de la BottomBar reste visible en double sous le panneau.
  const hideChrome = isLaunching || statsOpen;

  // Miroir synchrone des overlays de l'accueil, lu au moment où le délai de
  // la suggestion expire : le callback du setTimeout verrait des états figés
  // à la création de l'effet. Si quelque chose est déjà ouvert (ou qu'une
  // séance part), on laisse tomber pour ce lancement plutôt que d'empiler
  // deux feuilles — ou pire, d'en ouvrir une derrière /countdown, dont le
  // BackHandler capturerait alors le retour Android pendant le chrono.
  const [badgeQueue, setBadgeQueue] = useState([]);
  // Total figé au remplissage : sans lui, « 1 / 3 » deviendrait « 1 / 2 » puis
  // « 1 / 1 » au fil des fermetures au lieu d'avancer.
  const badgeTotalRef = useRef(0);
  const closeBadge = useCallback(async () => {
    const current = badgeQueue[0];
    if (current) await markBadgeSeen(current.timerId, current.tier);
    setBadgeQueue((q) => q.slice(1));
  }, [badgeQueue]);

  const overlayBusyRef = useRef(false);
  overlayBusyRef.current =
    isLaunching || statsOpen || !!picker || badgeQueue.length > 0 || !!primerLaunch ||
    showCoachNudge || showSeasonNudge || !!feastNudge || showGenderNudge || showGamesNudge || showTutorialInvite ||
    modePickerOpen || tourPhase !== 'off';

  // Compte cette ouverture de l'app pour la proposition des jeux (une fois par démarrage).
  useEffect(() => {
    noteGamesNudgeLaunch();
  }, []);

  useEffect(() => {
    shouldShowPermissionPrimer('firstSession').then((due) => {
      primerDueRef.current = due;
    });
  }, []);

  // Invitation au tutoriel : vérifiée à CHAQUE arrivée sur l'accueil (pas
  // seulement au premier lancement de l'app, comme la file ci-dessous) — après
  // un reset complet l'app ne redémarre pas, et un drapeau « une fois par
  // lancement » empêcherait l'invitation de revenir. Les garde-fous
  // (nouvel utilisateur, 2 fois max, 24 h entre deux) sont dans
  // shouldInviteTutorial, donc la revérifier est sans risque.
  useEffect(() => {
    if (!hydrated) return undefined;
    let cancelled = false;
    let timer = null;
    const unsubscribe = onSplashCleared(() => {
      timer = setTimeout(async () => {
        if (cancelled || overlayBusyRef.current) return;
        await waitForUpdateGateSettled();
        if (cancelled || overlayBusyRef.current) return;
        await whenCalmAsync(); // 14/12 : relire l'historique seulement quand l'accueil est posé
        if (cancelled || overlayBusyRef.current) return;
        await ensureSessionRecovered(); // une séance interrompue compte dans l'historique lu ici
        const totalRuns = Object.values(countSessionsByTimer(await loadHistory())).reduce((a, b) => a + b, 0);
        const tutorialState = await loadTutorialState();
        if (cancelled || overlayBusyRef.current) return;
        if (shouldInviteTutorial({ state: tutorialState, totalRuns })) {
          markTutorialInviteShown();
          setShowTutorialInvite(true);
        }
      }, PROGRESSION_DELAY_MS);
    });
    return () => {
      cancelled = true;
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated || progressionCheckedThisLaunch) return;
    let cancelled = false;
    let timer = null;
    const unsubscribe = onSplashCleared(() => {
      timer = setTimeout(async () => {
        if (cancelled || progressionCheckedThisLaunch) return;
        progressionCheckedThisLaunch = true;
        seasonCheckedDay = new Date().toDateString();
        if (overlayBusyRef.current) return;

        // "Quoi de neuf" (UpdateGate, monté dans _layout.js) passe TOUJOURS
        // avant un trophée, jamais l'inverse, jamais les deux en même temps —
        // demande explicite de l'utilisateur après avoir vu les deux feuilles
        // se chevaucher (chacune a son propre BackHandler). Le signal ne se
        // lève qu'à la fermeture réelle de cette feuille, ou tout de suite
        // s'il n'y avait rien à montrer (lib/updateGateSignal.js).
        await waitForUpdateGateSettled();
        if (cancelled || overlayBusyRef.current) return;

        // Rattrapage des trophées non vus (lib/badgeCelebration.js) : ils
        // passent AVANT le conseil de surcharge. Une médaille est un moment
        // gratifiant, le conseil de charge peut attendre le lancement
        // suivant — et surtout on n'empile jamais deux feuilles.
        // Une séance interrompue (batterie vide, plantage) est d'abord
        // récupérée : elle compte pour les trophées comme n'importe quelle autre.
        // 14/12 : tout ce qui relit l'historique (récupération, comptage, trophées) attend que
        // l'accueil soit posé, pour ne pas tomber pendant la transition qui vient de l'écran de fin.
        await whenCalmAsync();
        if (cancelled || overlayBusyRef.current) return;
        await ensureSessionRecovered();
        const countsByTimer = countSessionsByTimer(await loadHistory());
        const totalRuns = Object.values(countsByTimer).reduce((a, b) => a + b, 0);

        const fresh = await pendingBadges(countsByTimer);
        if (cancelled || overlayBusyRef.current) return;
        if (fresh.length) {
          badgeTotalRef.current = fresh.length;
          setBadgeQueue(fresh);
          return;
        }

        // Bilan de saison (lib/seasonRecap.js) : la saison qui vient de finir,
        // une seule fois (lib/seasonRecapState.js), après les trophées. C'est un
        // écran à part entière : on y va, rien d'autre ne passe derrière.
        const seasonKey = pendingSeasonKey(await loadHistory(), await loadSeenSeasons());
        if (cancelled || overlayBusyRef.current) return;
        if (seasonKey) {
          router.push({ pathname: '/season-recap', params: { key: seasonKey } });
          return;
        }

        // Fêtes et croyances (lib/feastNudgeShape.js) : pendant Halloween, Noël ou la
        // Saint-Valentin, une fois par an, proposer de ne garder que les saisons. Haut dans la
        // file (demande de l'utilisateur : « hyper important ») et liée au décor visible MAINTENANT.
        const feastMode = normalizeAmbianceMode(settingsRef.current.ambianceMode);
        const feastId = ambianceIdFor(feastMode, new Date());
        const feastState = await loadFeastNudgeState();
        if (cancelled || overlayBusyRef.current) return;
        if (shouldShowFeastNudge({ lastAt: feastState.lastAt, ambianceMode: feastMode, ambianceId: feastId })) {
          setFeastNudge(feastId);
          return;
        }

        // Femme ou homme : une première fois pour les personnes déjà installées, puis une fois par
        // mois tant que rien n'est choisi. Une nouvelle personne l'a vue dans l'onboarding.
        const bodyGender = await loadBodyGender();
        if (cancelled || overlayBusyRef.current) return;
        if (shouldAskBodyGender({ state: bodyGender })) {
          setShowGenderNudge(true);
          return;
        }

        const [archives, premium] = await Promise.all([loadArchives(), loadIsPremium()]);
        if (cancelled || overlayBusyRef.current) return;
        // Le conseil de charge s'appuie sur le planning, réservé à Premium : sans
        // lui il enverrait vers une page verrouillée.
        // Règle et journal des charges : lib/loadAdviceShape.js, lib/loadJournal.js.
        // Une seule fenêtre avec TOUS les exercices prêts à monter, une fois par semaine au plus.
        const found = premium ? (await findProgressionAdvice({ archives })).all : [];
        if (cancelled || overlayBusyRef.current) return;
        if (found.length) {
          setProgression(found);
          return;
        }

        // Alerte « ambiance de saison » : une seule fois, avant la découverte du
        // coach. Elle ne passe jamais si une autre feuille vient de s'ouvrir.
        const seasonSeen = await loadSeasonNudgeSeen();
        if (cancelled || overlayBusyRef.current) return;
        if (shouldShowSeasonNudge({ seen: seasonSeen, ambianceMode: settings.ambianceMode })) {
          setShowSeasonNudge(true);
          return;
        }

        // Coach vocal — dernier de la file, le moins urgent (simple
        // découverte de fonctionnalité). Le délai (splash + PROGRESSION_DELAY_MS)
        // laisse largement le temps à SettingsContext de s'hydrater depuis
        // AsyncStorage (une lecture, lancée dès le montage), donc
        // settings.voiceCoach est fiable ici sans garde supplémentaire.
        // `totalRuns` (COACH_NUDGE_MIN_RUNS dans lib/coachNudge.js) évite de
        // la proposer dès le tout premier lancement, déjà chargé en popups.
        const coachSeen = await loadCoachNudgeState();
        if (cancelled || overlayBusyRef.current) return;
        if (shouldShowCoachNudge({ seen: coachSeen, voiceCoachEnabled: settings.voiceCoach, totalRuns })) {
          setShowCoachNudge(true);
          return;
        }

        // Jeux — tout dernier de la file : 5ᵉ ouverture pour une nouvelle personne, à partir du
        // 15/11/2026 pour les testeurs déjà installés (règle dans lib/gamesNudgeShape.js). Jamais
        // pour quelqu'un qui a déjà joué à un jeu.
        const gamesState = await noteGamesNudgeLaunch();
        const history = await loadHistory();
        const gamesPlayed = history.some(isGameSession);
        if (cancelled || overlayBusyRef.current) return;
        if (shouldShowGamesNudge({ state: gamesState, gamesPlayed })) {
          setShowGamesNudge(true);
          return;
        }

        // Astuce du maintien — après les jeux, donc à la première ouverture libre une fois les 3
        // séances faites (règle dans lib/holdTipShape.js). Séances de chrono seulement : les
        // parties de jeu et les séances annulées ne comptent pas.
        const holdState = await loadHoldTip();
        const sessionsDone = history.filter((s) => s?.timerId && !s.pendingDelete && !isGameSession(s)).length;
        if (cancelled || overlayBusyRef.current) return;
        if (shouldShowHoldTip({ state: holdState, sessions: sessionsDone, newUser: gamesState.newUser })) {
          setTourKind('hold');
          setTourPhase('wait');
        }
      }, PROGRESSION_DELAY_MS);
    });
    return () => {
      cancelled = true;
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [hydrated]);

  // Bilan de saison au RETOUR dans une app restée ouverte : la file ci-dessus ne
  // passe qu'au lancement, une saison finie entre-temps attendrait sinon le prochain
  // redémarrage. Seulement un autre jour que la dernière recherche, et seulement
  // quand l'accueil est à l'écran (jamais par-dessus un chrono).
  useFocusEffect(
    useCallback(() => {
      if (!hydrated) return undefined;
      let cancelled = false;
      const check = async () => {
        const today = new Date().toDateString();
        if (!seasonCheckedDay || seasonCheckedDay === today) return;
        await waitForUpdateGateSettled();
        if (cancelled || overlayBusyRef.current) return;
        const key = pendingSeasonKey(await loadHistory(), await loadSeenSeasons());
        // Revérifié après l'attente : le focus et le retour au premier plan peuvent
        // lancer deux recherches en même temps, une seule doit ouvrir l'écran.
        if (cancelled || overlayBusyRef.current || seasonCheckedDay === today) return;
        seasonCheckedDay = today;
        if (key) router.push({ pathname: '/season-recap', params: { key } });
      };
      check();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') check();
      });
      return () => {
        cancelled = true;
        sub.remove();
      };
    }, [hydrated, router])
  );

  // Charges choisies dans la fenêtre « Et si tu montais un peu ? » : notées tout de suite dans le
  // Planning (la fenêtre le confirme). La pause de 7 jours commence là aussi : une app fermée sur la
  // confirmation ne doit pas reproposer le reste au prochain lancement.
  const handleProgressionApply = useCallback((choices) => {
    applyLoadChoices(choices);
    pauseProgression();
    // Trophée « Surcharge acceptée » : on a suivi le conseil (annoncé à la fermeture de la fenêtre).
    if (choices.some((c) => c.to > c.from)) recordTrophyFlag('overload');
  }, []);

  // « Pas maintenant », voile ou retour Android : plus aucune proposition pendant 7 jours, nulle part.
  const handleProgressionClose = useCallback((applied) => {
    setProgression(null);
    if (applied) announceTrophies('any');
    else pauseProgression();
  }, []);

  // Fin de l'animation de fermeture du pop-up du tutoriel (voir
  // TutorialInviteSheet) : « C'est parti » lance le tour (replace, comme le
  // lancement d'un chrono : l'accueil n'a pas à rester dans la pile),
  // « ne plus me le proposer » clôt la proposition pour de bon, tout autre
  // chemin (Plus tard, voile, retour Android) laisse la relance de 24 h.
  const handleTutorialInviteClose = useCallback((choice) => {
    setShowTutorialInvite(false);
    if (choice === 'never') {
      markTutorialOutcome('declined');
    } else if (choice === 'accept') {
      // Les bulles se jouent ici, sur l'accueil : pas de changement d'écran.
      setTourPhase('wait');
    }
  }, []);

  // Bulle « Choisis ton mode » : pendant qu'on la lit, le carrousel défile tout seul
  // d'un mode à l'autre (vers la droite jusqu'au bout, puis vers la gauche…), sous
  // le rond éclairé. Au départ de la bulle il revient EXACTEMENT au mode de départ.
  // Le défilement natif d'un scrollToIndex dure à peine un quart de seconde : trop
  // vif pour une démonstration. On pilote donc le glissement nous-mêmes (une position
  // par image, courbe douce) : une seconde et demie par mode, avec une vraie pause.
  // Comme un saut des points de pagination (handleDotPress), mais SANS vibration :
  // hapticIndexRef est mis à jour en silence.
  const TOUR_SWAP_MS = 1400; // un glissement de mode à mode
  const TOUR_BACK_MS = 1000; // le retour au mode de départ
  const TOUR_PERIOD_MS = 3200; // glissement + pause avant le suivant
  const tourCycleRef = useRef({ first: null, timer: null, moved: false, start: 0, cur: 0, dir: 1 });
  const tourFrameRef = useRef(null);
  const tourGoTo = useCallback((index, duration) => {
    if (tourFrameRef.current != null) cancelAnimationFrame(tourFrameRef.current);
    hapticIndexRef.current = index;
    const from = scrollX.value;
    const to = index * pageW.value;
    const t0 = Date.now();
    const frame = () => {
      const k = Math.min(1, (Date.now() - t0) / duration);
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * k); // démarre et s'arrête en douceur
      flatListRef.current?.scrollToOffset({ offset: from + (to - from) * eased, animated: false });
      if (k < 1) {
        tourFrameRef.current = requestAnimationFrame(frame);
        return;
      }
      tourFrameRef.current = null;
      activeIndexRef.current = index;
      setActiveIndex(index);
      setSettledIndex(index);
    };
    tourFrameRef.current = requestAnimationFrame(frame);
  }, []);
  // Arrête le défilement ; renvoie true s'il a bougé le carrousel (qu'on a alors
  // ramené au mode de départ : l'appelant attend la fin du mouvement).
  const stopTourCycle = useCallback(() => {
    const c = tourCycleRef.current;
    if (c.first) clearTimeout(c.first);
    if (c.timer) clearInterval(c.timer);
    c.first = null;
    c.timer = null;
    if (!c.moved) {
      // Rien n'a bougé : si un glissement était en cours, on l'arrête là où il est.
      if (tourFrameRef.current != null) {
        cancelAnimationFrame(tourFrameRef.current);
        tourFrameRef.current = null;
      }
      return false;
    }
    c.moved = false;
    tourGoTo(c.start, TOUR_BACK_MS);
    return true;
  }, [tourGoTo]);
  const startTourCycle = useCallback(() => {
    stopTourCycle();
    const c = tourCycleRef.current;
    const last = timers.length - 1;
    c.start = activeIndexRef.current;
    c.cur = c.start;
    c.dir = c.start >= last ? -1 : 1;
    const tick = () => {
      let next = c.cur + c.dir;
      if (next > last || next < 0) {
        c.dir = -c.dir;
        next = c.cur + c.dir;
      }
      c.cur = next;
      c.moved = true;
      tourGoTo(next, TOUR_SWAP_MS);
    };
    // Un temps de lecture avant le premier mouvement, puis un mode toutes les 3,2 s.
    c.first = setTimeout(() => {
      tick();
      c.timer = setInterval(tick, TOUR_PERIOD_MS);
    }, 1400);
  }, [timers.length, stopTourCycle, tourGoTo]);
  useEffect(() => () => {
    const c = tourCycleRef.current;
    if (c.first) clearTimeout(c.first);
    if (c.timer) clearInterval(c.timer);
    if (tourFrameRef.current != null) cancelAnimationFrame(tourFrameRef.current);
  }, []);
  // Arrivée sur une bulle : la première lance le défilement, les suivantes l'arrêtent
  // (et attendent que le carrousel soit revenu en place avant que la zone soit mesurée).
  const handleTourStepEnter = useCallback(
    (id) => {
      if (id === 'ring') {
        startTourCycle();
        return undefined;
      }
      return stopTourCycle() ? new Promise((resolve) => setTimeout(resolve, TOUR_BACK_MS + 250)) : undefined;
    },
    [startTourCycle, stopTourCycle]
  );

  // Fin des bulles : « Passer » dès la première = tuto refusé (on ne le
  // reproposera pas), sinon le niveau 1 compte comme fait. « Voir la suite » ouvre
  // le niveau 2 (le menu puis le Profil), qui ramène ici.
  const handleTourDone = useCallback(
    ({ reason, index }) => {
      stopTourCycle();
      setTourPhase('off');
      // Astuce du maintien : quelle que soit la sortie (Compris, Passer, retour), on ne la remontre
      // plus — sauf en aperçu depuis les Paramètres, où rien n'est enregistré.
      if (tourKind === 'hold') {
        setTourKind('intro');
        if (previewRef.current) {
          previewRef.current = false;
          openTutorialSettings(router);
        } else markHoldTipSeen();
        return;
      }
      // Le paramètre est retiré pour qu'un prochain « Revoir le tutoriel » rejoue les bulles.
      if (tourParam === '1') router.setParams({ tour: undefined, from: undefined });
      if (reason === 'skip' && index === 0) {
        markTutorialOutcome('declined');
      } else if (reason === 'more') {
        markTutorialOutcome('done1');
        router.replace({
          pathname: '/tutorial',
          params: { step: 'tour', ...(tourFromSettings ? { from: 'settings' } : null) },
        });
        return;
      } else {
        markTutorialOutcome('done1');
      }
      if (tourFromSettings) openTutorialSettings(router);
    },
    [router, tourParam, tourFromSettings, tourKind, stopTourCycle]
  );

  // Rectangle d'une zone du tour, en coordonnées de fenêtre ; null si elle n'est
  // pas à l'écran (fenêtre réduite : la bulle correspondante est sautée).
  const measureTourOnce = useCallback((id) => {
    const node = (id === 'ring' ? ringRef : id === 'stats' ? statsRef : id === 'profile' ? profileRef : ctaRef).current;
    return new Promise((resolve) => {
      if (!node?.measureInWindow) {
        resolve(null);
        return;
      }
      node.measureInWindow((x, y, width, height) => {
        resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
      });
    });
  }, []);
  // Les éléments du haut et du bas (étiquette, boutons, Lancer) se « révèlent » en glissant de
  // quelques points chaque fois que le carrousel se repose (useChromeReveal) : mesurés en pleine
  // révélation, l'éclairage tombait trop haut ou trop bas. On re-mesure donc jusqu'à ce que la
  // position ne bouge plus (au plus 2,5 s), quelle que soit la taille de l'écran.
  const measureTourTarget = useCallback(
    async (id) => {
      let prev = await measureTourOnce(id);
      if (!prev) return null;
      const t0 = Date.now();
      while (Date.now() - t0 < 2500) {
        await new Promise((resolve) => setTimeout(resolve, 90));
        const cur = await measureTourOnce(id);
        if (!cur) return prev;
        const still =
          Math.abs(cur.x - prev.x) < 0.5 &&
          Math.abs(cur.y - prev.y) < 0.5 &&
          Math.abs(cur.width - prev.width) < 0.5 &&
          Math.abs(cur.height - prev.height) < 0.5;
        prev = cur;
        if (still) return cur;
      }
      return prev;
    },
    [measureTourOnce]
  );

  // Alerte « ambiance de saison » : marquée vue à la fermeture (quel que soit le
  // chemin), « Désactiver » coupe l'ambiance tout de suite.
  const handleSeasonNudgeClose = useCallback(() => {
    setShowSeasonNudge(false);
    markSeasonNudgeSeen();
  }, []);
  const handleSeasonNudgeDisable = useCallback(() => {
    updateSetting('ambianceMode', 'none');
  }, [updateSetting]);

  // Fêtes et croyances : notée à la fermeture (quel que soit le chemin), sauf en aperçu ;
  // « Seulement les saisons » passe le réglage sur « Saisons » tout de suite.
  const handleFeastNudgeClose = useCallback(() => {
    const id = feastNudge;
    setFeastNudge(null);
    if (previewRef.current) {
      previewRef.current = false;
      return;
    }
    markFeastNudgeShown(id);
  }, [feastNudge]);
  const handleFeastNudgeSeasonsOnly = useCallback(() => {
    updateSetting('ambianceMode', 'seasons');
  }, [updateSetting]);

  // Femme ou homme : la date est notée à la fermeture, quel que soit le chemin (un choix fait dans la
  // feuille est déjà enregistré, et on ne redemandera plus).
  const handleGenderNudgeClose = useCallback(() => {
    setShowGenderNudge(false);
    markBodyGenderAsked();
  }, []);

  // Proposition des jeux : marquée vue à la fermeture (quel que soit le chemin) ; « Voir les jeux »
  // ouvre en plus le menu des jeux.
  const handleGamesNudgeClose = useCallback(() => {
    setShowGamesNudge(false);
    // Aperçu depuis les Paramètres : rien n'est enregistré, la vraie proposition viendra encore.
    if (previewRef.current) {
      previewRef.current = false;
      if (!gamesOpenedRef.current) openTutorialSettings(router);
      gamesOpenedRef.current = false;
      return;
    }
    markGamesNudgeSeen();
  }, [router]);
  const gamesOpenedRef = useRef(false);
  const handleGamesNudgeOpen = useCallback(() => {
    // En aperçu, Paramètres se glisse sous les jeux : leur retour y ramène.
    if (previewRef.current) {
      gamesOpenedRef.current = true;
      openTutorialSettings(router);
    }
    router.push('/games');
  }, [router]);

  // onClose couvre tout chemin de fermeture de CoachNudgeSheet (voile, retour
  // Android, "Plus tard", "Activer" — close() le déclenche toujours, voir le
  // composant) : c'est le seul endroit qui doit remettre le délai de 7 jours
  // à zéro, quel que soit le bouton pressé.
  const handleCoachNudgeClose = useCallback(() => {
    setShowCoachNudge(false);
    markCoachNudgeShown();
  }, []);

  // En plus de la fermeture générique ci-dessus : envoie sur Paramètres avec
  // la surbrillance de la ligne "Voix du coach" (app/settings.js lit ce param).
  const handleCoachNudgeActivate = useCallback(() => {
    router.push({ pathname: '/settings', params: { highlight: 'voiceCoach' } });
  }, [router]);

  // En plus de la fermeture générique : dismiss permanent, spécifique à cette
  // popup (n'affecte aucun autre rappel de l'app).
  const handleCoachNudgeNeverShow = useCallback(() => {
    dismissCoachNudgeForever();
  }, []);

  // Effet de bord (haptique) dans le corps de la fonction, pas dans
  // l'updater passé à setActiveIndex : un setState appelé depuis l'intérieur
  // d'un autre updater peut être ignoré par React sans avertissement
  // visible. La ref remplace la comparaison "prev" pour garder ce callback
  // stable (pas de dépendance sur activeIndex).
  //
  // draggingRef : quand on revient sur Home avec `lastTimerId` (ex. après une
  // séance MIX), `initialScrollIndex` fait sauter le FlatList sur un index
  // non nul. Sur Android, ce saut programmatique peut déclencher un
  // onMomentumScrollEnd parasite pendant qu'il se stabilise, avec un
  // contentOffset pas encore exact — le index recalculé ici écraserait alors
  // le bon activeIndex (déjà correct depuis le useState initial) par un faux,
  // rendant la carte MIX "inactive" et sa pastille "Modifier" injoignable
  // (une View simple sans handler de tap, cf TimerCard). On n'accepte donc un
  // changement d'index que s'il suit un vrai geste de l'utilisateur.
  const draggingRef = useRef(false);
  // Registre des « annuler le maintien du cercle » de chaque carte (voir TimerCard) :
  // le glissé du carrousel les appelle tous. Un doigt posé sur le cercle déclenche
  // le maintien (onPressIn) ; si l'événement « relâché/annulé » arrive en retard ou
  // jamais (app chargée, carte qui n'est plus l'active), le compteur de 1,5 s allait
  // au bout tout seul et ouvrait les stats en plein glissé.
  const holdBusRef = useRef(null);
  if (holdBusRef.current === null) holdBusRef.current = new Set();
  // Vrai tant que le carrousel n'est pas posé EXACTEMENT sur une page. Lit la
  // position réelle (fil d'interface) ; volontairement pas draggingRef, qui peut
  // rester vrai si aucun « élan » n'est signalé en fin de glissé.
  const isCarouselBusy = useCallback(() => {
    const w = pageW.value || 1;
    const p = scrollX.value / w;
    return Math.abs(p - Math.round(p)) > 0.02;
  }, []);
  // Heure de montage : le FlatList fait un saut au démarrage (initialScrollIndex),
  // on n'écoute pas la position avant qu'il soit posé.
  const mountedAtRef = useRef(Date.now());
  const hapticIndexRef = useRef(initialIndex);
  const handleScrollBeginDrag = useCallback(() => {
    draggingRef.current = true;
    // Un glissé commence : plus aucun maintien du cercle ne doit pouvoir aboutir.
    holdBusRef.current.forEach((cancelHold) => cancelHold());
    // Swiper le carrousel pendant que CoachNudgeSheet est ouverte compte
    // comme une interruption (demande utilisateur) : la popup se ferme et
    // repart sur le même délai de 7 jours que les autres fermetures.
    if (showCoachNudgeRef.current) {
      showCoachNudgeRef.current = false;
      setShowCoachNudge(false);
      markCoachNudgeShown();
    }
  }, []);
  const handleMomentumEnd = useCallback((e) => {
    // Carrousel posé : le vent de l'ambiance retombe à 0 (ceinture et bretelles, le
    // dernier événement de défilement l'a déjà ramené à 0 dans le cas normal).
    ambianceWind.value = 0;
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const index = Math.round(e.nativeEvent.contentOffset.x / rootW);
    setSettledIndex(index);
    if (index !== hapticIndexRef.current) {
      hapticIndexRef.current = index;
      haptic.selection();
    }
    if (index === activeIndexRef.current) return;
    activeIndexRef.current = index;
    setActiveIndex(index);
  }, [haptic, rootW]);

  // Bascule à mi-course : dès que la page la plus proche change pendant un
  // glissement, tout ce qui dépend du timer (bouton Lancer, points, couleurs
  // du texte) bascule EN MÊME TEMPS que le fond, au lieu d'attendre la fin.
  useEffect(() => {
    pageW.value = rootW || 1;
    scrollX.value = activeIndexRef.current * (rootW || 1);
  }, [rootW]);

  // Largeur qui change (fenêtre flottante / écran partagé redimensionné, ou 1ʳᵉ mesure différente
  // de Dimensions au démarrage) : le FlatList garde son décalage en PIXELS, donc il s'arrête ENTRE
  // deux cartes (fin de l'une, début de l'autre) jusqu'au prochain glissé. On le recale sur la carte
  // active. Plusieurs passes : juste après le changement, le contenu natif n'a pas encore sa
  // nouvelle largeur et le décalage serait borné par l'ancienne. Jamais pendant un glissé.
  const lastRootWRef = useRef(rootW);
  useEffect(() => {
    if (lastRootWRef.current === rootW) return undefined;
    lastRootWRef.current = rootW;
    if (!(rootW > 0)) return undefined;
    const recenter = () => {
      if (draggingRef.current) return;
      flatListRef.current?.scrollToOffset({ offset: activeIndexRef.current * rootW, animated: false });
    };
    recenter();
    const t1 = setTimeout(recenter, 60);
    const t2 = setTimeout(recenter, 250);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [rootW]);

  // Vent de l'ambiance (lib/ambianceMotion.js) : à 0 au montage et au démontage, et
  // quand l'écran perd le focus (une autre page s'ouvre par-dessus). Allumé 800 ms
  // après le montage seulement : le carrousel fait alors son saut de positionnement
  // (initialScrollIndex), qui ne doit pas pousser les décors.
  useEffect(() => {
    ambianceWind.value = 0;
    const timer = setTimeout(() => {
      windOn.value = 1;
    }, 800);
    return () => {
      clearTimeout(timer);
      windOn.value = 0;
      ambianceWind.value = 0;
    };
  }, []);
  useFocusEffect(
    useCallback(
      () => () => {
        ambianceWind.value = 0;
      },
      []
    )
  );
  const commitNearest = useCallback((index) => {
    // Suit TOUJOURS la page la plus proche (geste, saut, enchaînement rapide),
    // sauf pendant le saut parasite du FlatList au démarrage.
    if (Date.now() - mountedAtRef.current < 800) return;
    const clamped = Math.min(timers.length - 1, Math.max(0, index));
    if (clamped === activeIndexRef.current) return;
    activeIndexRef.current = clamped;
    setActiveIndex(clamped);
  }, [timers.length]);
  useAnimatedReaction(
    () => Math.round(scrollX.value / pageW.value),
    (next, prev) => {
      if (prev != null && next !== prev) runOnJS(commitNearest)(next);
    }
  );

  // Filet de sécurité : dès que le carrousel est posé sur une page (et reste
  // 150 ms immobile), on relit la position RÉELLE et on remet à l'heure tout
  // ce qui en dépend (bouton Lancer, points, cartes). Un enchaînement
  // gauche-droite très rapide peut faire rater ou réordonner des mises à jour :
  // celle-ci les rattrape, quoi qu'il se soit passé avant.
  const verifyTimerRef = useRef(null);
  const verifyPage = useCallback(() => {
    verifyTimerRef.current = null;
    if (Date.now() - mountedAtRef.current < 800) return;
    const p = scrollX.value / pageW.value;
    const idx = Math.min(timers.length - 1, Math.max(0, Math.round(p)));
    if (Math.abs(p - idx) > 0.02) return; // pas encore posé
    if (idx !== activeIndexRef.current) {
      activeIndexRef.current = idx;
      setActiveIndex(idx);
    }
    setSettledIndex((prev) => (prev === idx ? prev : idx));
    if (idx !== hapticIndexRef.current) {
      hapticIndexRef.current = idx;
      haptic.selection();
    }
  }, [timers.length, haptic]);
  const scheduleVerify = useCallback(() => {
    if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
    verifyTimerRef.current = setTimeout(verifyPage, 150);
  }, [verifyPage]);
  useEffect(() => () => {
    if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
  }, []);
  useAnimatedReaction(
    () => {
      const p = scrollX.value / pageW.value;
      return Math.abs(p - Math.round(p)) < 0.01 ? Math.round(p) : -1;
    },
    (page) => {
      if (page >= 0) runOnJS(scheduleVerify)();
    }
  );

  // getItemLayout doit annoncer au FlatList la meme largeur que celle
  // reellement rendue par chaque carte (styles.card, override par rootW plus
  // bas) — sinon le paging desynchronise des que l'ecran ne fait pas la
  // largeur devinee au chargement du module.
  const getItemLayout = useCallback((_, i) => ({
    length: rootW,
    offset: rootW * i,
    index: i,
  }), [rootW]);

  // Isolé de handleLaunch : appelé directement (mode déverrouillé) ou après
  // la page d'autorisations (primerLaunch).
  const proceedLaunch = useCallback((sourceRect) => {
    haptic.medium();
    // Le lancement est autorisé : on consomme un usage du quota du jour
    // maintenant (pas à la fin de la séance) — c'est la tentative de lancer
    // qui compte comme "utilisation", pas la complétion. Si Premium, on ne
    // touche même pas au compteur : pas de rattrapage surprise si l'usager
    // désactive Premium plus tard (mode test).
    // Le quota n'est PAS consommé ici mais au GO (app/countdown.js) : un retour
    // pendant le 3-2-1 ne doit rien coûter, et Home est démonté par le replace.
    // sourceRect : fourni quand le lancement vient d'un autre bouton que le
    // CTA du bas (ex. le panneau stats/badges) — évite que le morph parte
    // toujours du bouton de la BottomBar alors que l'utilisateur a tapé
    // ailleurs à l'écran.
    // L'anneau de la carte est mesuré en même temps : la transition part de lui, pas d'un
    // emplacement deviné. Sans anneau (fenêtre minuscule) : null, la transition s'adapte.
    const startWith = (cta) => {
      const ringNode = ringRef.current;
      let started = false;
      const go = (rect) => {
        if (started) return;
        started = true;
        setRingRect(rect);
        setCtaRect(cta);
        setIsLaunching(true);
      };
      if (ringNode && ringNode.measureInWindow) {
        // Filet de sécurité : si la mesure ne répondait jamais, la séance part quand même.
        const guard = setTimeout(() => go(null), 250);
        ringNode.measureInWindow((rx, ry, rw, rh) => {
          clearTimeout(guard);
          // x forcé au centre : les cartes sont des pages pleine largeur, l'anneau de la page posée
          // est toujours centré. Juste après un glissé, `ringRef` pointe encore sur l'anneau de la
          // carte VOISINE (hors écran, ± une largeur) tant que la carte active n'est pas
          // rafraîchie : l'animation partait alors de côté. y et la taille sont les mêmes d'une
          // carte à l'autre.
          go(rw > 0 && rh > 0 ? { x: (rootW - rw) / 2, y: ry, width: rw, height: rh } : null);
        });
      } else {
        go(null);
      }
    };
    if (sourceRect) {
      startWith(sourceRect);
      return;
    }
    // Mesure la position ecran reelle du bouton CTA au moment du tap, plutot
    // que de deviner un offset fixe (ex-MORPH_BOTTOM_OFFSET) : reste juste
    // quelle que soit la taille d'ecran ou la mise en page du bouton.
    ctaRef.current?.measureInWindow((x, y, width, height) => {
      startWith({ x, y, width, height });
    });
  }, [active, haptic, rootW]);

  const handleLaunch = useCallback((sourceRect) => {
    // Garde : le bouton touché doit correspondre à la page réellement posée.
    // Carrousel encore en mouvement : on ignore l'appui. Page posée mais
    // affichage en retard (enchaînement très rapide) : on remet à l'heure
    // et on ne lance rien — jamais le mauvais timer.
    const livePos = scrollX.value / pageW.value;
    const livePage = Math.min(timers.length - 1, Math.max(0, Math.round(livePos)));
    if (Math.abs(livePos - livePage) > 0.05) return;
    if (livePage !== activeIndexRef.current) {
      activeIndexRef.current = livePage;
      setActiveIndex(livePage);
      setSettledIndex(livePage);
      return;
    }
    // Éditer un mix vide n'est pas un "lancement" — toujours autorisé même
    // si MIX est en cooldown, sinon l'utilisateur ne pourrait plus du tout
    // construire son circuit pendant le verrou.
    if (active.id === 'mix' && (!active._mix || active._mix.blocks.length === 0)) {
      haptic.light();
      router.push('/mix-builder');
      return;
    }
    // Verrou cooldown (TABATA/MIX uniquement, voir lib/cooldown.js).
    const status = getCooldownStatus(active.id);
    if (status.isLocked) {
      denyCooldown(); // vibration + son + pop-up Premium commun
      return;
    }
    if (primerDueRef.current) {
      primerDueRef.current = false;
      haptic.light();
      setPrimerLaunch({ sourceRect: sourceRect ?? null });
      return;
    }
    proceedLaunch(sourceRect);
  }, [active, haptic, router, getCooldownStatus, proceedLaunch, timers.length]);

  // Retour Android = on annule le lancement ; « Plus tard » ou « Activer »
  // enchaînent sur la séance demandée.
  const handlePrimerDone = useCallback((result) => {
    const pending = primerLaunch;
    setPrimerLaunch(null);
    if (result !== 'dismissed' && pending) proceedLaunch(pending.sourceRect ?? undefined);
  }, [primerLaunch, proceedLaunch]);

  const handleMorphComplete = useCallback(() => {
    router.replace({ pathname: '/countdown', params: { timerId: active.id } });
  }, [router, active]);

  const handleMixEdit = useCallback(() => {
    haptic.light();
    router.push('/mix-builder');
  }, [haptic, router]);

  // Saut programmatique (choisi dans ModePickerSheet) : met à jour activeIndex
  // tout de suite, sans attendre le momentum-end du scroll. Nécessaire depuis
  // que ce dernier ne réagit plus qu'à un vrai geste de l'utilisateur
  // (draggingRef, v14.9.0) — un scrollToIndex() ne déclenche jamais
  // onScrollBeginDrag, donc handleMomentumEnd l'aurait ignoré.
  const handleDotPress = useCallback((index) => {
    if (index !== hapticIndexRef.current) {
      hapticIndexRef.current = index;
      haptic.selection();
    }
    setSettledIndex(index);
    // Le contenu change à mi-course, comme pour un glissement ; filet de
    // sécurité : à l'arrivée, l'index est de toute façon le bon.
    flatListRef.current?.scrollToIndex({ index, animated: true });
    setTimeout(() => {
      if (activeIndexRef.current !== index) {
        activeIndexRef.current = index;
        setActiveIndex(index);
      }
    }, 700);
  }, [haptic]);

  // Tap sur les points de pagination : ouvre l'aperçu des 5 formats au lieu
  // de sauter directement (demande utilisateur, v14.15.0) — voir
  // ModePickerSheet. Le saut direct reste possible depuis la feuille elle-même.
  const handleOpenModePicker = useCallback(() => {
    haptic.light();
    setModePickerOpen(true);
  }, [haptic]);

  const handleStatPress = useCallback((timerId, statKey) => {
    haptic.light();
    setPicker({ timerId, statKey });
  }, [haptic]);

  const handleOpenStats = useCallback(() => {
    setStatsOpen(true);
    // Elle a trouvé toute seule le maintien du cercle : l'astuce ne lui sert plus.
    markHoldTipSeen();
  }, []);

  const handleGoPremium = useCallback(() => {
    haptic.light();
    router.push('/premium');
  }, [haptic, router]);

  const handleValidate = useCallback((newValue) => {
    setPicker((prevPicker) => {
      if (!prevPicker) return prevPicker;
      haptic.medium();
      updateStat(prevPicker.timerId, prevPicker.statKey, newValue);
      return null;
    });
  }, [haptic, updateStat]);

  const pickerTimer = picker ? timers.find((tt) => tt.id === picker.timerId) : null;
  const pickerStat = pickerTimer ? pickerTimer.stats.find((s) => s.key === picker.statKey) : null;

  // Identité stable sauf quand activeIndex (ou la largeur reelle rootW)
  // change réellement : évite qu'un tap qui touche isLaunching/picker/rootH
  // force les 5 TimerCard (60 lignes SVG chacune) à se re-render en plein
  // milieu du geste de l'utilisateur. rootW est inclus car il determine la
  // largeur reelle de chaque carte (paging FlatList) — contrairement a
  // rootH, il ne varie qu'sur un vrai resize (rotation/split-screen), jamais
  // par jitter des barres systeme.
  const renderItem = useCallback(
    ({ item, index }) => (
      <TimerCard
        timer={item}
        isActive={index === settledIndex}
        cardWidth={rootW}
        heatCount={heatMap[item.id] || 0}
        cooldown={getCooldownStatus(item.id)}
        ringRef={ringRef}
        statsRef={statsRef}
        onStatPress={handleStatPress}
        onMixEdit={handleMixEdit}
        onStatHaptic={haptic.light}
        onOpenStats={handleOpenStats}
        onGoPremium={handleGoPremium}
        holdBus={holdBusRef.current}
        isCarouselBusy={isCarouselBusy}
        hintsStyle={hintsStyle}
        roomy={homeHints.hintsGone}
        dotsGone={homeHints.dotsGone}
      />
    ),
    [settledIndex, rootW, heatMap, getCooldownStatus, handleStatPress, handleMixEdit, haptic, handleOpenStats, handleGoPremium, isCarouselBusy, hintsStyle, homeHints.hintsGone, homeHints.dotsGone]
  );

  if (!hydrated) {
    return <View style={{ flex: 1, backgroundColor: '#000' }} />;
  }

  return (
    <View
      style={[styles.root, { backgroundColor: active.bgColors[1] }]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        rootLayoutThrottleRef.current.push({ w, h });
      }}
    >
      {/* (A) Fond + contenu — regroupés dans une BlurTargetView pour que le
          BlurView Android (dimezisBlurView) ait quelque chose à flouter */}
      <BlurTargetView ref={blurTargetRef} style={styles.root}>
        <ScrollInkBackground timers={timers} scrollX={scrollX} width={rootW} />

        {/* Ambiance de saison : lueur, motifs qui flottent, passage rare. Derrière le
            contenu, sans toucher ni à la mise en page ni aux gestes (rend null avec
            le réglage « Aucune »). Motifs noirs quand le texte du mode actif est noir. */}
        <AmbianceBackdrop tone={active.textMode === 'dark' ? 'dark' : 'light'} />

        {activeHeat >= STREAK_THRESHOLD && lightLevel < 2 && (
          <Animated.View style={[StyleSheet.absoluteFill, emberReveal]} pointerEvents="none">
            {/* Pas de `key` par mode : avec, les 6 à 16 braises (chacune une vue animée avec
                un dégradé SVG) étaient DÉMONTÉES puis remontées à chaque changement de timer,
                en plein glissé. Sans, elles restent en place et ne changent que de couleur
                (invisible : le champ est éteint pendant le glissé, voir emberReveal). */}
            <EmberField color={active.color} heatCount={activeHeat} slow={lightLevel === 1} />
          </Animated.View>
        )}

        <Animated.View style={[styles.safe, contentFadeStyle]}>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']} pointerEvents={hideChrome ? 'none' : 'auto'}>
          <Animated.View style={topReveal}>
            <TopBar
              tag={active.tag}
              tokens={t}
              tone={active.textMode}
              profileRef={profileRef}
              onProfile={() => router.push('/profile')}
              onHub={() => router.push('/hub')}
              onTapHaptic={haptic.light}
              isLaunching={statsOpen}
            />
          </Animated.View>

          <Animated.FlatList
            ref={flatListRef}
            data={timers}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={scrollHandler}
            scrollEventThrottle={16}
            onScrollBeginDrag={handleScrollBeginDrag}
            onMomentumScrollEnd={handleMomentumEnd}
            keyExtractor={keyExtractor}
            initialScrollIndex={initialIndex}
            renderItem={renderItem}
            getItemLayout={getItemLayout}
            // Par défaut Android DÉTACHE de la vue native les cartes hors écran puis les
            // RATTACHE en plein glissé (et jette leur dessin en cache) : la carte qui entre
            // doit alors tout redessiner (anneau, 105 traits, textes…) pendant le geste.
            // Seulement 5 cartes, déjà montées : on les laisse en place.
            removeClippedSubviews={false}
            style={[styles.list, arriveStyle]}
            scrollEnabled={!hideChrome}
          />

          <BottomBar
            ctaRef={ctaRef}
            timers={timers}
            activeIndex={activeIndex}
            active={active}
            tokens={t}
            cooldown={activeCooldown}
            onOpenModePicker={handleOpenModePicker}
            onLaunch={handleLaunch}
            isLaunching={hideChrome}
            dotsReveal={dotsReveal}
            ctaReveal={ctaReveal}
            hintReveal={hintReveal}
            hintsStyle={hintsStyle}
            dotsStyle={dotsStyle}
            dotsOn={homeHints.dots}
            hintsGone={homeHints.hintsGone}
            dotsGone={homeHints.dotsGone}
          />
        </SafeAreaView>
        </Animated.View>
      </BlurTargetView>

      {/* (Q) Transition de lancement (components/common/LaunchTransition.js) — ctaRect vient
          de la mesure réelle du bouton au tap (handleLaunch) ; tant qu'elle n'est pas prête on
          n'affiche rien plutôt que de deviner une position. Plus de flou par-dessus l'accueil :
          le contenu s'efface en fondu (contentFade) et le fond reste en place. */}
      {isLaunching && ctaRect && (
        <LaunchTransition
          timer={active}
          onComplete={handleMorphComplete}
          screenH={rootH}
          screenW={rootW}
          ctaRect={ctaRect}
          ringRect={ringRect}
          fade={contentFade}
        />
      )}

      {/* (S) Picker modal */}
      {picker && pickerStat && (
        <PickerSheet
          screenH={rootH}
          stat={pickerStat}
          accentColor={pickerTimer.color}
          textMode={pickerTimer.textMode}
          onClose={() => setPicker(null)}
          onValidate={handleValidate}
        />
      )}

      {/* (T) Panneau stats/badges — ⋮ de la TopBar */}
      {statsOpen && (
        <ModeStatsSheet
          timer={active}
          stats={statsMap[active.id] || { count: 0, totalSeconds: 0, timeLabel: '0min' }}
          screenH={rootH}
          blurTargetRef={blurTargetRef}
          onClose={() => setStatsOpen(false)}
        />
      )}

      {/* (S bis) "Cramer une place" — dernier recours avant Premium quand le
          mode est verrouillé mais qu'une place en trop est encore
          disponible sur CE verrou. Coût explicite dans le texte : le
          prochain cycle aura une place de moins. */}
      {primerLaunch && (
        <PermissionPrimer
          moment="firstSession"
          accent={active.color}
          mode={active.id}
          modeName={active.name}
          onDone={handlePrimerDone}
        />
      )}

      {/* (T bis) Trophée débloqué — file d'attente : une feuille à la fois,
          la suivante remonte à la fermeture de la précédente. */}
      {badgeQueue.length > 0 && (
        <BadgeUnlockSheet
          screenH={rootH}
          trophyId={badgeQueue[0].timerId}
          tier={badgeQueue[0].tier}
          position={badgeTotalRef.current - badgeQueue.length + 1}
          total={badgeTotalRef.current}
          onClose={closeBadge}
        />
      )}

      {/* (U) Conseil de surcharge progressive — voir lib/progression.js.
          Pas d'autre garde ici : le voile de la feuille bloque déjà tout
          (picker, stats, lancement), et la vérification "rien d'ouvert"
          se fait au moment de l'apparition (overlayBusyRef). */}
      {progression && (
        <ProgressionSheet
          screenH={rootH}
          items={progression}
          onApply={handleProgressionApply}
          onClose={handleProgressionClose}
        />
      )}

      {/* (U ter) Proposition du tutoriel — voir lib/tutorial.js. */}
      {showTutorialInvite && (
        <TutorialInviteSheet screenH={rootH} onClose={handleTutorialInviteClose} />
      )}

      {/* (U quater) Tour guidé niveau 1 : trois bulles sur le vrai accueil. Le calque
          avale tous les appuis : rien ne se lance, rien ne se règle pendant le tour. */}
      {tourPhase === 'on' && (
        <SpotlightTips
          steps={tourKind === 'hold' ? HOLD_TOUR_STEPS : HOME_TOUR_STEPS}
          measureTarget={measureTourTarget}
          onStepEnter={handleTourStepEnter}
          onDone={handleTourDone}
          moreLabel={tourKind === 'hold' ? null : 'Voir la suite'}
        />
      )}

      {/* (U bis) Découverte du coach vocal — voir lib/coachNudge.js. Même
          garde que ci-dessus : jamais deux feuilles empilées. */}
      {showCoachNudge && (
        <CoachNudgeSheet
          screenH={rootH}
          onActivate={handleCoachNudgeActivate}
          onNeverShow={handleCoachNudgeNeverShow}
          onClose={handleCoachNudgeClose}
        />
      )}

      {showSeasonNudge && (
        <SeasonNudgeSheet
          screenH={rootH}
          onDisable={handleSeasonNudgeDisable}
          onClose={handleSeasonNudgeClose}
        />
      )}

      {feastNudge && (
        <FeastNudgeSheet
          screenH={rootH}
          feastId={feastNudge}
          onSeasonsOnly={handleFeastNudgeSeasonsOnly}
          onClose={handleFeastNudgeClose}
        />
      )}

      {showGenderNudge && <BodyGenderSheet screenH={rootH} onClose={handleGenderNudgeClose} />}

      {showGamesNudge && (
        <GamesNudgeSheet
          screenH={rootH}
          onOpen={handleGamesNudgeOpen}
          onClose={handleGamesNudgeClose}
        />
      )}

      {recoveredSession && (
        <View pointerEvents="box-none" style={styles.recoveredToastWrap}>
          <MiniToast
            icon="check"
            text={`Chrono ${recoveredSession.name} récupéré (${formatClock(recoveredSession.durationSeconds)})`}
          />
        </View>
      )}

      {/* (N bis) Aperçu des 5 formats — tap sur un point de pagination. */}
      {modePickerOpen && (
        <ModePickerSheet
          screenH={rootH}
          timers={timers}
          activeIndex={activeIndex}
          onPick={handleDotPress}
          onClose={() => setModePickerOpen(false)}
        />
      )}
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   (A) ScrollInkBackground — fond continu, tenu par le doigt.
   Les 5 fonds sont montés UNE fois et empilés dans l'ordre des pages. Le
   fond de la page i apparaît en fondu quand on glisse de i-1 vers i, puis
   recouvre les précédents ; seule son opacité bouge, calculée sur le fil
   d'interface à partir de la position du doigt. Aucun état JavaScript, rien
   ne se monte ni ne se démonte pendant le geste : pas de couche en retard,
   pas d'écran noir, pas de couleur parasite. Au plus deux couches visibles
   à la fois (les autres sont à 0 ou entièrement recouvertes).
   ────────────────────────────────────────────────────────────────*/
// Mémoïsés : l'accueil se re-rend à chaque changement de page (deux fois par glissé) ;
// ces 5 fonds, eux, ne dépendent que de la position du doigt (fil d'interface) et de
// leur mode — inutile de les refaire (5 dégradés) à chaque rendu de l'écran.
const ScrollInkBackground = React.memo(function ScrollInkBackground({ timers, scrollX, width }) {
  const widthSV = useSharedValue(width || 1);
  useEffect(() => {
    widthSV.value = width || 1;
  }, [width]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {timers.map((timer, i) => (
        <FadeLayer key={timer.id} timer={timer} index={i} scrollX={scrollX} widthSV={widthSV} />
      ))}
    </View>
  );
});

const FadeLayer = React.memo(function FadeLayer({ timer, index, scrollX, widthSV }) {
  const style = useAnimatedStyle(() => {
    const p = scrollX.value / widthSV.value;
    // Recouverte par la page suivante, devenue pleine : inutile de la peindre.
    if (p >= index + 1) return { opacity: 0 };
    // La première page est le socle : toujours pleine tant qu'elle n'est pas recouverte.
    if (index === 0) return { opacity: 1 };
    const f = Math.min(1, Math.max(0, p - (index - 1)));
    return { opacity: f * f * (3 - 2 * f) };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <GradientBackground colors={timer.bgColors} textMode={timer.textMode} inherit={false} />
    </Animated.View>
  );
});

/* ─────────────────────────────────────────────────────────────────
   EmberField/Ember — braises ambiantes sur tout le fond, dès
   STREAK_THRESHOLD lancements sur 7 jours glissants (remplace
   StreakHalo, disque plat sans falloff). Chaque braise est un vrai
   dégradé radial SVG (opaque au centre → transparent au bord) porté
   par une Animated.View qui anime translateY/opacity/scale — seule
   la View wrapper anime à chaque frame, le contenu SVG reste statique
   (pas de useAnimatedProps), donc le coût est du même ordre que
   Confetti.js. Densité + vitesse croissent avec heatCount, plafonnées
   à EMBER_MAX_HEAT (comme l'ancien HALO_MAX_HEAT). Monté une seule
   fois au niveau écran (pas par carte) : pas besoin de gymnastique
   isActive, monter = démarrer, démonter = cancelAnimation partout.
   ────────────────────────────────────────────────────────────────*/
const EMBER_MAX_HEAT = 9;
const EMBER_COUNT_MIN = 6;
const EMBER_COUNT_MAX = 16;
const EMBER_SIZE_MIN = 22;
const EMBER_SIZE_MAX = 58;
const EMBER_DRIFT_MIN = 50;
const EMBER_DRIFT_MAX = 130;
const EMBER_DURATION_MAX = 7000;
const EMBER_DURATION_MIN = 3600;
const EMBER_OPACITY_MIN = 0.28;
const EMBER_OPACITY_MAX = 0.6;

function EmberField({ color, heatCount, slow = false }) {
  const intensity = Math.min(
    Math.max(heatCount - STREAK_THRESHOLD, 0) / (EMBER_MAX_HEAT - STREAK_THRESHOLD),
    1
  );
  const fullCount = Math.round(EMBER_COUNT_MIN + intensity * (EMBER_COUNT_MAX - EMBER_COUNT_MIN));
  // Mode allégé niveau 1 : deux fois moins de braises, deux fois plus lentes.
  const count = slow ? Math.max(3, Math.ceil(fullCount / 2)) : fullCount;
  const baseDuration =
    (EMBER_DURATION_MAX - intensity * (EMBER_DURATION_MAX - EMBER_DURATION_MIN)) * (slow ? 2 : 1);

  const embers = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => {
        const duration = baseDuration * (0.82 + Math.random() * 0.36);
        return {
          id: i,
          xPct: Math.random() * 100,
          yPct: Math.random() * 100,
          size: EMBER_SIZE_MIN + Math.random() * (EMBER_SIZE_MAX - EMBER_SIZE_MIN),
          drift: EMBER_DRIFT_MIN + Math.random() * (EMBER_DRIFT_MAX - EMBER_DRIFT_MIN),
          duration,
          delay: Math.random() * duration,
          peakOpacity: EMBER_OPACITY_MIN + Math.random() * (EMBER_OPACITY_MAX - EMBER_OPACITY_MIN),
        };
      }),
    [count, baseDuration]
  );
  // L'accueil reste monté sous le Menu, le Profil, le constructeur… (la pile ne démonte rien) : sans ça, les braises
  // continuaient à tourner derrière l'écran affiché (lot 11, fluidité, 25/12/2026). Lu ici, une fois pour toutes les braises,
  // et pas dans HomeScreen (un changement d'état y referait tout l'accueil au moment de la navigation).
  const run = useScreenActive();

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {embers.map((e) => (
        <Ember key={e.id} {...e} color={color} run={run} />
      ))}
    </View>
  );
}

function Ember({ id, xPct, yPct, size, drift, duration, delay, peakOpacity, color, run = true }) {
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(1);
  const wasPaused = useRef(false);

  useEffect(() => {
    if (!run) {
      // Écran caché : la braise s'éteint en douceur (l'accueil est encore visible pendant le glissé de la page qui
      // s'ouvre), puis plus rien ne tourne. Au retour, elle repart de zéro, comme à la première arrivée.
      wasPaused.current = true;
      cancelAnimation(translateY);
      cancelAnimation(scale);
      opacity.value = withTiming(0, { duration: 300, easing: easeInOut });
      return () => cancelAnimation(opacity);
    }
    if (wasPaused.current) {
      // Invisible (la braise est éteinte) ; sans ça, la boucle repartirait de la position figée.
      wasPaused.current = false;
      translateY.value = 0;
      scale.value = 1;
      opacity.value = 0;
    }
    translateY.value = withDelay(
      delay,
      withRepeat(withTiming(-drift, { duration, easing: easeInOut }), -1, false)
    );
    opacity.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(peakOpacity, { duration: duration * 0.35, easing: easeInOut }),
          withTiming(peakOpacity, { duration: duration * 0.3, easing: easeInOut }),
          withTiming(0, { duration: duration * 0.35, easing: easeInOut })
        ),
        -1,
        false
      )
    );
    scale.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: duration * 0.35, easing: easeInOut }),
          withTiming(1, { duration: duration * 0.3, easing: easeInOut }),
          withTiming(0.82, { duration: duration * 0.35, easing: easeInOut })
        ),
        -1,
        false
      )
    );
    return () => {
      cancelAnimation(translateY);
      cancelAnimation(opacity);
      cancelAnimation(scale);
    };
  }, [delay, duration, drift, peakOpacity, run]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.ember,
        {
          left: `${xPct}%`,
          top: `${yPct}%`,
          width: size,
          height: size,
          marginLeft: -size / 2,
          marginTop: -size / 2,
        },
        animStyle,
      ]}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={`ember-glow-${id}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity="0.85" />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#ember-glow-${id})`} />
      </Svg>
    </Animated.View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   (B+C) Top bar — status + tag central + boutons ronds
   ────────────────────────────────────────────────────────────────*/
// Point qui pulse devant « FLEX TIMER ». À part de TopBar : il s'arrête quand l'accueil est caché (useScreenActive) sans
// que la barre entière se refasse à chaque navigation (lot 11, fluidité, 25/12/2026).
function StatusDot({ color }) {
  const dotPulse = useSharedValue(0.4);
  // Mode allégé : pulsation deux fois plus lente au niveau 1, fixe au niveau 2.
  const dotFactor = slowFactor(useLightLevel());
  const screenOn = useScreenActive();
  useEffect(() => {
    if (dotFactor == null || !screenOn) {
      dotPulse.value = withTiming(0.7, { duration: D.base });
      return undefined;
    }
    dotPulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1000 * dotFactor, easing: easeInOut }),
        withTiming(0.4, { duration: 1000 * dotFactor, easing: easeInOut })
      ),
      -1,
      false
    );
    return () => cancelAnimation(dotPulse);
  }, [dotFactor, screenOn]);
  const dotStyle = useAnimatedStyle(() => ({ opacity: dotPulse.value }));
  return <Animated.View style={[styles.statusDot, { backgroundColor: color }, dotStyle]} />;
}

// Flèche du bouton Lancer qui va et vient. À part de BottomBar, pour la même raison que StatusDot.
function PlayArrow({ color }) {
  const arrowX = useSharedValue(0);
  // Mode allégé : va-et-vient deux fois plus lent au niveau 1, flèche fixe au niveau 2.
  const arrowFactor = slowFactor(useLightLevel());
  const screenOn = useScreenActive();
  useEffect(() => {
    if (arrowFactor == null || !screenOn) {
      arrowX.value = withTiming(1, { duration: D.base });
      return undefined;
    }
    arrowX.value = withRepeat(
      withSequence(
        withTiming(2, { duration: 750 * arrowFactor, easing: easeInOut }),
        withTiming(0, { duration: 750 * arrowFactor, easing: easeInOut })
      ),
      -1,
      false
    );
    return () => cancelAnimation(arrowX);
  }, [arrowFactor, screenOn]);
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: arrowX.value }],
  }));
  return (
    <Animated.View style={arrowStyle}>
      <AppIcon name="play" size={16} color={color} />
    </Animated.View>
  );
}

function TopBar({ tag, tokens, tone, profileRef, onProfile, onHub, onTapHaptic, isLaunching }) {
  // (V) Fenêtre réduite : la ligne « FLEX TIMER » n'apporte rien, elle prend
  // ~22 dp qui reviennent au bouton Lancer (voir lib/responsive.js).
  const isReducedWindow = useLayoutLevel() !== 'full';

  // Demandes de suivi en attente : un point sur le bouton Profil.
  const pendingRequests = usePendingRequests();

  if (isLaunching) return null;

  return (
    <>
      {/* (B) Status bar */}
      {!isReducedWindow && (
        <Animated.View
          entering={slideInY(-20, D.slow, 0)}
          style={styles.statusBar}
        >
          <View style={styles.statusRight}>
            <StatusDot color={tokens.secondary} />
            <Text style={[styles.statusText, { color: tokens.tertiary }]}>FLEX TIMER</Text>
          </View>
        </Animated.View>
      )}

      {/* (C) Top bar avec tag central animé */}
      <Animated.View
        entering={slideInY(-30, D.slow, 100)}
        style={styles.topBar}
      >
        {/* Menu global (v16.2.0) : historique, planning, Mix et Partage. */}
        <IconButton
          icon="hub"
          halo="left"
          tone={tone}
          onPress={onHub}
          haptic={onTapHaptic}
          accessibilityLabel="Menu"
        />

        {/* Étiquette du mode (« INTERSÉRIE »…) : GARDÉE pour tout le monde, même un habitué
            (décision du 15/12/2026) ; seuls la phrase du mode, « Glisse ou tape » et les
            points s'effacent (lib/homeHintsShape.js). */}
        <Animated.Text
          key={tag}
          entering={slideInY(8, D.medium, 0)}
          exiting={slideOutY(-8, D.base)}
          style={[styles.tag, { color: tokens.secondary }]}
        >
          {tag}
        </Animated.Text>

        {/* Hub Profil : les Paramètres y sont accessibles par l'engrenage. */}
        <View ref={profileRef} collapsable={false}>
          <IconButton
            icon="user"
            halo="right"
            tone={tone}
            onPress={onProfile}
            haptic={onTapHaptic}
            accessibilityLabel={pendingRequests > 0 ? `Profil, ${pendingRequests} demande${pendingRequests > 1 ? 's' : ''} en attente` : 'Profil'}
          />
          {pendingRequests > 0 && <View pointerEvents="none" style={styles.requestDot} />}
        </View>
      </Animated.View>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────
   TimerCard — orchestration des animations sur isActive
   ────────────────────────────────────────────────────────────────*/
// Combien l'anneau peut grandir (dp) quand les aides ont disparu : environ 60 % de la place rendue
// (phrase du mode, « Glisse ou tape », points) ; le reste sert à centrer le contenu.
const ROOMY_RING_GROW = 56;

const TimerCard = React.memo(function TimerCard({ timer, isActive, cardWidth, heatCount, cooldown, ringRef, statsRef, onStatPress, onMixEdit, onStatHaptic, onOpenStats, onGoPremium, holdBus, isCarouselBusy, hintsStyle, roomy, dotsGone }) {
  const t = getTokens(timer.textMode);
  const hero = getTimerHero(timer);
  const description = getTimerDescription(timer);
  const phaseBar = getTimerBar(timer);
  // ui vaut 1 sur un telephone normal : les tailles ci-dessous restent celles
  // du design. Ne se reduit qu'en fenetre flottante (voir lib/responsive.js).
  const ui = useUiScale();
  const isMix = timer.id === 'mix';
  // Maintien du cercle central (1,5 s → stats/trophées). Il ne doit JAMAIS aboutir
  // pendant un glissé du carrousel, ni sur une carte qui n'est plus l'active : au
  // moment d'aboutir on revérifie les deux (le doigt a pu partir sans que
  // l'événement « relâché » ne nous parvienne à temps quand l'app est chargée).
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const guardedOpenStats = useCallback(() => {
    if (!isActiveRef.current || isCarouselBusy?.()) return;
    onOpenStats();
  }, [onOpenStats, isCarouselBusy]);
  const { isPressing, progress, start, cancel } = useLongPress(guardedOpenStats, STATS_HOLD_MS);
  // `cancel` change d'identité à chaque rendu (il lit isPressing/progress) : on le
  // garde par ref pour ne l'enregistrer qu'une fois auprès du carrousel.
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;
  useEffect(() => {
    if (!holdBus) return undefined;
    const cancelHold = () => cancelRef.current();
    holdBus.add(cancelHold);
    return () => holdBus.delete(cancelHold);
  }, [holdBus]);
  // La carte cesse d'être l'active (page posée ailleurs) : ses poignées d'appui
  // passent à undefined, plus rien n'annulerait un maintien resté en route.
  useEffect(() => {
    if (!isActive) cancelRef.current();
  }, [isActive]);

  // Entrées animées (chiffre, nom, réglages, déroulé…) : elles ne jouent que
  // (a) au lancement de l'app pour la carte affichée, (b) quand une valeur
  // change alors que la carte est déjà active (le chiffre « pop »). JAMAIS
  // quand la page vient d'être posée : la carte a déjà glissé à l'écran avec
  // son contenu, le rejouer faisait clignoter (deux phases).
  const introRef = useRef(isActive);
  const wasActiveRef = useRef(isActive);
  const animateEnter = introRef.current || wasActiveRef.current;
  // Phrase d'accueil mot par mot (E17) : seulement pour la carte affichée au démarrage, et une seule
  // fois : dès que la carte cesse d'être l'active, on revient à la phrase normale.
  const wordIntroRef = useRef(isActive);
  if (!isActive) wordIntroRef.current = false;
  const wordIntro = wordIntroRef.current;
  useEffect(() => {
    introRef.current = false;
    wasActiveRef.current = isActive;
  });

  // (V) Mise en page réduite — voir lib/responsive.js. En fenêtre courte,
  // rétrécir ne suffit pas : le bas de la carte (réglages, déroulé) sortait
  // de l'écran, donc on change la mise en page au lieu de l'échelle.
  const level = useLayoutLevel();
  const isMini = level === 'mini';
  const isCompact = level === 'compact';
  const isReduced = isMini || isCompact;

  // Fondu léger quand `roomy` change (la mise en page bouge d'un coup ; l'effet joue seulement
  // après le premier affichage).
  const roomyDip = useSharedValue(1);
  const roomyFirstRef = useRef(true);
  useEffect(() => {
    if (roomyFirstRef.current) {
      roomyFirstRef.current = false;
      return;
    }
    roomyDip.value = 0.35;
    roomyDip.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [!!roomy]);
  const roomyDipStyle = useAnimatedStyle(() => ({ opacity: roomyDip.value }));

  // L'anneau perd sa raison d'être bien avant de devenir illisible : en
  // mini, le chiffre passe en ligne et récupère toute la hauteur gagnée.
  // Quand les aides de l'accueil ont disparu (lib/homeHintsShape.js), l'anneau reprend la place
  // rendue au lieu de la laisser vide (demande du 15/12/2026) : plus grand, plafonné par la largeur.
  // Jamais en fenêtre réduite (la place y manque déjà).
  const roomyOn = !!roomy && !isReduced;
  const roomyBonus = roomyOn ? Math.max(0, Math.min(ROOMY_RING_GROW, cardWidth - 40 - scaled(320, ui))) : 0;
  // Mise en page complète : l'anneau et les espaces suivent la hauteur utile (lib/phoneFit.js). Avec
  // assez de hauteur : 320 + roomyBonus et les espaces d'origine.
  const usableH = useUsableHeight();
  const { fontScale } = useWindowDimensions();
  const fit = homeFit({
    usable: usableH,
    bonus: roomyBonus,
    hints: !roomyOn,
    dots: !dotsGone,
    slotUsed: !!cooldown?.limited,
    fontScale,
  });
  const ring = isReduced ? scaled(isCompact ? 260 : 320, ui) : fit.ring;
  const heroScale = isReduced ? 1 : ring / 320;
  // HH:MM:SS (TABATA de plus d'une heure) ne tient pas dans l'anneau à 110.
  const heroBase = hero.number.length > 5 ? 76 : hero.number.length > 3 ? 110 : 140;
  // Garde-fou : la taille est plafonnée pour que le chiffre tienne sur UNE
  // ligne dans l'anneau (largeurs mesurées dans Saira Extra Condensed :
  // chiffres 0,40 em, « : » 0,23 em, marge pour le crénage).
  const heroEm = [...hero.number].reduce(
    (w, c) => w + (c === ':' ? 0.25 : c === '.' || c === ',' ? 0.2 : 0.44),
    0,
  );
  const heroFontSize = Math.min(
    scaled(isCompact ? Math.round(heroBase * 0.62) : heroBase, ui) * heroScale,
    Math.floor((ring * 0.84) / Math.max(heroEm, 1)),
  );
  // Resserrement des chiffres : -5 à la taille d'origine (110) ; figé, il les faisait se chevaucher
  // dès que le chiffre rapetissait.
  const heroTracking = -Math.min(5, heroFontSize / 22);

  // (V) Réglages : sous ce seuil de largeur par chip, le label/la valeur
  // (ex: "01:30 min") n'a plus la place de rester lisible en row — bascule
  // en liste verticale pleine largeur, un réglage par ligne. Forcé en mini,
  // où la largeur est de toute façon trop juste pour deux colonnes.
  const statsUsableWidth = cardWidth - 48; // paddingHorizontal 24*2 de .card
  const { settings: rainSettings2 } = useSettings();
  const statHold = holdDurations(rainSettings2.rainMode).select;
  // En mini (fenêtre flottante basse) les réglages ne sont plus retirés d'office : on les garde,
  // resserrés, tant que la fenêtre peut les porter (lib/windowTiers.js, homeStatsMode).
  const { width: layoutW, height: layoutH } = useLayoutSize();
  const miniStatsMode = isMini ? homeStatsMode(layoutW, layoutH, timer.stats.length) : 'row';
  const showStats = !isMini || miniStatsMode !== 'hidden';
  const statsCompact = isMini
    ? miniStatsMode === 'list'
    : timer.stats.length > 0 && statsUsableWidth / timer.stats.length < MIN_STAT_CHIP_W;
  // AMRAP n'a plus qu'une case (la durée) : centrée, pas étirée sur toute la
  // largeur comme une des trois cases des autres modes.
  const isSingleStat = timer.stats.length === 1;

  const content = (
    <>
      {/* (E) Description — en mise en page réduite elle est bornée à une
          ligne : sans ça la hauteur qui manque la coupait en plein mot
          ("EN 1 MINUTE" tronqué à "MINU"), sans ellipse ni moyen de lire
          la suite. */}
      {/* Mise en page complète : la description occupe TOUJOURS la hauteur de
          deux lignes, centrée, pour que l'anneau ne bouge pas d'un timer à
          l'autre (certaines descriptions tiennent sur une ligne, d'autres sur
          deux). */}
      {isMini ? null : roomyOn ? (
        // Phrase du mode disparue : une simple marge, la place revient à l'anneau.
        <View style={styles.roomySpacer} />
      ) : (
        <Animated.View style={[isReduced ? null : styles.descriptionSlot, hintsStyle]}>
          {isActive && !isReduced && wordIntro ? (
            // E17 (lot 8) : au démarrage seulement, la phrase de la carte affichée arrive mot par mot.
            <Animated.View key={`words-${timer.id}`} exiting={slideOutY(-10, D.base)}>
              <WordReveal
                text={description}
                play
                style={[styles.description, styles.descriptionFull, { color: t.tertiary }]}
              />
            </Animated.View>
          ) : isActive ? (
            <Animated.Text
              key={`full-${timer.id}`}
              entering={animateEnter ? slideInY(10, D.big, 100) : undefined}
              exiting={slideOutY(-10, D.base)}
              numberOfLines={isReduced ? 1 : 2}
              style={[styles.description, isReduced ? styles.descriptionReduced : styles.descriptionFull, { color: t.tertiary }]}
            >
              {description}
            </Animated.Text>
          ) : (
            <Text
              numberOfLines={isReduced ? 1 : 2}
              style={[styles.description, isReduced ? styles.descriptionReduced : styles.descriptionFull, { color: t.tertiary }]}
            >
              {description}
            </Text>
          )}
        </Animated.View>
      )}

      {/* (V) Mini — plus d'anneau : il mangeait toute la hauteur pour une
          information que le chiffre porte déjà. Nom + valeur sur une ligne,
          mêmes gestes que sur l'anneau (appui long → stats, tap → premium
          si verrouillé). */}
      {isMini ? (
        <View style={[styles.miniHero, cooldown?.isLocked && styles.ringOuterLocked]}>
          <Pressable
            onPressIn={isActive ? start : undefined}
            onPressOut={isActive ? cancel : undefined}
            onPress={isActive && cooldown?.isLocked ? onGoPremium : undefined}
            disabled={!isActive}
            hitSlop={8}
            style={styles.miniHeroRow}
          >
            <Text style={[styles.miniTimerName, { color: t.primary }]} numberOfLines={1}>
              {timer.name}
            </Text>
            <View style={[styles.miniDivider, { backgroundColor: t.ringInactive }]} />
            <Text style={[styles.miniHeroNumber, { color: t.primary }]} numberOfLines={1}>
              {hero.number}
            </Text>
            <Text style={[styles.miniHeroUnit, { color: t.tertiary }]} numberOfLines={1}>
              {hero.unit}
            </Text>
            {cooldown?.isLocked && <AppIcon name="crown" size={16} color={t.primary} />}
          </Pressable>
          {/* Retour visuel de l'appui long, en barre plutôt qu'en anneau */}
          {isActive && isPressing && (
            <View style={[styles.miniHoldTrack, { backgroundColor: t.ringInactive }]}>
              <View
                style={[
                  styles.miniHoldFill,
                  { backgroundColor: t.ringActive, width: `${Math.round(progress * 100)}%` },
                ]}
              />
            </View>
          )}
        </View>
      ) : (
      <>
      {/* (F+G) TickRing breathing + draw stagger + (T) appui long → stats */}
      <View style={[styles.ringOuter, cooldown?.isLocked && styles.ringOuterLocked]}>
      <Pressable
        onPressIn={isActive ? start : undefined}
        onPressOut={isActive ? cancel : undefined}
        onPress={isActive && cooldown?.isLocked ? onGoPremium : undefined}
        disabled={!isActive}
        hitSlop={4}
      >
      <BreathingRing
        isActive={isActive}
        t={t}
        timerId={timer.id}
        size={ring}
        gap={isReduced ? scaled(24, ui) : fit.ringGap}
        innerRef={isActive ? ringRef : undefined}
      >
        <View style={styles.ringCenter} pointerEvents="none">
          {/* (H) Hero unit */}
          {isActive && (
            <Animated.Text
              key={`unit-${timer.id}-${hero.unit}`}
              entering={animateEnter ? slideInY(6, D.base, 200) : undefined}
              exiting={slideOutY(-6, 200)}
              style={[styles.heroUnit, { color: t.tertiary }]}
            >
              {hero.unit}
            </Animated.Text>
          )}
          {!isActive && (
            <Text style={[styles.heroUnit, { color: t.tertiary }]}>{hero.unit}</Text>
          )}

          {/* (I) Hero number — pop avec overshoot */}
          {isActive && (
            <Animated.Text
              key={`big-${timer.id}-${hero.number}`}
              numberOfLines={1}
              entering={animateEnter ? popIn(0.3, D.slow, 0) : undefined}
              exiting={popOut(1.4, D.base)}
              style={[
                styles.heroNumber,
                { color: t.primary, fontSize: heroFontSize, lineHeight: heroFontSize, letterSpacing: heroTracking },
              ]}
            >
              {hero.number}
            </Animated.Text>
          )}
          {!isActive && (
            <Text
              numberOfLines={1}
              style={[
                styles.heroNumber,
                { color: t.primary, fontSize: heroFontSize, lineHeight: heroFontSize, letterSpacing: heroTracking },
              ]}
            >
              {hero.number}
            </Text>
          )}

          {/* (J) Timer name */}
          {isActive && (
            <Animated.Text
              key={`name-${timer.id}`}
              entering={animateEnter ? slideInY(12, D.big, 300) : undefined}
              exiting={slideOutY(-12, D.base)}
              style={[styles.timerName, { color: t.primary }]}
            >
              {timer.name}
            </Animated.Text>
          )}
          {!isActive && (
            <Text style={[styles.timerName, { color: t.primary }]}>{timer.name}</Text>
          )}
        </View>
      </BreathingRing>
      </Pressable>
      {isActive && isPressing && (
        <View style={[styles.holdOverlay, { width: ring, height: ring }]} pointerEvents="none">
          <Svg width={ring} height={ring} viewBox="0 0 320 320">
            <Circle
              cx={160}
              cy={160}
              r={HOLD_RING_RADIUS}
              stroke={t.ringActive}
              strokeWidth={HOLD_RING_STROKE}
              opacity={0.9}
              fill="none"
              strokeDasharray={HOLD_RING_CIRCUMFERENCE}
              strokeDashoffset={HOLD_RING_CIRCUMFERENCE * (1 - progress)}
              strokeLinecap="round"
              transform="rotate(-90 160 160)"
            />
          </Svg>
        </View>
      )}
      {heatCount >= STREAK_THRESHOLD && (
        <StreakBadge heatCount={heatCount} isActive={isActive} animateEnter={animateEnter} t={t} timerId={timer.id} />
      )}
      {cooldown?.isLocked && (
        <View style={[styles.lockOverlay, { width: ring, height: ring }]} pointerEvents="none">
          <AppIcon name="crown" size={44} color={t.primary} />
        </View>
      )}
      {cooldown?.isLocked && (
        // Couleurs des tokens, pas du blanc en dur : sur le jaune de TABATA
        // (un des deux modes limités) « PRO » blanc ne se lisait pas.
        <Pressable
          onPress={onGoPremium}
          style={[styles.proBadge, { backgroundColor: t.chipBg }]}
          hitSlop={6}
        >
          <Text style={[styles.proBadgeText, { color: t.tertiary }]}>PRO</Text>
        </Pressable>
      )}
      </View>
      </>
      )}

      {/* (U) Cooldown — pips = usages du jour restants + aperçu du verrou,
          ou bandeau "Premium requis" une fois verrouillé */}
      {/* Mise en page complète : emplacement de hauteur fixe, occupé ou non —
          TABATA et MIX (places gratuites) ne décalent plus les autres. */}
      <View style={isReduced ? null : [styles.cooldownSlot, { height: fit.slot }]}>
        <CooldownPips
          cooldown={cooldown}
          t={t}
          tone={timer.textMode}
          onGoPremium={onGoPremium}
          hideLockedHint={isMini}
          flat={!isReduced}
        />
      </View>

      {/* (K) Stats chips avec stagger. En mini : gardées, resserrées (rangée ou
          liste), tant que la fenêtre peut les porter ; retirées seulement quand
          elle devient vraiment trop basse (homeStatsMode) — le nom et la valeur
          sont déjà dans la ligne du haut, et chaque ligne gagnée garde le
          bouton Lancer visible. */}
      {showStats && (
      <View
        ref={isActive ? statsRef : undefined}
        collapsable={false}
        style={[
          statsCompact ? styles.statsRowCompact : styles.statsRow,
          isReduced ? styles.statsRowReduced : { marginBottom: fit.statsGap },
          isSingleStat && !statsCompact && styles.statsRowSingle,
        ]}
      >
        {timer.stats.map((stat, k) => {
          const editable = stat.editable;
          const tappable = editable && !isMix;
          const onPress = tappable
            ? () => onStatPress(timer.id, stat.key)
            : isMix
            ? onMixEdit
            : undefined;
          const chipStyle = [
            statsCompact ? styles.statChipCompact : styles.statChip,
            isMini && (statsCompact ? styles.statChipCompactMini : styles.statChipMini),
          ];

          if (isActive) {
            return (
              <Animated.View
                key={`stat-${timer.id}-${stat.key}`}
                entering={animateEnter ? popIn(0.9, D.big, 400 + k * 80) : undefined}
                exiting={slideOutY(-12, D.base)}
                style={
                  statsCompact
                    ? styles.statWrapCompact
                    : isSingleStat
                      ? styles.statWrapSingle
                      : { flex: 1 }
                }
              >
                <PressTap
                  disabled={!onPress}
                  onPress={statHold > 0 ? undefined : onPress}
                  tapScale={0.94}
                  onHapticIn={tappable || isMix ? onStatHaptic : undefined}
                  style={[
                    chipStyle,
                    { backgroundColor: t.chipBg },
                    !onPress && styles.statChipStatic,
                  ]}
                >
                  <StatChipContent stat={stat} t={t} editable={editable || isMix} compact={statsCompact} />
                  {statHold > 0 && !!onPress && (
                    <HoldOverlay color={t.primary} radius={SURFACE_RADIUS.tile} duration={statHold} onComplete={onPress} />
                  )}
                </PressTap>
              </Animated.View>
            );
          }
          return (
            <View
              key={`stat-${timer.id}-${stat.key}`}
              style={[
                chipStyle,
                { backgroundColor: t.chipBg },
                !onPress && styles.statChipStatic,
                statsCompact
                  ? styles.statWrapCompact
                  : isSingleStat
                    ? styles.statWrapSingle
                    : { flex: 1 },
              ]}
            >
              <StatChipContent stat={stat} t={t} editable={editable || isMix} compact={statsCompact} />
            </View>
          );
        })}
      </View>
      )}

      {/* (L) Phases — purement informatif : premier bloc sacrifié en mise en
          page réduite, c'est lui qui poussait les réglages hors de l'écran. */}
      {isReduced ? null : isActive ? (
        <>
          <Animated.Text
            key={`phases-label-${timer.id}`}
            entering={animateEnter ? FadeIn.delay(600).duration(D.base) : undefined}
            exiting={FadeOut.duration(D.fast)}
            style={[styles.phasesLabel, { color: t.muted }]}
          >
            Déroulé
          </Animated.Text>
          <Animated.View
            key={`phases-bar-${timer.id}`}
            entering={animateEnter ? FadeIn.delay(650).duration(D.base) : undefined}
            exiting={FadeOut.duration(D.fast)}
            style={[styles.phasesBarWrap, { height: fit.phasesBar }]}
          >
            <PhaseBar segments={phaseBar} active={t.muted} inactive={t.ringInactive} />
          </Animated.View>
        </>
      ) : (
        <>
          <Text style={[styles.phasesLabel, { color: t.muted }]}>Déroulé</Text>
          <View style={[styles.phasesBarWrap, { height: fit.phasesBar }]}>
            <PhaseBar segments={phaseBar} active={t.muted} inactive={t.ringInactive} />
          </View>
        </>
      )}
    </>
  );

  // (V) En mise en page réduite la carte défile. Les seuils ci-dessus font
  // rentrer l'essentiel sans défilement, mais ils ne peuvent pas couvrir
  // toutes les tailles de fenêtre : le défilement garantit que RIEN n'est
  // inatteignable, quelle que soit la hauteur. Défilement vertical dans une
  // FlatList horizontale : axes différents, aucun conflit de geste.
  if (isReduced) {
    return (
      <SoftScrollView
        fadingEdgeLength={SOFT_EDGE}
        style={{ width: cardWidth }}
        contentContainerStyle={[
          styles.card,
          styles.cardReduced,
          styles.cardScroll,
          isMini && styles.cardMini,
        ]}
      >
        {content}
      </SoftScrollView>
    );
  }

  // Le changement de taille (aides disparues) se fait derrière un léger fondu : pas de saut sec.
  return (
    <Animated.View
      style={[styles.card, { width: cardWidth }, roomyOn && styles.cardRoomy, roomyDipStyle]}
    >
      {content}
    </Animated.View>
  );
});

/* ─────────────────────────────────────────────────────────────────
   CooldownPips (U) — usages du jour restants pour les modes limités
   (TABATA/MIX, voir lib/cooldown.js). Purement visuel, aucun texte : une
   rangée de pastilles qui se remplissent, plus un cadenas simple une fois
   verrouillé (déjà affiché sur le cadran par lockOverlay).
   ────────────────────────────────────────────────────────────────*/
function CooldownPips({ cooldown, t, tone, onGoPremium, hideLockedHint = false, flat = false }) {
  if (!cooldown?.limited) return null;

  if (cooldown.isLocked) {
    // En mini le cadenas de la ligne du haut et le bouton Lancer en verre
    // disent déjà « verrouillé » : la pastille Premium serait de la hauteur
    // prise au bouton Lancer.
    if (hideLockedHint) return null;
    return (
      <Button
        variant="glass"
        tone={tone}
        size="sm"
        icon="crown"
        label="DÉBLOQUE AVEC PREMIUM"
        labelStyle={styles.premiumHintText}
        onPress={onGoPremium}
        style={[styles.premiumHint, flat && styles.flatMargin]}
      />
    );
  }

  return (
    <View style={[styles.cooldownRow, cooldown.quota > 8 && styles.cooldownRowDense, flat && styles.flatMargin]}>
      {/* cooldown.quota, pas une constante fixe : varie par mode (TABATA 15,
          MIX 3, lib/cooldown.js). Les pastilles se remplissent une à une au fil
          des lancements de la semaine ; à partir de 9 places l'écart se resserre
          pour que la rangée (TABATA : 15) tienne même en fenêtre étroite. */}
      {Array.from({ length: cooldown.quota }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.cooldownPip,
            {
              borderColor: t.ringInactive,
              backgroundColor: i < cooldown.uses ? t.primary : 'transparent',
            },
          ]}
        />
      ))}
      {/* Aperçu de la conséquence : après ces pastilles, ça se verrouille. */}
      <AppIcon name="crown" size={12} color={t.primary} opacity={0.7} style={styles.cooldownHintIcon} />
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   StreakBadge — flamme + compteur, visible dès STREAK_THRESHOLD lancements
   du timer sur 7 jours glissants (lib/history.js computeHeatCounts). La
   flamme se colore avec la série (StreakFlame, 4 paliers jusqu'à
   EMBER_MAX_HEAT, la même échelle que les braises du fond).
   ────────────────────────────────────────────────────────────────*/
function StreakBadge({ heatCount, isActive, animateEnter, t, timerId }) {
  const content = (
    <>
      <StreakFlame
        heat={heatCount}
        min={STREAK_THRESHOLD}
        max={EMBER_MAX_HEAT}
        outline={t.chipText}
        gradientId={timerId}
      />
      <Text style={[styles.streakCount, { color: t.chipText }]}>{heatCount}</Text>
    </>
  );

  if (isActive) {
    return (
      <Animated.View
        key={`streak-${timerId}`}
        entering={animateEnter ? popIn(0.3, D.slow, 500) : undefined}
        exiting={popOut(1.2, D.base)}
        style={[styles.streakBadge, { backgroundColor: t.chipBg }]}
      >
        {content}
      </Animated.View>
    );
  }
  return (
    <View style={[styles.streakBadge, { backgroundColor: t.chipBg }]}>
      {content}
    </View>
  );
}

function StatChipContent({ stat, t, editable, compact }) {
  // Les stats de type 'seconds' (REPOS/INTERV./TRAVAIL) passent par
  // formatValue pour rester cohérentes avec la roue de sélection : au-delà
  // de 60, "67" + "s" devient "1 min 07" (voir lib/formatters.js). Les
  // autres types (minutes, rounds, infinite, none, computed) gardent
  // l'affichage brut existant, inchangé.
  const fmt = stat.type === 'seconds' ? formatValue(stat.value, stat.type) : null;
  const displayValue = fmt ? fmt.main : stat.value;
  const displayUnit = fmt ? fmt.unit : stat.unit;

  // Mode compact (V) : fenêtre trop étroite pour 2-3 chips côte à côte sans
  // écraser le texte (mode fenêtre flottante Android, voir lib/responsive.js).
  // Layout "ligne de réglage" — label à gauche, valeur à droite — plutôt que
  // le chip carré empilé, pour rester lisible et tapable à pleine largeur.
  if (compact) {
    return (
      <>
        <Text style={[styles.statLabelCompact, { color: t.tertiary }]}>{stat.label}</Text>
        <View style={styles.statValueRow}>
          <Text style={[styles.statValueCompact, { color: t.primary }]} numberOfLines={1}>
            {displayValue}
          </Text>
          {!!displayUnit && (
            <Text style={[styles.statUnit, { color: t.tertiary }]}>{displayUnit}</Text>
          )}
          {editable && (
            <Svg width={7} height={7} viewBox="0 0 7 7" fill="none" style={styles.statChevronCompact}>
              <Path
                d="M1 2l2.5 3L6 2"
                stroke={t.tertiary}
                strokeWidth={1.3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          )}
        </View>
      </>
    );
  }

  return (
    <>
      <View style={styles.statLabelRow}>
        <Text style={[styles.statLabel, { color: t.tertiary }]}>{stat.label}</Text>
        {editable && (
          <Svg width={7} height={7} viewBox="0 0 7 7" fill="none">
            <Path
              d="M1 2l2.5 3L6 2"
              stroke={t.tertiary}
              strokeWidth={1.3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        )}
      </View>
      <View style={styles.statValueRow}>
        <Text style={[styles.statValue, { color: t.primary }]} numberOfLines={1}>
          {displayValue}
        </Text>
        {!!displayUnit && (
          <Text style={[styles.statUnit, { color: t.tertiary }]}>{displayUnit}</Text>
        )}
      </View>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────
   (F) Breathing ring — scale [1, 1.008, 1] loop sur card active
   ────────────────────────────────────────────────────────────────*/
function BreathingRing({ isActive, t, timerId, size = 320, gap = 24, innerRef, children }) {
  const scale = useSharedValue(1);
  // Mode allégé (lib/lightMode.js) : respiration deux fois plus lente au niveau 1, arrêtée
  // au niveau 2 (`null`). À 0,8 % d'amplitude, l'arrêt ne se voit pas.
  const factor = slowFactor(useLightLevel());
  // Arrêtée quand l'accueil est caché sous une autre page (lot 11, fluidité, 25/12/2026). Seule la carte active respire et
  // écoute le focus : les autres anneaux ne se refont pas à chaque navigation.
  const screenOn = useScreenActive(isActive);

  useEffect(() => {
    if (isActive && screenOn && factor != null) {
      scale.value = withRepeat(
        withSequence(
          withTiming(1.008, { duration: 1750 * factor, easing: easeInOut }),
          withTiming(1, { duration: 1750 * factor, easing: easeInOut })
        ),
        -1,
        false
      );
    } else {
      scale.value = withTiming(1, { duration: D.base });
    }
    return () => cancelAnimation(scale);
  }, [isActive, screenOn, factor]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      ref={innerRef}
      collapsable={false}
      style={[styles.ringWrap, { width: size, height: size, marginBottom: gap }, animStyle]}
    >
      <TickRing
        progress={0.75}
        size={size}
        colorActive={t.ringActive}
        colorInactive={t.ringInactive}
        lit={isActive}
      />
      {children}
    </Animated.View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   (M+N+O) Bottom bar — indicators + CTA + hint
   ────────────────────────────────────────────────────────────────*/
function BottomBar({ ctaRef, timers, activeIndex, active, tokens, cooldown, onOpenModePicker, onLaunch, isLaunching, dotsReveal, ctaReveal, hintReveal, hintsStyle, dotsStyle, dotsOn, hintsGone, dotsGone }) {
  // Mode pluie « orage » : maintenir le bouton Lancer au lieu de le toucher.
  const { settings: rainSettings } = useSettings();
  const launchHold = holdDurations(rainSettings.rainMode).launch;
  const [ctaSize, setCtaSize] = useState({ w: 0, h: 0 });
  // Ambiance du moment (null avec le réglage « Aucune ») : teinte les points de
  // pagination ; lue ici une seule fois pour les cinq points.
  const { ambiance } = useAmbiance();
  const isLocked = !!cooldown?.isLocked;
  // (V) En fenêtre courte, chaque bloc compte : le rappel de swipe part en
  // premier (le geste s'apprend au premier essai, les points restent) et le
  // bouton se resserre — mais jamais sous 44 px, sinon il devient imprécis.
  const level = useLayoutLevel();
  const isMini = level === 'mini';
  const isReduced = isMini || level === 'compact';
  // Fenêtre minuscule (< 380 dp de haut) : même les points de pagination
  // partent, il ne reste que le bouton Lancer — il doit TOUJOURS être visible.
  const { height: windowH } = useWindowSize();
  const isTiny = windowH < 380;
  // Verrouillé (cooldown / Premium) : du verre au lieu de la couleur du mode,
  // avec la couronne — il reste appuyable (il ouvre Premium ou le cramage).
  const ctaVariant = isLocked ? 'glass' : 'accent';
  const ctaTone = isLocked ? 'light' : active.textMode;
  const ctaTextColor = isLocked
    ? 'rgba(255,255,255,0.72)'
    : buttonRecipe({ variant: ctaVariant, tone: ctaTone, color: active.color }).textColor;

  // (O) Flèche de lecture qui pulse horizontalement : PlayArrow (plus haut).

  // (Q7) Bottom bar fade quand isLaunching
  const fade = useSharedValue(1);
  useEffect(() => {
    fade.value = withTiming(isLaunching ? 0 : 1, { duration: D.base });
  }, [isLaunching]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  return (
    <Animated.View
      entering={slideInY(80, D.slow, 300)}
      pointerEvents={isLaunching ? 'none' : 'auto'}
    >
      <Animated.View style={[styles.bottomBar, isReduced && styles.bottomBarReduced, fadeStyle]}>
      {/* (N) Indicators dots — tap = aperçu des 5 formats (ModePickerSheet),
          appui long sur un point = explication de CE format sans quitter
          l'écran (IndicatorDot). Le saut direct par simple tap a été retiré
          (demande utilisateur, v14.15.0) : glisser le carrousel reste le
          moyen le plus rapide pour qui connaît déjà les formats. */}
      {/* Chez un habitué (60 jours et plus, lib/homeHintsShape.js) les points s'effacent : la place
          reste, le bouton Lancer ne bouge pas, et ils ne répondent plus au toucher. */}
      {!isTiny && !dotsGone && (
        <Animated.View style={dotsStyle} pointerEvents={dotsOn ? 'auto' : 'none'}>
        <Animated.View style={[styles.indicatorRow, isReduced && styles.indicatorRowReduced, dotsReveal]}>
          {timers.map((timer, i) => (
            <IndicatorDot
              key={timer.id}
              timer={timer}
              isActive={i === activeIndex}
              tokens={tokens}
              onPress={onOpenModePicker}
              index={i}
            />
          ))}
        </Animated.View>
        </Animated.View>
      )}

      {/* (O) CTA Lancer — capsule de lib/buttonTokens.js (couleur du mode en
          dégradé, liseré, lueur à sa couleur, reflet qui le traverse).
          La View mesurée (ctaRef) sert à LaunchTransition, qui part de la
          position exacte du bouton : collapsable={false} pour qu'Android ne
          l'aplatisse pas (measureInWindow échouerait). */}
      <Animated.View style={ctaReveal}>
      {/* Forme (15/12/2026 : « il fait un vrai contraste sur ce qu'on a mis en place ») : une
          capsule centrée plus courte au lieu d'une barre pleine largeur. Même couleur du mode
          (on le repère toujours au premier coup d'œil), moins de masse claire en bas d'écran.
          En fenêtre réduite il reprend toute la largeur (la place manque). La transition de
          lancement part de cette vue mesurée : elle suit la nouvelle forme d'elle-même. */}
      <View
        ref={ctaRef}
        collapsable={false}
        style={isReduced ? null : styles.ctaShape}
        onLayout={(e) => setCtaSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        <Button
          variant={ctaVariant}
          tone={ctaTone}
          color={active.color}
          size={isReduced ? 'md' : 'lg'}
          fullWidth
          ambientRim
          onPress={launchHold > 0 ? () => {} : onLaunch}
          accessibilityLabel={`Lancer ${active.name}`}
          icon={
            isLocked ? (
              <AppIcon name="crown" size={15} color={ctaTextColor} />
            ) : (
              <PlayArrow color={ctaTextColor} />
            )
          }
        >
          <Animated.Text
            key={`cta-${active.name}`}
            entering={slideInY(10, 250, 0)}
            exiting={slideOutY(-10, 200)}
            style={[styles.ctaText, { color: ctaTextColor }]}
          >
            Lancer {active.name}
          </Animated.Text>
        </Button>
        {launchHold > 0 && (
          <HoldOverlay
            width={ctaSize.w}
            height={ctaSize.h}
            radius={ctaSize.h / 2}
            color={ctaTextColor}
            duration={launchHold}
            onComplete={() => onLaunch()}
          />
        )}
      </View>
      </Animated.View>

      {!isMini && !hintsGone && (
        <Animated.View style={hintsStyle} pointerEvents="none">
          <Animated.Text style={[styles.hint, isReduced && styles.hintReduced, { color: tokens.muted }, hintReveal]}>
            ← Glisse ou tape pour explorer →
          </Animated.Text>
        </Animated.View>
      )}
      </Animated.View>
    </Animated.View>
  );
}

// Opacité des points inactifs teintés par l'ambiance (accent de l'ambiance au lieu
// du gris). Un seul réglage à ajuster si le rendu sur téléphone paraît trop discret
// ou trop vif (la maquette Pager.dc.html les montre en accent plein).
const AMBIENT_DOT_ALPHA = 0.6;

function IndicatorDot({ timer, isActive, tokens, onPress, ambiance, index }) {
  const haptic = useHaptic();
  const w = useSharedValue(isActive ? 24 : 4);
  // Aperçu au maintien : nom + description de CE format, sans quitter Home
  // ni ouvrir ModePickerSheet — le geste rapide pour qui veut juste vérifier
  // avant de swiper (demande utilisateur, v14.15.0). RN n'appelle jamais
  // onPress après onLongPress sur le même geste : un relâchement après tenue
  // ne rouvre donc pas aussi l'aperçu des 5 formats.
  const [tooltip, setTooltip] = useState(false);

  useEffect(() => {
    w.value = withSpring(isActive ? 24 : 4, springBouncy);
  }, [isActive]);

  const animStyle = useAnimatedStyle(() => ({
    width: w.value,
  }));

  return (
    <Pressable
      onPress={onPress}
      onLongPress={() => {
        haptic.light();
        setTooltip(true);
      }}
      delayLongPress={320}
      onPressOut={() => setTooltip(false)}
      hitSlop={10}
    >
      {tooltip && (
        <Animated.View
          entering={FadeIn.duration(120)}
          exiting={FadeOut.duration(120)}
          style={styles.dotTooltipWrap}
          pointerEvents="none"
        >
          <View style={[styles.dotTooltip, { backgroundColor: tokens.chipBg }]}>
            <Text style={[styles.dotTooltipName, { color: tokens.primary }]}>{timer.name}</Text>
            <Text style={[styles.dotTooltipText, { color: tokens.tertiary }]}>{timer.full}</Text>
          </View>
        </Animated.View>
      )}
      {ambiance ? (
        <AmbientDot w={w} isActive={isActive} index={index} tokens={tokens} ambiance={ambiance} />
      ) : (
        <Animated.View
          style={[
            styles.indicatorDot,
            {
              backgroundColor: isActive ? tokens.primary : tokens.ringInactive,
            },
            animStyle,
          ]}
        />
      )}
    </Pressable>
  );
}

// Le point avec une ambiance de saison (maquette Pager.dc.html). Points inactifs à la
// couleur de l'ambiance ; le point actif (la pastille allongée) glisse de l'encre du
// mode vers cette couleur. Réactifs au glissé du carrousel, via le vent
// (`ambianceWind`, lissé par un ressort : retour avec un petit rebond au relâché) :
// la pastille s'étire vers le doigt, les autres points ondulent à peine. Tout est
// transform sur le fil d'interface — l'étirement est un scaleX (pas de mise en page
// refaite à chaque image) ; la largeur animée au changement de page reste celle d'avant.
function AmbientDot({ w, isActive, index, tokens, ambiance }) {
  const wind = useDerivedValue(() =>
    withSpring(
      Math.max(-AMBIANCE_WIND_MAX, Math.min(AMBIANCE_WIND_MAX, ambianceWind.value)),
      WIND_SPRING
    )
  );
  const style = useAnimatedStyle(() => {
    const v = wind.value;
    if (isActive) {
      const stretch = Math.min(Math.abs(v) * 0.12, 14);
      const sign = v < 0 ? -1 : 1;
      // Étirement de `stretch` dp, réparti des deux côtés (scaleX), puis décalé de
      // stretch / 2 vers le doigt : un bord reste en place, l'autre part vers le doigt.
      return {
        width: w.value,
        transform: [{ translateX: (sign * stretch) / 2 }, { scaleX: 1 + stretch / Math.max(w.value, 1) }],
      };
    }
    const k = Math.min(Math.abs(v) / 200, 1);
    return {
      width: w.value,
      transform: [{ translateY: Math.sin(index * 1.7 + 0.6) * k * 2.6 }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.indicatorDot,
        styles.indicatorDotClip,
        {
          backgroundColor: isActive ? tokens.primary : ambiance.accent,
          opacity: isActive ? 1 : AMBIENT_DOT_ALPHA,
        },
        style,
      ]}
    >
      {isActive ? (
        <LinearGradient
          colors={[tokens.primary, ambiance.accent]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </Animated.View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   (S) Picker modal — wheel picker pour stat éditable
   ────────────────────────────────────────────────────────────────*/
function PickerSheet({ stat, accentColor, textMode, onClose, onValidate, screenH }) {
  // Le brouillon n'est lu qu'à « Valider » : une ref, pas un état. Avec un état,
  // chaque cran de la roue refaisait toute la feuille (flou, animations, bouton).
  const draftRef = useRef(stat.value);
  const setDraft = useCallback((v) => {
    draftRef.current = v;
  }, []);
  // La feuille est hors SafeAreaView : elle ajoute elle-même la barre de
  // navigation Android, sinon son bas passait dessous en navigation 3 boutons.
  const insets = useSafeAreaInsets();

  // AMRAP (durée en minutes) : un bouton bascule de la roue au clavier numérique
  // du système, plus rapide quand on sait déjà la durée voulue. La feuille
  // remonte avec le clavier (même mécanique que BottomSheet keyboardAware).
  const canType = stat.type === 'minutes' || stat.type === 'seconds' || stat.type === 'rounds';
  const [typing, setTyping] = useState(false);
  // Saisie hors limites : « Enregistrer » attend (sinon on gardait l'ancien nombre sans le dire).
  const [invalid, setInvalid] = useState(false);
  const haptic = useHaptic();
  const openKeyboard = () => {
    haptic.light();
    setInvalid(false);
    setTyping(true);
  };
  const keyboardHeight = useKeyboardHeight();
  const lift = useDerivedValue(() => Math.max(0, keyboardHeight.value - insets.bottom - 12));

  // (V) La feuille grandit vers le haut sans limite (sheetRoot en
  // justifyContent:'flex-end'). Son empilement complet réclame ~490 dp :
  // en fenêtre courte elle sortait par le haut, la roue se retrouvait
  // derrière la barre de statut et le rappel « fais défiler » par-dessus
  // le bouton Lancer. Même piège que BottomSheet/UpdateSheet, autre
  // composant. On réduit donc le contenu au lieu de le laisser déborder.
  const level = useLayoutLevel();
  const isMini = level === 'mini';
  const isReduced = isMini || level === 'compact';
  // 3 valeurs au lieu de 5 : ~104 dp gagnés, l'essentiel du débordement.
  const wheelItems = isReduced ? 3 : 5;

  // (V) Roues en secondes (TABATA travail/repos, EMOM intervalle, BASIC
  // repos) : incréments progressifs — seconde par seconde sous 30s, puis
  // paliers qui s'élargissent pour défiler vite au-delà (lib/timeRanges.js).
  // Le reste (tours, minutes d'AMRAP) garde le pas de 1, ce qui a du sens
  // pour un compte entier de tours ou une durée d'endurance en minutes.
  const values =
    stat.type === 'seconds'
      ? getTimeRange(stat.range[0], stat.range[1], stat.value)
      : Array.from(
          { length: stat.range[1] - stat.range[0] + 1 },
          (_, i) => stat.range[0] + i
        );

  const translateY = useSharedValue(screenH);
  const backdropOpacity = useSharedValue(0);

  // Retour d'Android : du clavier à la roue, puis la feuille se ferme (il quittait l'application).
  const backRef = useRef(null);
  backRef.current = () => {
    if (typing) {
      Keyboard.dismiss();
      setTyping(false);
    } else handleClose();
  };
  useEffect(() => {
    backdropOpacity.value = withTiming(1, { duration: D.big, easing: easeImpact });
    translateY.value = withSpring(0, springSheet);
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const handleClose = () => {
    Keyboard.dismiss();
    backdropOpacity.value = withTiming(0, { duration: D.base });
    translateY.value = withTiming(screenH, { duration: D.base, easing: easeImpact }, (done) => {
      if (done) runOnJS(onClose)();
    });
  };

  const handleValidate = () => {
    Keyboard.dismiss();
    backdropOpacity.value = withTiming(0, { duration: D.base });
    translateY.value = withTiming(screenH, { duration: D.base, easing: easeImpact }, (done) => {
      if (done) runOnJS(onValidate)(draftRef.current);
    });
  };

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value - lift.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  return (
    <View style={styles.sheetRoot}>
      <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
        <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={styles.sheetDim} />
      </Animated.View>
      <Pressable style={styles.sheetTap} onPress={handleClose} />

      <Animated.View
        style={[
          styles.sheet,
          isReduced && styles.sheetReduced,
          { paddingBottom: insets.bottom + (isReduced ? 8 : BOTTOM_GAP) },
          // Ceinture : même bien dimensionnée, la feuille ne doit jamais
          // pouvoir sortir de l'écran par le haut.
          { maxHeight: Math.round(screenH * 0.94) },
          sheetStyle,
        ]}
      >
        <Animated.View
          entering={FadeIn.delay(100).duration(D.base).easing(easeImpact).withInitialValues({
            transform: [{ scaleX: 0.3 }],
          })}
          style={styles.sheetHandleWrap}
        >
          <View style={styles.sheetHandle} />
        </Animated.View>

        <Animated.View
          entering={slideInY(20, D.slow, 150)}
          style={[styles.pickerHeader, isReduced && styles.pickerHeaderReduced]}
        >
          {/* Le titre porte déjà le réglage concerné : le kicker est le
              premier texte sacrifié quand la hauteur manque. */}
          {!isReduced && <Text style={styles.pickerKicker}>MODIFIER</Text>}
          <Text style={styles.pickerTitle}>{stat.label}</Text>
        </Animated.View>

        <Animated.View
          entering={popIn(0.9, D.slow, 200)}
          style={[styles.pickerWheelWrap, isReduced && styles.pickerWheelWrapReduced]}
        >
          {typing && stat.type === 'minutes' ? (
            <DurationKeypad
              seconds={draftRef.current * 60}
              maxMinutes={stat.range[1]}
              minTotalSeconds={stat.range[0] * 60}
              color={accentColor || '#FFFFFF'}
              // Une saisie en cours (« 1 » avant « 12 ») ne remplace le réglage
              // que si elle est dans les bornes.
              onChange={(total, valid) => {
                setInvalid(!valid);
                if (valid) setDraft(Math.round(total / 60));
              }}
              onSubmit={handleValidate}
            />
          ) : typing ? (
            // Secondes (travail, repos, intervalle) et tours : un seul nombre.
            <NumberKeypad
              value={draftRef.current}
              min={stat.range[0]}
              max={stat.range[1]}
              unit={stat.type === 'seconds' ? 's' : ''}
              color={accentColor || '#FFFFFF'}
              onChange={(n, valid) => {
                setInvalid(!valid);
                if (valid) setDraft(n);
              }}
              onSubmit={handleValidate}
            />
          ) : (
            <WheelPicker
              values={values}
              selectedValue={draftRef.current}
              type={stat.type}
              accentColor={accentColor || '#FFFFFF'}
              onChange={setDraft}
              visibleItems={wheelItems}
              onPressSelected={canType ? openKeyboard : undefined}
            />
          )}
          {typing && (
            <Button
              variant="ghost"
              size="sm"
              // La feuille est toujours sombre : texte clair même sur TABATA (textMode 'dark').
              tone="light"
              icon="back"
              label="Revenir à la roue"
              onPress={() => {
                Keyboard.dismiss();
                setInvalid(false);
                setTyping(false);
              }}
              style={styles.pickerKeypadBtn}
            />
          )}
        </Animated.View>

        <Animated.View entering={slideInY(20, D.slow, 300)}>
          <Button
            variant="accent"
            color={accentColor || '#FFFFFF'}
            tone={textMode}
            size={isReduced ? 'md' : 'lg'}
            icon="check"
            label="Enregistrer"
            fullWidth
            disabled={invalid}
            onPress={handleValidate}
          />
        </Animated.View>

        {/* Le rappel disparaît en mini : la roue est alors le seul élément
            au-dessus du bouton, le geste est évident. */}
        {!isMini && !typing && (
          <Animated.Text
            entering={FadeIn.delay(500).duration(D.base)}
            style={[styles.sheetFooter, isReduced && styles.sheetFooterReduced]}
          >
            {canType ? 'Touche le chiffre pour l’écrire' : 'Fais défiler pour choisir'}
          </Animated.Text>
        )}
      </Animated.View>
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   Styles
   ────────────────────────────────────────────────────────────────*/
const styles = StyleSheet.create({
  root: { flex: 1 },
  // Message « séance récupérée » : au-dessus du bouton Lancer, jamais dessus.
  recoveredToastWrap: { position: 'absolute', left: 16, right: 16, bottom: 132, height: 56 },
  safe: { flex: 1 },
  list: { flex: 1 },

  // Status bar (B)
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingTop: 4,
    paddingBottom: 4,
  },
  statusText: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 1.1,
  },
  statusRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  statusDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },

  // Top bar (C)
  // Point d'alerte (demandes de suivi) posé sur le coin du bouton Profil, avec un liseré sombre.
  requestDot: { position: 'absolute', top: 2, right: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FF4F64', boxShadow: '0 0 0 2px #0B0B0E' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 4,
  },
  tag: {
    fontFamily: fonts.sansSemibold,
    fontSize: 11,
    letterSpacing: 3.3,
    textTransform: 'uppercase',
  },

  // Card
  card: {
    // width fourni en inline par TimerCard (prop cardWidth = rootW mesuré).
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  description: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 2.75,
    textTransform: 'uppercase',
    marginBottom: 16,
    textAlign: 'center',
  },

  // Ring + hero
  ringOuter: {
    position: 'relative',
  },
  ringOuterLocked: {
    opacity: 0.35,
  },
  lockOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 320,
    height: 320,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Couleurs de proBadge / premiumHint : tokens passés en ligne (TimerCard,
  // CooldownPips), pour suivre le texte noir de TABATA.
  proBadge: {
    position: 'absolute',
    top: SPACE.sm,
    left: SPACE.xs,
    borderRadius: 999,
    paddingHorizontal: SPACE.md,
    paddingVertical: 6,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  proBadgeText: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 10,
    letterSpacing: 1.5,
  },
  cooldownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  // Beaucoup de places (TABATA : 15) : 15 × 8 dp + 14 × 5 dp = 190 dp, au lieu de 232.
  cooldownRowDense: {
    gap: 5,
  },
  // Emplacement fixe des places gratuites (bouton « Débloque » = 36 dp).
  cooldownSlot: {
    height: 44,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flatMargin: {
    marginBottom: 0,
  },
  descriptionSlot: {
    height: 32,
    width: '100%',
    justifyContent: 'center',
    marginBottom: 16,
  },
  descriptionFull: {
    marginBottom: 0,
    lineHeight: 16,
  },
  // Aides disparues (lib/homeHintsShape.js) : la carte centre son contenu dans la hauteur
  // disponible, au lieu de laisser tout le vide en bas.
  roomySpacer: {
    height: 8,
  },
  cardRoomy: {
    justifyContent: 'center',
    paddingTop: 0,
  },
  cooldownPip: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  cooldownHintIcon: {
    marginLeft: 4,
  },
  premiumHint: {
    alignSelf: 'center',
    marginBottom: 16,
  },
  premiumHintText: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 11,
    letterSpacing: 1.2,
  },
  ember: {
    position: 'absolute',
  },
  ringWrap: {
    width: 320,
    height: 320,
    marginBottom: 24,
  },
  holdOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 320,
    height: 320,
  },
  streakBadge: {
    position: 'absolute',
    top: SPACE.sm,
    right: SPACE.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.xs,
    paddingHorizontal: SPACE.md,
    paddingVertical: 6,
    borderRadius: 999,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  streakCount: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
  },
  ringCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroUnit: {
    fontFamily: fonts.sansSemibold,
    fontSize: 11,
    letterSpacing: 3.3,
    textTransform: 'uppercase',
    marginBottom: SPACE.sm,
  },
  heroNumber: {
    fontFamily: fonts.display,
    letterSpacing: -5,
    includeFontPadding: false,
    textAlign: 'center',
  },
  timerName: {
    fontFamily: fonts.sansBold,
    fontSize: 22,
    letterSpacing: -0.44,
    marginTop: 8,
  },

  // Stats
  // Respiration (11/12) : cases sans contour, verre doux (fond du jeton + reflet d'un pixel),
  // rayon des tuiles, plus d'air entre elles.
  statsRow: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 320,
    gap: SPACE.md,
    marginBottom: SPACE.xl,
  },
  statsRowSingle: {
    justifyContent: 'center',
  },
  statWrapSingle: {
    width: 150,
  },
  statChip: {
    paddingVertical: SPACE.md,
    paddingHorizontal: SPACE.sm,
    borderRadius: SURFACE_RADIUS.tile,
    boxShadow: SURFACE_HIGHLIGHT,
    alignItems: 'center',
  },
  // Case qu'on ne peut pas toucher (TOTAL de l'EMOM : calculé, pas réglable) :
  // atténuée, pour qu'on ne cherche pas à la régler.
  statChipStatic: {
    opacity: 0.5,
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.xs,
    marginBottom: SPACE.xs,
  },
  statLabel: {
    fontFamily: fonts.sansSemibold,
    fontSize: 10,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  statValue: {
    fontFamily: fonts.monoBold,
    fontSize: 17,
  },
  statUnit: {
    fontFamily: fonts.monoRegular,
    fontSize: 12,
    marginLeft: 2,
  },

  // (V) Mise en page réduite — voir lib/responsive.js
  descriptionReduced: {
    marginBottom: 12,
  },
  miniHero: {
    width: '100%',
    maxWidth: 320,
    marginBottom: SPACE.lg,
  },
  // flexWrap : dans une fenêtre très étroite, nom + valeur + unité ne tiennent
  // plus sur une ligne — ils passent à la ligne au lieu de sortir de l'écran.
  miniHeroRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 10,
    rowGap: 2,
  },
  miniTimerName: {
    fontFamily: fonts.sansBold,
    fontSize: 20,
    letterSpacing: -0.4,
  },
  miniDivider: {
    width: 1,
    height: 22,
  },
  miniHeroNumber: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1.5,
    includeFontPadding: false,
  },
  miniHeroUnit: {
    fontFamily: fonts.sansSemibold,
    fontSize: 10,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  miniHoldTrack: {
    height: 2,
    borderRadius: 1,
    marginTop: 8,
    overflow: 'hidden',
  },
  miniHoldFill: {
    height: 2,
    borderRadius: 1,
  },
  statsRowReduced: {
    marginBottom: 4,
    gap: 6,
  },
  cardReduced: {
    paddingTop: 6,
  },
  // Mini : il ne reste que le nom, la valeur et (verrouillé) le cadenas —
  // centrés dans la hauteur dispo plutôt que collés en haut.
  cardMini: {
    justifyContent: 'center',
  },
  // contentContainerStyle du ScrollView : flexGrow (pas flex) pour que le
  // contenu court reste en haut au lieu d'être étiré, et que le contenu
  // long puisse dépasser — c'est ce dépassement qui rend le défilement utile.
  cardScroll: {
    flexGrow: 1,
    width: '100%',
    paddingBottom: 10,
  },
  bottomBarReduced: {
    paddingTop: 2,
    paddingBottom: 4,
  },
  indicatorRowReduced: {
    marginBottom: 8,
  },
  hintReduced: {
    marginTop: 6,
  },

  // (V) Stats — mode compact (fenêtre trop étroite pour des chips en row,
  // voir TimerCard/statsCompact). Une ligne de réglage par stat, pleine
  // largeur : label à gauche, valeur à droite — jamais écrasé.
  statsRowCompact: {
    flexDirection: 'column',
    width: '100%',
    maxWidth: 320,
    gap: SPACE.sm,
    marginBottom: SPACE.xl,
  },
  statWrapCompact: {
    width: '100%',
  },
  statChipCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingVertical: SPACE.lg,
    paddingHorizontal: SPACE.lg,
    borderRadius: SURFACE_RADIUS.tile,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  // Mini : mêmes cases, resserrées pour que la rangée / la liste tienne dans une fenêtre basse.
  statChipMini: {
    paddingVertical: 7,
    paddingHorizontal: 6,
  },
  statChipCompactMini: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  statLabelCompact: {
    fontFamily: fonts.sansSemibold,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  statValueCompact: {
    fontFamily: fonts.monoBold,
    fontSize: 17,
  },
  statChevronCompact: {
    marginLeft: 8,
  },

  // Phases
  phasesLabel: {
    fontFamily: fonts.sansSemibold,
    fontSize: 9,
    letterSpacing: 2.25,
    textTransform: 'uppercase',
    marginBottom: 8,
    textAlign: 'center',
  },
  phasesBarWrap: {
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
  },

  // Bottom bar
  bottomBar: {
    paddingHorizontal: 24,
    paddingBottom: 8,
    paddingTop: 8,
  },
  // Bouton Lancer : capsule centrée, plus courte que la barre pleine largeur d'avant.
  ctaShape: {
    alignSelf: 'center',
    width: '68%',
    minWidth: 220,
    maxWidth: '100%',
  },
  indicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
    marginBottom: 16,
    height: 12,
  },
  indicatorDot: {
    height: 4,
    borderRadius: 2,
  },
  // Point teinté par l'ambiance : le dégradé du point actif est découpé à la pastille.
  indicatorDotClip: {
    overflow: 'hidden',
  },
  // Boîte large et invisible (déborde largement du point, minuscule) pour que
  // le contenu, lui de taille naturelle, puisse se centrer dessus sans être
  // écrasé à 4-24px de large (technique : bornes gauche/droite loin du point,
  // alignItems centre le contenu réel à l'intérieur).
  dotTooltipWrap: {
    position: 'absolute',
    bottom: 14,
    left: -120,
    right: -120,
    alignItems: 'center',
  },
  dotTooltip: {
    maxWidth: 240,
    borderRadius: SPACE.lg,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  dotTooltipName: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    letterSpacing: 0.5,
    marginBottom: SPACE.xs,
  },
  dotTooltipText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 16,
  },
  // Même typo que le label d'un Button lg : le morph reprend ce texte tel quel.
  ctaText: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 16,
    letterSpacing: -0.1,
    includeFontPadding: false,
  },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 10,
    letterSpacing: 2.5,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: 12,
  },

  // Sheet (R + S)
  sheetRoot: {
    ...StyleSheet.absoluteFill,
    zIndex: 80,
    justifyContent: 'flex-end',
  },
  sheetDim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheetTap: {
    flex: 1,
  },
  // Plus de liseré dur en haut : le reflet d'un pixel du verre doux le remplace.
  sheet: {
    // Opaque : l'écran derrière se lisait à travers (le total et des bandes sombres).
    backgroundColor: '#0A0A0A',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: SPACE.md,
    paddingHorizontal: SPACE.xl,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  sheetHandleWrap: {
    alignItems: 'center',
    marginBottom: SPACE.lg,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.30)',
  },
  sheetFooter: {
    fontFamily: fonts.sansMedium,
    fontSize: 10,
    letterSpacing: 2.5,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.40)',
    textAlign: 'center',
    marginTop: 18,
  },
  // (V) Feuille de sélection en fenêtre réduite — voir PickerSheet
  sheetReduced: {
    paddingTop: 8,
  },
  pickerHeaderReduced: {
    marginBottom: 10,
  },
  pickerWheelWrapReduced: {
    marginBottom: 12,
  },
  sheetFooterReduced: {
    marginTop: 10,
  },

  // Picker
  pickerHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  pickerKicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: SPACE.sm,
  },
  pickerTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 24,
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  pickerWheelWrap: {
    marginBottom: 24,
  },
  pickerKeypadBtn: {
    alignSelf: 'center',
    marginTop: SPACE.sm,
  },
});
