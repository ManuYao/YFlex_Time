import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  BackHandler,
  AppState,
  Pressable,
} from 'react-native';
import { beginSessionDraft, saveSessionDraft, clearSessionDraft } from '../lib/sessionDraft';
import { goHomeClean } from '../lib/navigation';
import PressTap from '../components/common/PressTap';
import HoldOverlay from '../components/common/HoldOverlay';
import QuickWeightSheet from '../components/common/QuickWeightSheet';
import ConfirmSheet from '../components/common/ConfirmSheet';
import PhaseBar from '../components/common/PhaseBar';
import { setTagWeightByRef } from '../lib/planning';
import { findProgressionAdvice } from '../lib/progression';
import { useSettings } from '../contexts/SettingsContext';
import { holdDurations } from '../lib/rainMode';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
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
  FadeIn,
  FadeOut,
  useReducedMotion,
} from 'react-native-reanimated';

import GradientBackground from '../components/common/GradientBackground';
import TickRing from '../components/common/TickRing';
import LongPressButton from '../components/common/LongPressButton';
import AppIcon from '../components/common/AppIcon';
import IconButton from '../components/common/IconButton';
import PulseGlow from '../components/common/PulseGlow';
import { useLightLevel, slowFactor, applyLightPending } from '../lib/lightMode';
import TutorialCoach from '../components/common/TutorialCoach';
import { useTimers } from '../contexts/TimersContext';
import { buildTutorialTimer, coachStepFor } from '../lib/tutorialShape';
import { computeState, skipToNextPhaseElapsed } from '../lib/timer-engine';
import {
  applyOrder,
  buildSessionRows,
  canReorderNow,
  moveUpcoming,
  orderOf,
} from '../lib/mixReorder';
import MixSessionSheet from '../components/common/MixSessionSheet';
import { voiceSnapshot } from '../lib/voiceCues';
import { getTokens } from '../lib/tokens';
import { fonts } from '../lib/fonts';
import { formatDuration } from '../lib/formatters';
import { restGradient, blendGradients, shiftLightness } from '../lib/phase-colors';
import { TIMERS } from '../lib/timers-config';
import { useTimer } from '../hooks/useTimer';
import {
  useUiScale,
  scaled,
  useLayoutLevel,
  useLayoutSize,
  useWindowSize,
  runTier,
  isSlimTopBar,
  controlsScale,
} from '../lib/responsive';
import {
  MICRO_AUTOHIDE_MS,
  MICRO_TRACKING,
  embeddedControlsScale,
  microDigitsSize,
  microInfoHeight,
  microShowsLabels,
  microShowsReturn,
  microTimeText,
} from '../lib/windowTiers';
import { useHaptic } from '../hooks/useHaptic';
import { useWakeLock } from '../hooks/useWakeLock';
import { useSound } from '../hooks/useSound';
import { tickVoiceCoach, speakEnd, speakCues, stopVoiceCoach, releaseVoiceSoon, noteVoiceSkip, cutVoice } from '../lib/voiceCoach';
import { loadCooldownMap, saveCooldownMap, consumeLaunch } from '../lib/cooldown';
import { loadIsPremium } from '../lib/premium';
import { haptic as hapticOnce } from '../hooks/useHaptic';

// Une séance TABATA / MIX ne compte dans le quota gratuit de la semaine qu'après
// 40 s de chrono : un retour brusque au tout début ne coûte rien.
const QUOTA_VALIDATE_AFTER_S = 40;
import {
  TIMER_ACTIONS,
  onTimerNotificationAction,
  startTimerNotification,
  stopTimerNotification,
  updateTimerNotification,
} from '../lib/timerNotification';

// Maintien sur l'anneau pour ouvrir « Ma séance » : 2 s (même durée dans tous les modes
// pluie, c'est un menu, pas une commande de séance).
const SESSION_HOLD_MS = 2000;

// Reset et Retour : au-delà de cette part de la séance (0 à 1), l'appui demande confirmation.
const CONFIRM_FROM = 0.3;

const easeImpact = Easing.bezier(0.22, 1, 0.36, 1);
const springEnergetic = { stiffness: 380, damping: 22, mass: 1 };

export default function Running() {
  const router = useRouter();
  const { timerId, tutorial } = useLocalSearchParams();
  const haptic = useHaptic();
  const sound = useSound();
  const insets = useSafeAreaInsets();
  const { timers } = useTimers();

  // Chrono de TEST du tutoriel (lib/tutorialShape.js) : le vrai écran, avec un
  // BASIC aux réglages du test. Il n'écrit rien (ni historique, ni quota) et ne
  // démarre pas le service de notification ; la fin de séance renvoie au tour
  // guidé au lieu de l'écran de fin.
  const isTutorial = tutorial === '1';
  const baseTimer = timers.find((t) => t.id === timerId) ?? timers[0];
  // MIX réorganisé en séance (« Ma séance », lib/mixReorder.js) : liste d'ids dans l'ordre
  // joué, ou null tant que rien n'a bougé. Les blocs d'avant le bloc courant ne changent
  // jamais, donc le temps écoulé reste exact pour le moteur.
  const [mixOrder, setMixOrder] = useState(null);
  const timer = useMemo(() => {
    if (isTutorial) return buildTutorialTimer(baseTimer);
    if (mixOrder && baseTimer?.id === 'mix' && baseTimer._mix) {
      const original = baseTimer._mix.blocks || [];
      const blocks = applyOrder(original, mixOrder);
      if (blocks !== original) return { ...baseTimer, _mix: { ...baseTimer._mix, blocks } };
    }
    return baseTimer;
  }, [isTutorial, baseTimer, mixOrder]);
  // Mémoïsé : getTokens renvoie un objet NEUF à chaque appel, ce qui défaisait la
  // protection (React.memo) de tous les enfants qui le reçoivent. L'écran se
  // redessine 10 fois par seconde (tick de 100 ms) : voir RunBackdrop, RunCenter,
  // TopBar, BottomControls… qui ne se redessinent plus que si LEURS valeurs changent.
  const t = useMemo(() => getTokens(timer.textMode), [timer.textMode]);

  // Vaut 1 sur un telephone normal : rien ne bouge. Ne se reduit qu'en
  // fenetre flottante / split-screen (voir lib/responsive.js).
  const ui = useUiScale();

  // (V) Mise en page réduite. C'est ici qu'elle compte le plus : on réduit
  // la fenêtre pendant la séance, pour garder son programme visible à côté.
  // Le chrono doit rester lisible et pilotable dans une bande étroite, donc
  // en mini l'anneau disparaît au profit du temps — la seule chose qu'on
  // regarde vraiment en plein effort.
  const level = useLayoutLevel();
  const { height: winH, width: winW } = useWindowSize();
  const { width: lw, height: lh } = useLayoutSize();

  const {
    secondsElapsed,
    isPaused,
    pause,
    resume,
    seek,
  } = useTimer({ autoStart: true });

  useWakeLock(true);

  const isMix = timer.id === 'mix';

  // Paliers du chrono en fenêtre réduite (lib/windowTiers.js), hors MIX :
  //   ring  = barre du haut + anneau + commandes (réduits) ;
  //   mini  = plus d'anneau (trop petit) ;
  //   micro = seulement les chiffres ; les commandes sortent d'un appui sur le chiffre.
  // Le MIX garde EXACTEMENT ses paliers d'origine (décision de l'utilisateur) : le niveau
  // global, jamais le micro (son minimum est respecté par SmallWindowNotice).
  const availH = lh - insets.top - insets.bottom;
  const tier = isMix
    ? level === 'mini'
      ? 'mini'
      : 'ring'
    : runTier({ width: lw, height: availH, level, ui });
  const isMicro = tier === 'micro';
  const isMini = tier === 'mini';
  const isReduced = level !== 'full';
  // Fenêtre basse : la barre du haut perd le libellé « Retour » (place pour l'anneau).
  const slim = !isMix && isSlimTopBar(availH);
  const ring = scaled(level === 'full' ? 320 : 260, ui);
  const bigTimeSize = isMini ? scaled(64, ui) : scaled(level === 'full' ? 76 : 62, ui);

  const [restTriggers, setRestTriggers] = useState([]);
  // Un bloc BASIC dans un MIX est manuel comme le BASIC autonome, mais
  // plusieurs BASIC dans le même MIX ont chacun leurs propres tours : la clé
  // est l'id du bloc (state.blockId), jamais partagée entre deux blocs.
  const [mixBasicTriggers, setMixBasicTriggers] = useState({});
  const isEmom = timer.id === 'emom';
  const ctx =
    timer.id === 'basic'
      ? { restTriggers }
      : isMix
      ? { basicTriggers: mixBasicTriggers }
      : undefined;

  const rawState = computeState(timer, secondsElapsed, ctx) ?? fallbackState();
  // Les indicateurs de progression n'avancent QUE dans un sens (celui des
  // aiguilles d'une montre) : avec un bloc BASIC dans un MIX, la durée totale
  // est une estimation qui se corrige quand le bloc se termine, et la barre du
  // haut pouvait alors reculer. Un recul n'est jamais voulu pendant une séance ;
  // seul un retour à zéro du temps (Reset) repart de rien.
  const monoRef = useRef({ elapsed: 0, total: 0, ringKey: '', ring: 0 });
  {
    const m = monoRef.current;
    if (secondsElapsed < m.elapsed) {
      m.total = 0;
      m.ring = 0;
      m.ringKey = '';
    }
    m.elapsed = secondsElapsed;
    m.total = Math.max(m.total, rawState.totalProgress || 0);
    const ringKey = `${rawState.phaseLabel}|${rawState.currentRound}|${rawState.exerciseIndex ?? ''}`;
    // Le chrono du travail libre BASIC repart légitimement à zéro chaque minute.
    // Un gros recul (> moitié) = nouvelle phase qui repart de zéro, pas un à-coup.
    if (ringKey !== m.ringKey || rawState.countDirection === 'up' || (rawState.ringProgress || 0) < m.ring - 0.5) {
      m.ringKey = ringKey;
      m.ring = rawState.ringProgress || 0;
    } else {
      m.ring = Math.max(m.ring, rawState.ringProgress || 0);
    }
  }
  const state = { ...rawState, totalProgress: monoRef.current.total, ringProgress: monoRef.current.ring };
  const isWorkInfinite = state.countDirection === 'up';
  // Vrai pour le BASIC autonome ET pour un bloc BASIC actif d'un MIX : les
  // deux se pilotent pareil (bouton "Fin du travail", pas de Passer).
  const isManualBasic = timer.id === 'basic' || (isMix && state.blockType === 'basic');
  // Dernier tour BASIC : le bouton central ne lance plus un repos, il
  // termine direct la séance (voir basic() dans timer-engine.js) — le
  // libellé doit le dire, sinon on retombe dans la confusion "pourquoi ça
  // me met en repos alors que je viens de finir". Dans un MIX, "dernier
  // tour" se lit sur le SOUS-round du bloc, pas sur la position du bloc.
  const isLastBasicWork =
    isManualBasic &&
    isWorkInfinite &&
    (isMix ? state.subRound === state.subTotalRounds : state.currentRound === state.totalRounds);
  // Dernier tour d'EMOM : plus de tour suivant à attendre, donc même
  // traitement que le dernier tour de BASIC — le bouton "Fin" quitte sa
  // place discrète en bas à droite pour devenir LE bouton central "FINI"
  // (simple tap, comme "Fin du travail"), au lieu d'un appui long isolé.
  const isLastEmomRound =
    isEmom && state.totalRounds > 0 && state.currentRound === state.totalRounds;
  // Dernier tour d'un bloc EMOM DANS un MIX : même bouton « FINI » au centre,
  // mais il passe au bloc suivant (pas à l'écran de fin de séance).
  const isLastMixEmomRound =
    isMix && state.blockType === 'emom' && state.subTotalRounds > 0 &&
    state.subRound === state.subTotalRounds;
  const lastPhaseRef = useRef(state.phaseLabel);
  const navigatedRef = useRef(false);
  const skippedRef = useRef(0);
  // Photo précédente pour le coach vocal (lib/voiceCoach.js) : comparée à
  // chaque tick pour détecter les changements de phase / seuils de
  // progression. Ne dit rien si `enabled` est faux (réglage Paramètres) —
  // pas besoin de le vérifier ici, tickVoiceCoach le fait lui-même.
  const voicePrevRef = useRef(null);
  // La phrase de fin (« Terminé ! ») part juste avant de quitter l'écran :
  // le nettoyage au démontage ne doit pas la couper en plein milieu.
  const endSpokenRef = useRef(false);

  // ── Brouillon de séance (lib/sessionDraft.js) ──
  // La séance est sauvegardée au fil de l'eau : si le téléphone s'éteint ou si
  // l'app plante, elle est récupérée au prochain démarrage au lieu d'être
  // perdue. UNE écriture par série terminée (jamais de minuterie qui écrit en
  // continu : demande de l'utilisateur, par souci de batterie) : à la fin d'un
  // effort (on entre en repos), à chaque série validée (« Fin du travail »),
  // à chaque changement de tour sans repos (EMOM) — plus une fois par minute
  // pour un AMRAP, qui n'a pas de série, toutes les 5 minutes — et quand l'app
  // passe en arrière-plan.
  // Une série entamée mais pas finie n'est pas gardée : c'est voulu. Même
  // durée que celle envoyée à l'écran de fin quand on arrête (voir handleStop).
  const startedAtRef = useRef(Date.now());
  const draftRef = useRef(null);
  const wholeElapsed = Math.floor(secondsElapsed);
  draftRef.current = {
    timer,
    elapsed:
      state.totalSecondsTarget > 0
        ? Math.min(wholeElapsed, Math.floor(state.totalSecondsTarget))
        : wholeElapsed,
    ctx,
  };
  useEffect(() => {
    if (!isTutorial) beginSessionDraft();
  }, []);
  // Nombre de « Fin du travail » validés (BASIC autonome ou blocs BASIC du MIX).
  const validatedCount =
    restTriggers.length +
    Object.values(mixBasicTriggers).reduce((n, list) => n + list.length, 0);
  // AMRAP (autonome ou bloc de MIX) : une seule longue phase, donc pas de fin
  // de série à attendre — un repère toutes les 5 minutes, jamais plus (batterie).
  const isSinglePhase = timer.id === 'amrap' || (isMix && state.blockType === 'amrap');
  const minuteTick = isSinglePhase ? Math.floor(secondsElapsed / 300) : 0;
  const seriesRef = useRef(null);
  useEffect(() => {
    const key = `${state.blockId ?? ''}|${state.currentRound ?? ''}|${state.subRound ?? ''}`;
    const prev = seriesRef.current;
    seriesRef.current = { key, rest: !!state.isRest, validated: validatedCount, minute: minuteTick };
    if (!prev || isTutorial || navigatedRef.current || state.isComplete) return;
    const endedEffort = !!state.isRest && !prev.rest; // on entre en repos
    const validated = validatedCount !== prev.validated; // série BASIC validée
    // Nouveau tour / nouveau bloc sans repos entre les deux (EMOM…). Quand le
    // tour change APRÈS un repos, la série était déjà gardée à son entrée.
    const nextSeriesNoRest = key !== prev.key && !prev.rest && !state.isRest;
    const minute = isSinglePhase && minuteTick !== prev.minute && minuteTick > 0;
    if (endedEffort || validated || nextSeriesNoRest || minute) {
      saveSessionDraft(draftRef.current, startedAtRef.current);
    }
  }, [state.isRest, state.blockId, state.currentRound, state.subRound, validatedCount, minuteTick]);
  useEffect(() => {
    if (isTutorial) return undefined;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active' && !navigatedRef.current) {
        saveSessionDraft(draftRef.current, startedAtRef.current);
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (state.phaseLabel !== lastPhaseRef.current) {
      lastPhaseRef.current = state.phaseLabel;
      if (!state.isComplete) {
        haptic.medium();
      }
    }
  }, [state.phaseLabel, state.isComplete]);

  useEffect(() => {
    if (isPaused || state.isComplete) return;
    tickVoiceCoach(voicePrevRef, state, secondsElapsed, timer.id);
  }, [secondsElapsed, isPaused, state.isComplete]);

  // ── Palier micro : commandes affichées par-dessus le chiffre ──
  // Un appui sur le chiffre les fait apparaître ; un appui à côté des boutons, une action qui
  // change l'écran (Reset, Passer, fin du travail) ou 3 s sans appui les referment. Chaque
  // appui sur un bouton relance les 3 s (un maintien de 2 s au plus ne se fait jamais couper).
  const [microOpen, setMicroOpen] = useState(false);
  const microOpenRef = useRef(false);
  microOpenRef.current = microOpen;
  const microTimerRef = useRef(null);
  const closeMicro = useCallback(() => {
    clearTimeout(microTimerRef.current);
    setMicroOpen(false);
  }, []);
  const armMicroTimer = useCallback(() => {
    clearTimeout(microTimerRef.current);
    microTimerRef.current = setTimeout(() => setMicroOpen(false), MICRO_AUTOHIDE_MS);
  }, []);
  const openMicro = useCallback(() => {
    haptic.light();
    setMicroOpen(true);
    armMicroTimer();
  }, [armMicroTimer]);
  const dismissMicro = useCallback(() => {
    haptic.light();
    closeMicro();
  }, [closeMicro]);
  // La fenêtre s'agrandit : le palier micro disparaît, ses commandes aussi.
  useEffect(() => {
    if (!isMicro) closeMicro();
  }, [isMicro]);
  useEffect(() => () => clearTimeout(microTimerRef.current), []);

  // Quitter le chrono de test : on retombe sur le bilan du tour guidé (qui
  // propose de refaire le test ou de quitter le tuto), jamais sur l'accueil
  // d'un coup — et surtout sans écran de fin ni historique.
  const handleTutorialQuit = () => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    router.replace({ pathname: '/tutorial', params: { step: 'bilan', done: '0' } });
  };

  useEffect(() => {
    if (state.isComplete && !navigatedRef.current) {
      navigatedRef.current = true;
      haptic.success();
      sound.playGo();
      endSpokenRef.current = true;
      speakEnd();
      setTimeout(() => haptic.success(), 220);
      if (isTutorial) {
        router.replace({ pathname: '/tutorial', params: { step: 'bilan', done: '1' } });
        return;
      }
      const realElapsed = Math.max(
        0,
        Math.floor(state.totalSecondsTarget - skippedRef.current)
      );
      router.replace({
        pathname: '/end-session',
        params: {
          timerId: timer.id,
          elapsed: realElapsed,
          // BASIC (autonome ou bloc de MIX) calcule ses stats (tours faits,
          // travail/repos) à partir des triggers : sans ça, une séance qui se
          // termine naturellement (pas via "Retour") arrive sur l'écran de
          // fin avec 0 tour compté.
          ...(timer.id === 'basic'
            ? { ctx: JSON.stringify({ restTriggers }) }
            : isMix
            ? { ctx: JSON.stringify({ basicTriggers: mixBasicTriggers, ...(mixOrder ? { mixOrder } : {}) }) }
            : {}),
        },
      });
    }
  }, [state.isComplete]);

  useEffect(() => {
    // Pendant une séance le retour Android est avalé (on ne quitte pas un
    // effort par accident) ; dans le tutoriel il QUITTE le test : un tutoriel
    // ne doit jamais enfermer la personne. Commandes du palier micro ouvertes : il les referme.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (microOpenRef.current) {
        closeMicro();
        return true;
      }
      if (isTutorial) handleTutorialQuit();
      return true;
    });
    return () => sub.remove();
  }, []);

  // Retour : au-delà de 30 % de la séance, on demande confirmation avant de partir (un MIX
  // quitté d'un seul appui à 50 min sur 1 h 10 a été perdu, 30/11/2026). Même seuil que le
  // Reset ; le chrono continue derrière la question : « Continuer » ne fait rien perdre.
  // « Quitter » (en bas) reste direct : il garde la séance.
  const [returnConfirm, setReturnConfirm] = useState(false);
  const handleReturn = () => {
    haptic.warning();
    if (isTutorial) {
      handleTutorialQuit();
      return;
    }
    if ((state.totalProgress || 0) > CONFIRM_FROM) {
      setReturnConfirm(true);
      return;
    }
    doReturn();
  };
  // Aucune vibration ici : l'appui sur Retour, ou sur la confirmation, a déjà vibré.
  const doReturn = () => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    // Explicitement le BASIC AUTONOME, pas isManualBasic (généralisé) : un
    // MIX doit toujours jeter la séance sur Retour, même si son bloc courant
    // est un BASIC en plein travail — comportement voulu, cf. plus bas.
    if (timer.id === 'basic') {
      router.replace({
        pathname: '/end-session',
        params: {
          timerId: timer.id,
          elapsed: Math.floor(secondsElapsed),
          ctx: JSON.stringify({ restTriggers }),
        },
      });
      return;
    }
    // Séance jetée volontairement : son brouillon aussi, sinon elle serait
    // « récupérée » au prochain démarrage.
    clearSessionDraft();
    goHomeClean(router, { lastTimerId: timer.id });
  };

  // Validation du quota (TABATA / MIX, hors Premium), une seule fois par séance.
  const quotaCountedRef = useRef(false);
  useEffect(() => {
    if (quotaCountedRef.current) return;
    if (timer.id !== 'tabata' && timer.id !== 'mix') return;
    if (secondsElapsed < QUOTA_VALIDATE_AFTER_S) return;
    quotaCountedRef.current = true;
    (async () => {
      if (await loadIsPremium()) return;
      saveCooldownMap(consumeLaunch(await loadCooldownMap(), timer.id));
    })();
  }, [secondsElapsed >= QUOTA_VALIDATE_AFTER_S]);

  // Charge saisie en séance : MIX lancé depuis le Planning (blocs portant
  // `planRef`). Pendant un repos, la bulle vise l'exercice qui vient de finir.
  const [savedWeights, setSavedWeights] = useState({});
  // Feuille de charge ouverte : { kind: 'done' | 'next', block } — le bloc visé est
  // figé à l'ouverture (si le repos finit pendant la saisie, on ne change pas de cible).
  const [weightSheet, setWeightSheet] = useState(null);
  const mixBlocks = isMix ? timer._mix?.blocks || [] : [];
  // Conseil « tu peux monter » (Premium, lib/loadAdviceShape.js) : lu UNE fois au début de la séance,
  // seulement pour un MIX lancé depuis le Planning ; rien ne se recalcule pendant le chrono.
  // { [tagId]: conseil }
  const [adviceByTag, setAdviceByTag] = useState(null);
  const hasPlanBlocks = mixBlocks.some((b) => b.planRef);
  useEffect(() => {
    if (!hasPlanBlocks) return undefined;
    let cancelled = false;
    (async () => {
      if (!(await loadIsPremium())) return;
      const res = await findProgressionAdvice();
      if (!cancelled) setAdviceByTag(res.byTagId);
    })();
    return () => {
      cancelled = true;
    };
  }, [hasPlanBlocks]);
  // Le conseil d'un bloc, tant que sa charge est encore celle du conseil (changée : plus rien à proposer).
  const adviceFor = (block) => {
    const tagId = block?.planRef?.tagId;
    const advice = tagId && adviceByTag ? adviceByTag[tagId] : null;
    if (!advice) return null;
    const current = savedWeights[tagId] ?? block.weight ?? null;
    return current === advice.weight ? advice : null;
  };
  // Position du bloc en cours : donnée par le moteur lui-même (il a parcouru les blocs dans l'ordre),
  // jamais retrouvée par id — deux blocs au même id (ancien bug, voir lib/mix-blocks.js) renvoyaient
  // le PREMIER et « Ma séance » montrait le mauvais exercice « en cours ».
  const curBlockIdx =
    isMix && state.currentRound >= 1 && state.currentRound <= mixBlocks.length
      ? state.currentRound - 1
      : mixBlocks.findIndex((b) => b.id === state.blockId);
  const inRest = mixBlocks[curBlockIdx]?.type === 'rest';
  const weightBlock = (() => {
    let b = mixBlocks[curBlockIdx];
    if (b?.type === 'rest') b = curBlockIdx > 0 ? mixBlocks[curBlockIdx - 1] : null;
    return b && b.type !== 'rest' && b.planRef ? b : null;
  })();
  const weightValue = weightBlock
    ? savedWeights[weightBlock.planRef.tagId] ?? weightBlock.weight ?? null
    : null;
  const weightHint = !!adviceFor(weightBlock);
  // Pendant un repos : le PROCHAIN exercice (charge prévue, modifiable si le bloc
  // vient du Planning, donc a un endroit où enregistrer).
  const nextPlanBlock = (() => {
    if (!inRest) return null;
    const b = mixBlocks[curBlockIdx + 1];
    return b && b.type !== 'rest' ? b : null;
  })();
  const nextEditable = !!nextPlanBlock?.planRef;
  const nextWeight = nextPlanBlock
    ? (nextPlanBlock.planRef ? savedWeights[nextPlanBlock.planRef.tagId] : undefined) ??
      nextPlanBlock.weight ??
      0
    : 0;
  const handleSaveWeight = async (kg) => {
    const target = weightSheet?.block;
    if (!target?.planRef) return;
    setSavedWeights((prev) => ({ ...prev, [target.planRef.tagId]: kg }));
    await setTagWeightByRef(target.planRef, kg);
  };

  // Animation d'exercice en séance : fonctionnalité retirée (10/11/2026).
  const moveExpanded = false;
  const ringSmall = Math.min(ring, Math.round(Math.max(150, Math.min(230, winH * 0.27))));

  // Reset : au-delà de 30 % de la séance, on demande confirmation (faux appui en fin de
  // séance = tout perdu, retour d'un testeur en salle le 24/11). En dessous, reste direct.
  // Même règle en mode Normal, Pluie et Orage (en Pluie/Orage le maintien a déjà eu lieu).
  // Le chrono continue de tourner derrière la question : « Annuler » ne fait rien perdre.
  const [resetConfirm, setResetConfirm] = useState(false);
  const handleReset = () => {
    if (!isTutorial && (state.totalProgress || 0) > CONFIRM_FROM) {
      haptic.warning();
      setResetConfirm(true);
      return;
    }
    doReset(false);
  };
  // `silent` : la feuille de confirmation a déjà vibré à la validation (jamais deux vibrations).
  const doReset = (silent) => {
    if (!silent) haptic.warning();
    // On recommence : ce que le coach disait ou gardait en attente n'a plus de sens.
    cutVoice();
    navigatedRef.current = false;
    lastPhaseRef.current = '';
    skippedRef.current = 0;
    voicePrevRef.current = null;
    if (timer.id === 'basic') setRestTriggers([]);
    if (isMix) {
      setMixBasicTriggers({});
      // On recommence : le MIX retrouve son ordre d'origine.
      setMixOrder(null);
      setSessionSheet(false);
    }
    // Reset = on recommence : l'ancien brouillon n'a plus de sens.
    clearSessionDraft();
    beginSessionDraft();
    startedAtRef.current = Date.now();
    if (isPaused) resume();
    seek(0);
  };

  const handlePauseToggle = () => {
    // Pause = double vibration, reprise = simple.
    haptic.medium();
    if (isPaused) resume();
    else {
      pause();
      setTimeout(() => haptic.medium(), 130);
    }
  };

  const handleSkip = () => {
    if (isManualBasic && isWorkInfinite) {
      // No skip during infinite work — use "Fin du travail" instead.
      return;
    }
    skippedRef.current += state.phaseSecondsLeft;
    const next = skipToNextPhaseElapsed(timer, secondsElapsed, ctx);
    seek(next);
    // Le coach coupe ce qu'il disait ; une série de sauts rapides ne fait annoncer que la phase d'arrivée.
    noteVoiceSkip(voicePrevRef, timer.id);
    haptic.medium();
  };

  // EMOM : terminer la séance en cours de route SANS la perdre. L'appui long
  // "Retour" renvoie au Home et jette la séance (comportement voulu pour
  // "je me suis trompé de timer") — ici on part sur l'écran de fin, donc la
  // séance est comptée dans l'historique avec les tours réellement faits.
  const handleFinish = () => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    // Navigation immédiate : le useEffect générique de changement de phase
    // ne se déclenchera pas avant le démontage, donc aucune vibration sans
    // celle-ci (contrairement à "Fin du travail" de BASIC, qui reste sur
    // l'écran le temps du re-render).
    haptic.success();
    const done = Math.min(
      Math.floor(secondsElapsed),
      Math.floor(state.totalSecondsTarget)
    );
    router.replace({
      pathname: '/end-session',
      params: {
        timerId: timer.id,
        elapsed: done,
        // EMOM : « FINI » = le dernier tour est fait. end-session compte alors
        // le tour entier et tout le temps jusqu'à l'appui (temps sous tension).
        ...(timer.id === 'emom' ? { ctx: JSON.stringify({ finished: true }) } : {}),
      },
    });
  };

  const handleEndWork = () => {
    if (!isManualBasic || !isWorkInfinite) return;
    // haptic + phase sound are emitted by the phase-change effect on re-render.
    if (isMix) {
      const blockId = state.blockId;
      const localElapsed = state.blockElapsed;
      setMixBasicTriggers((prev) => ({
        ...prev,
        [blockId]: [...(prev[blockId] || []), localElapsed],
      }));
    } else {
      setRestTriggers((prev) => [...prev, secondsElapsed]);
    }
  };

  // Bouton "Stop" de la notification : on termine la séance EN LA GARDANT
  // (écran de fin, historique), comme le "Fin" d'EMOM — depuis le volet de
  // notifications on ne peut pas faire d'appui long, et jeter la séance
  // sur un tap serait bien pire que la compter un peu courte.
  const handleStop = () => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    haptic.warning();
    const elapsedWhole = Math.floor(secondsElapsed);
    const done =
      state.totalSecondsTarget > 0
        ? Math.min(elapsedWhole, Math.floor(state.totalSecondsTarget))
        : elapsedWhole;
    router.replace({
      pathname: '/end-session',
      params: {
        timerId: timer.id,
        elapsed: done,
        ...(timer.id === 'basic'
          ? { ctx: JSON.stringify({ restTriggers }) }
          : isMix
          ? { ctx: JSON.stringify({ basicTriggers: mixBasicTriggers, ...(mixOrder ? { mixOrder } : {}) }) }
          : {}),
      },
    });
  };

  // ── « Ma séance » : réorganiser les exercices à venir PENDANT UN REPOS (lib/mixReorder.js) ──
  // Appui long sur l'anneau central. Hors repos la feuille s'ouvre en lecture seule (rien ne
  // se déplace en plein effort) et devient modifiable dès que le repos commence.
  const [sessionSheet, setSessionSheet] = useState(false);
  const canReorder = isMix && !isTutorial && canReorderNow(state);
  const sessionRows = useMemo(
    () => (isMix ? buildSessionRows(mixBlocks, curBlockIdx) : []),
    [isMix, mixBlocks, curBlockIdx]
  );
  const restText = formatDuration(Math.ceil(state.phaseSecondsLeft || 0));
  const handleMixMove = (blockId, where) => {
    if (!isMix || isTutorial || navigatedRef.current || !canReorder) return;
    const next = moveUpcoming(mixBlocks, curBlockIdx, blockId, where);
    if (next === mixBlocks) return;
    setMixOrder(orderOf(next));
    haptic.success();
    // Entre deux exercices, la voix redit le NOUVEAU « Ensuite » (la phrase d'origine
    // annonçait l'ancien) ; la photo du coach est recalée sur le nouvel ordre.
    if (state.blockType === 'rest') {
      const nextState = computeState({ ...timer, _mix: { ...timer._mix, blocks: next } }, secondsElapsed, ctx);
      if (nextState) {
        const cur = voiceSnapshot(nextState, secondsElapsed);
        if (nextState.nextBlock && nextState.nextBlock.type !== 'rest') {
          speakCues(['next_block'], { prev: voicePrevRef.current, cur, mode: timer.id });
        }
        voicePrevRef.current = cur;
      }
    }
  };
  const handleRingLongPress = () => {
    if (!isMix || isTutorial || navigatedRef.current) return;
    haptic.medium();
    setSessionSheet(true);
  };

  // Commandes à identité STABLE : chaque bouton appelle toujours la DERNIÈRE
  // version du handler (lue dans `latest` à l'appui), exactement comme avant où
  // l'écran, redessiné 10×/s, redonnait aux boutons un handler frais. Sans ça,
  // BottomControls / TopBar ne pourraient pas être protégés du redessin.
  const latest = useRef(null);
  latest.current = {
    onReturn: handleReturn,
    onReset: handleReset,
    onPauseToggle: handlePauseToggle,
    onSkip: handleSkip,
    onEndWork: isLastEmomRound ? handleFinish : isLastMixEmomRound ? handleSkip : handleEndWork,
    onFinish: handleStop,
    onRingLongPress: handleRingLongPress,
    onMixMove: handleMixMove,
    onWeightPress: (kind) => {
      const block = kind === 'next' ? nextPlanBlock : weightBlock;
      if (!block) return;
      haptic.light();
      setWeightSheet({ kind, block });
    },
  };
  const stable = useMemo(
    () => ({
      onReturn: () => latest.current.onReturn(),
      onReset: () => latest.current.onReset(),
      onPauseToggle: () => latest.current.onPauseToggle(),
      onSkip: () => latest.current.onSkip(),
      onEndWork: () => latest.current.onEndWork(),
      onFinish: () => latest.current.onFinish(),
      onWeightPress: () => latest.current.onWeightPress('done'),
      onNextWeightPress: () => latest.current.onWeightPress('next'),
      onRingLongPress: () => latest.current.onRingLongPress(),
      onMixMove: (id, where) => latest.current.onMixMove(id, where),
    }),
    []
  );
  // Mêmes commandes pour le palier micro, plus la fermeture du panneau : la pause le laisse
  // ouvert (on voit « Reprendre »), les actions qui changent l'écran le referment.
  const microControls = useMemo(
    () => ({
      onReset: () => {
        latest.current.onReset();
        closeMicro();
      },
      onPauseToggle: () => {
        latest.current.onPauseToggle();
        armMicroTimer();
      },
      onSkip: () => {
        latest.current.onSkip();
        closeMicro();
      },
      onEndWork: () => {
        latest.current.onEndWork();
        closeMicro();
      },
      onFinish: () => latest.current.onFinish(),
      onReturn: () => {
        latest.current.onReturn();
        closeMicro();
      },
    }),
    [closeMicro, armMicroTimer]
  );

  const displaySeconds = isWorkInfinite
    ? Math.floor(state.phaseSecondsLeft)
    : Math.ceil(state.phaseSecondsLeft);
  const centerLabel = isWorkInfinite ? 'ÉCOULÉ' : 'RESTANT';
  // Valeurs ARRONDIES à ce que l'œil peut voir, pour que les enfants protégés ne
  // se redessinent pas à chaque tick de 100 ms : la barre du haut à 0,1 % près
  // (< 0,4 px sur une barre de 340 px) et l'anneau à la graduation près
  // (TickRing allume floor(60 × progrès) graduations ; le « + 0,5 » met la valeur
  // au milieu de sa graduation, donc le floor() de TickRing retombe toujours juste).
  const barProgress = Math.floor(Math.min(1, state.totalProgress || 0) * 1000) / 1000;
  const ringTicksLit = Math.floor(60 * Math.max(0, Math.min(1, state.ringProgress || 0)));
  const ringProgressQ = (ringTicksLit + 0.5) / 60;
  const timeText = formatDuration(displaySeconds);
  // Palier micro : sous une minute, les secondes seules (« 54 ») pour un chiffre bien plus grand.
  const microText = microTimeText(displaySeconds, timeText);
  // Bulle de charge : seulement PENDANT l'exercice en cours (décision du 11/11/2026 : en repos
  // elle ajoutait trop d'éléments à l'écran ; le poids PRÉVU du prochain exercice se règle
  // depuis la carte « Ensuite »). Même élément tant que ses valeurs ne changent pas.
  const hasWeightBlock = !!weightBlock && !inRest;
  const weightAccessory = useMemo(
    () =>
      hasWeightBlock && !isMini ? (
        <WeightBubble tokens={t} value={weightValue} strong={false} hint={weightHint} onPress={stable.onWeightPress} />
      ) : null,
    [hasWeightBlock, isMini, t, weightValue, weightHint, stable]
  );

  // Decompte sonore des trois dernieres secondes d'une phase (sons 1/2/3
  // dans l'ordre de lecture : le 1 a T-3s, le 3 a T-1s — ce dernier dure
  // 1,5 s et couvre donc la bascule elle-meme, d'ou l'absence de son propre
  // au changement de phase). Pas de decompte quand le temps monte (BASIC en
  // travail libre n'a pas de fin prevue) ni en pause.
  const lastCueRef = useRef(null);
  useEffect(() => {
    if (isPaused || isWorkInfinite || state.isComplete) return;
    if (displaySeconds < 1 || displaySeconds > 3) return;
    // La cle inclut le tour : deux tours d'affilee portent le meme libelle de
    // phase (BASIC, EMOM), et sans lui le decompte ne sonnerait qu'au premier.
    const cue = `${state.currentRound}:${state.phaseLabel}:${displaySeconds}`;
    if (lastCueRef.current === cue) return;
    lastCueRef.current = cue;
    sound.playNextPhase(4 - displaySeconds);
  }, [displaySeconds, isPaused, isWorkInfinite, state.isComplete, state.currentRound, state.phaseLabel]);
  const ctaLabel = isPaused ? 'EN PAUSE' : 'EN COURS';

  // Pendant un bloc REPOS d'un MIX : on écrit le prochain exercice (NextUp).
  const showNextUp =
    isMix &&
    !isTutorial &&
    state.blockType === 'rest' &&
    !state.isComplete &&
    !!state.nextBlock &&
    state.nextBlock.type !== 'rest';

  // Libellé du 3ᵉ bouton de la notification : "Passer" partout, sauf BASIC en
  // travail libre où il joue le rôle du bouton central (REPOS / FINI), et
  // EMOM où avancer d'une minute n'a pas de sens (pas de bouton du tout).
  const notifSkipLabel = isEmom
    ? null
    : isManualBasic && isWorkInfinite
    ? isLastBasicWork
      ? 'Fini'
      : 'Repos'
    : 'Passer';

  // Notification persistante (Android) : démarrée avec l'écran, coupée avec
  // lui — quitter Running, quelle qu'en soit la raison, retire la notif et
  // arrête le service de premier plan.
  useEffect(() => {
    // Pas de service de premier plan pour le chrono de test du tutoriel :
    // quelques secondes à l'écran, rien à garder vivant en arrière-plan.
    if (!isTutorial) startTimerNotification();
    return () => {
      if (!isTutorial) stopTimerNotification();
      // Quitter Running en pleine phrase ne doit pas laisser le coach
      // continuer à parler par-dessus l'écran suivant (Home, fin de séance…).
      if (!endSpokenRef.current) stopVoiceCoach();
      // Les lecteurs audio de la voix n'ont plus lieu d'être une fois la séance
      // finie : on les retire (après « Terminé ! ») au lieu de les garder jusqu'au
      // redémarrage de l'app.
      releaseVoiceSoon();
    };
  }, []);

  // Une réécriture par seconde affichée (même valeur que le gros chiffre),
  // plus à chaque changement de phase / tour / pause.
  useEffect(() => {
    if (state.isComplete || isTutorial) return;
    updateTimerNotification({
      timerName: timer.name,
      color: timer.color,
      phaseLabel: state.phaseLabel,
      roundLabel: state.roundLabel,
      seconds: displaySeconds,
      phaseTotal: state.phaseSecondsTotal,
      countUp: isWorkInfinite,
      isPaused,
      skipLabel: notifSkipLabel,
    });
  }, [displaySeconds, state.phaseLabel, state.roundLabel, isPaused, isWorkInfinite, notifSkipLabel, state.isComplete]);

  // Les boutons de la notification pilotent les MÊMES handlers que l'écran.
  // Ref pour s'abonner une seule fois tout en lisant toujours la dernière
  // version des handlers (ils capturent l'état courant à chaque rendu).
  const actionsRef = useRef(null);
  actionsRef.current = {
    // Gardes explicites : un tap sur un bouton déjà obsolète (notif pas
    // encore réécrite) ne doit pas inverser l'état par erreur.
    [TIMER_ACTIONS.PAUSE]: () => {
      if (!isPaused) handlePauseToggle();
    },
    [TIMER_ACTIONS.RESUME]: () => {
      if (isPaused) handlePauseToggle();
    },
    [TIMER_ACTIONS.SKIP]: isManualBasic && isWorkInfinite ? handleEndWork : handleSkip,
    [TIMER_ACTIONS.STOP]: handleStop,
  };
  useEffect(
    () => onTimerNotificationAction((action) => actionsRef.current?.[action]?.()),
    []
  );

  // Mode allégé (lib/lightMode.js) : trois niveaux pour les EFFETS DE DÉCOR de la séance
  // (pulse plein écran, respiration de l'anneau, point du haut, lueur du bouton central).
  // Niveau 1 = mêmes mouvements deux fois plus lents ; niveau 2 = plus aucune boucle, valeur
  // figée (atteinte par un fondu court). Au niveau 0 rien ne change. `slow` vaut 1, 2 ou null.
  // Ce que la séance AFFICHE (chiffre, anneau de progression, barre, boutons) n'est jamais coupé.
  const slow = slowFactor(useLightLevel());

  // Le niveau appliqué ne change qu'à des moments où l'œil ne voit pas de saut : au changement
  // de phase / de tour / de bloc (jamais à chaque tick de 100 ms) et à la reprise après une
  // pause (les boucles repartent de toute façon). Voir applyLightPending.
  const lightMountedRef = useRef(false);
  const lightPhaseKey = `${state.blockId ?? ''}|${state.currentRound ?? ''}|${state.phaseLabel}`;
  useEffect(() => {
    if (!lightMountedRef.current) {
      lightMountedRef.current = true;
      return;
    }
    applyLightPending();
  }, [lightPhaseKey]);
  const wasPausedRef = useRef(isPaused);
  useEffect(() => {
    if (wasPausedRef.current && !isPaused) applyLightPending();
    wasPausedRef.current = isPaused;
  }, [isPaused]);

  // Pulse ambiant — overlay LinearGradient timer.bgColors, opacity 0→0.15→0 cycle 2s
  // (niveau 1 : 4 s ; niveau 2 : figé à la valeur médiane 0,075).
  const pulseOpacity = useSharedValue(0);
  useEffect(() => {
    if (isPaused) {
      cancelAnimation(pulseOpacity);
      pulseOpacity.value = withTiming(0, { duration: 300 });
    } else if (slow == null) {
      cancelAnimation(pulseOpacity);
      pulseOpacity.value = withTiming(0.075, { duration: 400 });
    } else {
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0.15, { duration: 1000 * slow, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 1000 * slow, easing: Easing.inOut(Easing.ease) })
        ),
        -1
      );
    }
    return () => cancelAnimation(pulseOpacity);
  }, [isPaused, slow]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulseOpacity.value }));

  // Ring breathing — scale [1, 1.012, 1] cycle 1s quand running
  // (niveau 1 : 2 s ; niveau 2 : l'anneau reste à sa taille normale).
  const ringScale = useSharedValue(1);
  useEffect(() => {
    if (isPaused || slow == null) {
      cancelAnimation(ringScale);
      ringScale.value = withTiming(1, { duration: isPaused ? 300 : 400 });
    } else {
      ringScale.value = withRepeat(
        withSequence(
          withTiming(1.012, { duration: 500 * slow, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 500 * slow, easing: Easing.inOut(Easing.ease) })
        ),
        -1
      );
    }
    return () => cancelAnimation(ringScale);
  }, [isPaused, slow]);
  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
  }));

  // Languette ouverte : la boîte de l'anneau rétrécit en hauteur et l'anneau
  // (taille et géométrie INCHANGÉES, rien n'est redessiné) est zoomé vers son
  // bord haut, les deux avec la même valeur → le visuel suit exactement la
  // boîte. Tout se passe sur l'interface native, pas sur le fil JavaScript.
  const reducedMotion = useReducedMotion();
  const shrink = useSharedValue(0);
  useEffect(() => {
    shrink.value = withTiming(moveExpanded ? 1 : 0, {
      duration: reducedMotion ? 0 : 260,
      easing: Easing.out(Easing.cubic),
    });
  }, [moveExpanded]);
  const ringMargin = scaled(isReduced ? 14 : showNextUp ? 18 : 32, ui);
  const ringBoxStyle = useAnimatedStyle(() => ({
    height: ring + (ringSmall - ring) * shrink.value,
    marginBottom: ringMargin + (10 - ringMargin) * shrink.value,
  }));
  const ringZoomStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + (ringSmall / ring - 1) * shrink.value }],
  }));

  // Phase label + time transition à chaque phase change
  const phaseY = useSharedValue(0);
  const phaseOpacity = useSharedValue(1);
  const timeScale = useSharedValue(1);
  const timeOpacity = useSharedValue(1);
  useEffect(() => {
    phaseY.value = 8;
    phaseOpacity.value = 0;
    phaseY.value = withDelay(100, withTiming(0, { duration: 300, easing: easeImpact }));
    phaseOpacity.value = withDelay(100, withTiming(1, { duration: 300 }));

    timeScale.value = 0.7;
    timeOpacity.value = 0;
    timeScale.value = withSpring(1, springEnergetic);
    timeOpacity.value = withTiming(1, { duration: 300 });
  }, [state.phaseLabel]);
  const phaseLabelStyle = useAnimatedStyle(() => ({
    opacity: phaseOpacity.value,
    transform: [{ translateY: phaseY.value }],
  }));
  const timeStyle = useAnimatedStyle(() => ({
    opacity: timeOpacity.value,
    transform: [{ scale: timeScale.value }],
  }));

  // (V) Repos = la couleur du mode, éteinte. Dérivée une fois par mode, pas
  // une palette écrite à la main : un mode ajouté plus tard est couvert seul.
  const restColors = useMemo(
    () => restGradient(timer.bgColors, { textMode: timer.textMode }),
    [timer.bgColors, timer.textMode]
  );

  // Le fondu est lent (700 ms) : une bascule instantanée se lirait comme un
  // bug d'affichage, alors qu'un fondu se lit comme "on redescend".
  // MIX : le fond prend la couleur du timer du bloc en cours, avec un soupçon
  // du violet du MIX. Bloc REPOS = violet pur (c'est la transition).
  const isMixTimer = timer.id === 'mix';
  const mixBlockTimer =
    isMixTimer && state.blockType && state.blockType !== 'rest'
      ? TIMERS.find((x) => x.id === state.blockType)
      : null;
  const mixBlockColors = useMemo(() => {
    if (!mixBlockTimer) return null;
    // Texte clair sur le MIX : un timer à texte noir (TABATA) est assombri.
    const base =
      mixBlockTimer.textMode === 'dark'
        ? mixBlockTimer.bgColors.map((c) => shiftLightness(c, -0.25))
        : mixBlockTimer.bgColors;
    const blended = blendGradients(base, timer.bgColors, 0.22);
    return state.isRest ? restGradient(blended, { textMode: 'light' }) : blended;
  }, [mixBlockTimer, timer.bgColors, state.isRest]);
  const mixKey = mixBlockColors ? mixBlockColors[0] : 'none';
  const mixVeil = useSharedValue(mixBlockColors ? 1 : 0);
  useEffect(() => {
    // Fondu depuis le fond précédent à chaque changement de bloc.
    mixVeil.value = mixBlockColors ? 0 : mixVeil.value;
    mixVeil.value = withTiming(mixBlockColors ? 1 : 0, { duration: 600, easing: easeImpact });
  }, [mixKey]);

  const restVeil = useSharedValue(state.isRest ? 1 : 0);
  useEffect(() => {
    restVeil.value = withTiming(state.isRest ? 1 : 0, {
      duration: 700,
      easing: easeImpact,
    });
  }, [state.isRest]);

  // Commandes du bas : les mêmes, en bas de l'écran ou (palier micro) par-dessus le chiffre.
  // Valeurs stables (chaînes, booléens, handlers de `stable`) : BottomControls reste protégé du
  // redessin de 10×/s même quand on lui passe cet objet éclaté.
  const controlsProps = {
    tokens: t,
    tone: timer.textMode,
    timerColor: timer.color,
    isPaused,
    onReset: stable.onReset,
    onPauseToggle: stable.onPauseToggle,
    onSkip: stable.onSkip,
    skipLabel: isEmom ? 'Next' : 'Skip',
    showEndWork: (isManualBasic && isWorkInfinite) || isLastEmomRound || isLastMixEmomRound,
    endWorkLabel: isLastBasicWork || isLastEmomRound || isLastMixEmomRound ? 'FINI' : 'REPOS',
    onEndWork: stable.onEndWork,
    hideSkip: (isManualBasic && isWorkInfinite) || isLastEmomRound || isLastMixEmomRound,
    // AMRAP, TABATA, BASIC, EMOM : « Quitter » remplace « Skip ». Il arrête
    // la séance EN GARDANT ce qui a été fait (écran de fin + historique),
    // comme le Stop de la notification. Le MIX garde son « Skip » (passer
    // au bloc suivant) ; au dernier tour BASIC / EMOM, « FINI » au centre
    // fait déjà le travail ; le chrono de test du tutoriel garde le sien.
    showFinish: !isMix && !isTutorial && !isLastBasicWork && !isLastEmomRound,
    finishLabel: 'Quitter',
    onFinish: stable.onFinish,
    accessory: weightAccessory,
  };

  return (
    // Racine neutre : le fond (RunBackdrop) est posé EN DESSOUS, protégé du
    // redessin de 10×/s. Avant, tout l'écran était l'enfant d'un
    // GradientBackground, donc ses trois calques SVG plein écran se refaisaient
    // à chaque tick. Rendu identique : même fond, même ordre d'empilement.
    <View style={styles.screenRoot}>
      {/* (V) Le fond ne change pas de couleur : c'est la MÊME couleur, éteinte,
          fondue par-dessus pendant l'inter-série (voir lib/phase-colors.js).
          Le mode garde donc son identité, il baisse juste d'intensité le temps
          de souffler. Passer par GradientBackground plutôt que par un calque
          peint ici garantit que les deux couches ont la même géométrie radiale.
          Pulse ambiant — suit la phase, sinon il repeindrait la couleur pleine
          par-dessus le repos toutes les deux secondes. */}
      <RunBackdrop
        bgColors={timer.bgColors}
        textMode={timer.textMode}
        overlayColors={isMixTimer ? mixBlockColors || restColors : restColors}
        overlayOpacity={isMixTimer ? mixVeil : restVeil}
        pulseColors={isMixTimer ? mixBlockColors || timer.bgColors : state.isRest ? restColors : timer.bgColors}
        pulseStyle={pulseStyle}
      />

      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {isMicro ? (
          // Palier micro (fenêtre minuscule, jamais le MIX) : seulement les chiffres, le tour et
          // la phase. Un appui sur le chiffre fait apparaître les commandes (MicroControls).
          <RunMicro
            tokens={t}
            width={lw}
            height={availH}
            timeText={microText}
            roundLabel={state.roundLabel}
            phaseLabel={state.phaseLabel}
            isPaused={isPaused}
            progress={barProgress}
            markers={state.phaseMarkers}
            timeStyle={timeStyle}
            phaseLabelStyle={phaseLabelStyle}
            onPress={openMicro}
          />
        ) : (
          <>
            <TopBar
              tokens={t}
              tone={timer.textMode}
              name={timer.name}
              tag={ctaLabel}
              roundLabel={state.roundLabel}
              onReturn={stable.onReturn}
              progress={barProgress}
              markers={state.phaseMarkers}
              isPaused={isPaused}
              slim={slim}
            />

            <View style={[styles.center, isReduced && styles.centerReduced]}>
              <RunCenter
                isMini={isMini}
                ring={ring}
                bigTimeSize={bigTimeSize}
                tokens={t}
                ringProgress={ringProgressQ}
                phaseLabel={state.phaseLabel}
                timeText={timeText}
                centerLabel={centerLabel}
                timeStyle={timeStyle}
                phaseLabelStyle={phaseLabelStyle}
                ringBoxStyle={ringBoxStyle}
                ringZoomStyle={ringZoomStyle}
                ringStyle={ringStyle}
                onLongPress={isMix && !isTutorial ? stable.onRingLongPress : null}
              />

              {/* Le déroulé des phases est un repère de confort : premier bloc
                  sacrifié quand la hauteur manque. */}
              {isTutorial ? (
                // Chrono de test : la bulle de guidage prend la place du déroulé
                // (même emplacement, même rôle — expliquer où on en est).
                <TutorialCoach
                  step={coachStepFor(state)}
                  tokens={t}
                  compact={isMini || winH < 640}
                  onQuit={handleTutorialQuit}
                />
              ) : (
                <>
                  {/* Languette dépliée : elle dit déjà « ENSUITE » et occupe la
                      place, la carte « Ensuite » et le déroulé s'effacent. */}
                  {showNextUp && !moveExpanded && (
                    <NextUp
                      next={state.nextBlock}
                      weight={nextWeight}
                      editable={nextEditable}
                      onWeightPress={stable.onNextWeightPress}
                      tokens={t}
                      compact={isReduced}
                      mini={isMini}
                    />
                  )}
                  {/* Pendant un repos annoncé, le déroulé cède la place sur les
                      écrans un peu courts : « ENSUITE » est ce qu'on veut lire. */}
                  {!isReduced && !moveExpanded && !(showNextUp && winH < 860) && (
                    <PhasesPills phases={state.phasesList} timer={timer} tokens={t} />
                  )}
                </>
              )}
            </View>

            <BottomControls {...controlsProps} />
          </>
        )}
      </SafeAreaView>

      {/* Palier micro : les commandes apparaissent PAR-DESSUS le chiffre, semi-transparentes.
          Même rangée que les commandes du bas (mêmes maintiens du mode pluie). */}
      {isMicro && microOpen && (
        <MicroControls
          {...controlsProps}
          {...microControls}
          accessory={null}
          width={lw}
          height={availH}
          onDismiss={dismissMicro}
          onActivity={armMicroTimer}
        />
      )}

      {/* Rappel du geste « Ma séance », tout en bas sous les boutons, seulement pendant un
          repos. Posé en absolu : il ne pousse ni le cercle ni les commandes. */}
      {canReorder && !isReduced && (
        <Text
          pointerEvents="none"
          style={[styles.reorderHint, { color: t.muted, bottom: insets.bottom + 2 }]}
          numberOfLines={1}
        >
          Machine prise ? Maintiens le cercle 2 s
        </Text>
      )}

      {sessionSheet && isMix && (
        <MixSessionSheet
          screenH={winH}
          rows={sessionRows}
          canReorder={canReorder}
          restText={restText}
          color={timer.color}
          onMove={stable.onMixMove}
          onClose={() => setSessionSheet(false)}
        />
      )}

      {resetConfirm && (
        <ConfirmSheet
          screenH={winH}
          title="Recommencer la séance ?"
          body="Tu as déjà fait plus de 30 % de ta séance. Si tu recommences, tout ce qui est fait est perdu."
          confirmLabel="Recommencer"
          cancelLabel="Continuer"
          onConfirm={() => doReset(true)}
          onClose={() => setResetConfirm(false)}
        />
      )}

      {returnConfirm && (
        // BASIC : Retour mène au bilan et garde la séance, la question le dit (et le bouton
        // n'est pas rouge). Les autres modes la jettent.
        <ConfirmSheet
          screenH={winH}
          title="Quitter la séance ?"
          body={
            timer.id === 'basic'
              ? 'Tu as déjà fait plus de 30 % de ta séance. Si tu quittes, elle s’arrête là ; ce qui est fait est gardé.'
              : 'Tu as déjà fait plus de 30 % de ta séance. Si tu quittes avec Retour, rien n’est enregistré.'
          }
          confirmLabel="Quitter"
          cancelLabel="Continuer"
          destructive={timer.id !== 'basic'}
          onConfirm={doReturn}
          onClose={() => setReturnConfirm(false)}
        />
      )}

      {weightSheet && (
        <QuickWeightSheet
          screenH={winH}
          kicker={weightSheet.kind === 'next' ? 'POIDS PRÉVU · SUIVANT' : 'POIDS FAIT'}
          label={weightSheet.block.label || 'Exercice'}
          initial={
            (weightSheet.kind === 'next' ? nextWeight : weightValue) ?? weightSheet.block.weight ?? null
          }
          color={timer.color}
          advice={adviceFor(weightSheet.block)}
          onSave={handleSaveWeight}
          onClose={() => setWeightSheet(null)}
        />
      )}

      {isPaused && (
        <Animated.View
          entering={FadeIn.duration(300)}
          exiting={FadeOut.duration(300)}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        >
          <BlurView
            intensity={8}
            tint="dark"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: 'rgba(0,0,0,0.15)' },
            ]}
          />
        </Animated.View>
      )}
    </View>
  );
}

// ─── Enfants protégés du redessin de 10×/s ────────────────────────────────────
// L'écran de séance reçoit un nouveau temps toutes les 100 ms (hooks/useTimer.js,
// tick volontairement inchangé : bips et voix en dépendent). Chaque bloc ci-dessous
// est mémoïsé : il ne se redessine que si ce QU'IL AFFICHE change (le chiffre une
// fois par seconde, l'anneau à chaque graduation, la barre au dixième de pour
// cent…), pas à chaque tick.

const sameNumbers = (a, b) => {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

const samePhases = (a, b) => {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].label !== b[i].label || a[i].type !== b[i].type || a[i].status !== b[i].status) return false;
  }
  return true;
};

const sameNext = (a, b) =>
  a === b ||
  (!!a && !!b &&
    a.label === b.label && a.type === b.type && a.weight === b.weight &&
    a.rounds === b.rounds && a.seconds === b.seconds);

// Fond de l'écran : dégradé radial + sa surcouche de repos + pulse ambiant. Ses
// valeurs ne changent qu'à un changement de phase / de bloc.
const RunBackdrop = memo(function RunBackdrop({
  bgColors,
  textMode,
  overlayColors,
  overlayOpacity,
  pulseColors,
  pulseStyle,
}) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <GradientBackground
        colors={bgColors}
        textMode={textMode}
        overlayColors={overlayColors}
        overlayOpacity={overlayOpacity}
      >
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, pulseStyle]}>
          <LinearGradient
            colors={pulseColors}
            locations={[0, 0.45, 1]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </GradientBackground>
    </View>
  );
});

// Le cœur de l'écran : anneau de graduations + libellé de phase + gros chiffre.
// Se redessine une fois par seconde (le chiffre), par graduation (l'anneau) et
// à chaque changement de phase.
const RunCenter = memo(function RunCenter({
  isMini,
  ring,
  bigTimeSize,
  tokens: t,
  ringProgress,
  phaseLabel,
  timeText,
  centerLabel,
  timeStyle,
  phaseLabelStyle,
  ringBoxStyle,
  ringZoomStyle,
  ringStyle,
  onLongPress,
}) {
  // Maintenir l'anneau 2 s (ou le temps en mode mini) : « Ma séance » (MIX seulement). Même
  // jauge que les autres maintiens de l'app (HoldOverlay) : l'anneau se remplit pendant l'appui.
  if (isMini) {
    /* (V) Mini — le temps, la phase, rien d'autre. L'anneau dit la
       même chose que la barre de progression déjà en haut, mais
       coûte toute la hauteur dont le chrono a besoin pour rester
       lisible à distance. */
    return (
      <Animated.View style={[styles.miniCenter, timeStyle]}>
        <Animated.Text
          style={[
            styles.phaseLabel,
            styles.miniPhaseLabel,
            { color: t.tertiary },
            phaseLabelStyle,
          ]}
          numberOfLines={1}
        >
          {phaseLabel}
        </Animated.Text>
        <Text
          style={[
            styles.bigTime,
            { color: t.primary, fontSize: bigTimeSize, lineHeight: Math.round(bigTimeSize * 1.05) },
          ]}
          numberOfLines={1}
        >
          {timeText}
        </Text>
        <Text style={[styles.restantLabel, styles.miniRestantLabel, { color: t.tertiary }]} numberOfLines={1}>
          {centerLabel}
        </Text>
        {onLongPress ? (
          <HoldOverlay color={t.primary} radius={12} duration={SESSION_HOLD_MS} onComplete={onLongPress} />
        ) : null}
      </Animated.View>
    );
  }
  return (
    <Animated.View style={[{ width: ring }, ringBoxStyle]}>
      <Animated.View
        style={[{ width: ring, height: ring, transformOrigin: ['50%', 0, 0] }, ringZoomStyle]}
      >
        <Animated.View
          style={[styles.ringWrap, { width: ring, height: ring, marginBottom: 0 }, ringStyle]}
        >
          <TickRing
            progress={ringProgress}
            size={ring}
            colorActive={t.ringActive}
            colorInactive={t.ringInactive}
          />
          <View style={styles.ringCenter} pointerEvents="none">
            <Animated.Text
              style={[
                styles.phaseLabel,
                { color: t.tertiary },
                phaseLabel.length > 16 && { fontSize: 9, letterSpacing: 2.5 },
                phaseLabelStyle,
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {phaseLabel}
            </Animated.Text>
            <Animated.Text
              style={[
                styles.bigTime,
                { color: t.primary, fontSize: bigTimeSize, lineHeight: Math.round(bigTimeSize * 1.05) },
                timeStyle,
              ]}
            >
              {timeText}
            </Animated.Text>
            <Text style={[styles.restantLabel, { color: t.tertiary }]}>{centerLabel}</Text>
          </View>
          {onLongPress ? (
            <HoldOverlay size={ring} color={t.primary} duration={SESSION_HOLD_MS} onComplete={onLongPress} />
          ) : null}
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
});

const TopBar = memo(function TopBar({ tokens, tone, name, tag, roundLabel, onReturn, progress, markers, isPaused, slim }) {
  const dotScale = useSharedValue(1);
  const dotOpacity = useSharedValue(0.6);
  // Mode allégé (lib/lightMode.js), lu ICI (TopBar est mémoïsée) : niveau 1 = deux fois plus
  // lent ; niveau 2 = point fixe (opaque en cours, plus pâle en pause : l'info reste lisible).
  const slow = slowFactor(useLightLevel());
  useEffect(() => {
    if (isPaused) {
      cancelAnimation(dotScale);
      cancelAnimation(dotOpacity);
      dotScale.value = withTiming(1, { duration: 300 });
      dotOpacity.value = withTiming(0.5, { duration: 300 });
    } else if (slow == null) {
      cancelAnimation(dotScale);
      cancelAnimation(dotOpacity);
      dotScale.value = withTiming(1, { duration: 400 });
      dotOpacity.value = withTiming(0.9, { duration: 400 });
    } else {
      dotScale.value = withRepeat(
        withSequence(
          withTiming(1.3, { duration: 500 * slow, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 500 * slow, easing: Easing.inOut(Easing.ease) })
        ),
        -1
      );
      dotOpacity.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 500 * slow, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.4, { duration: 500 * slow, easing: Easing.inOut(Easing.ease) })
        ),
        -1
      );
    }
    return () => {
      cancelAnimation(dotScale);
      cancelAnimation(dotOpacity);
    };
  }, [isPaused, slow]);
  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: dotScale.value }],
    opacity: dotOpacity.value,
  }));

  const { settings } = useSettings();
  const holds = holdDurations(settings.rainMode);
  return (
    <View style={styles.topBar}>
      <View style={[styles.topRow, slim && styles.topRowSlim]}>
        <LongPressButton
          label={slim ? undefined : 'Retour'}
          size={slim ? 40 : 44}
          duration={holds.quit}
          tone={tone}
          ringColor={tokens.primary}
          labelColor={tokens.muted}
          onComplete={onReturn}
        >
          <AppIcon name="back" size={20} color={tokens.primary} />
        </LongPressButton>

        <View style={styles.topCenter}>
          <Text style={[styles.topName, { color: tokens.tertiary }]}>{name}</Text>
          <View style={styles.topTagRow}>
            <Animated.View
              style={[styles.statusDot, { backgroundColor: tokens.primary }, dotStyle]}
            />
            <Text style={[styles.topTag, { color: tokens.primary }]}>{tag}</Text>
          </View>
        </View>

        <View style={styles.topRight}>
          <Text style={[styles.topRoundLabel, { color: tokens.tertiary }]}>TOUR</Text>
          <Text style={[styles.topRoundValue, { color: tokens.primary }]}>{roundLabel}</Text>
        </View>
      </View>

      {/* Avancement global jusqu'à l'objectif de la séance. Volontairement
          insensible à la pause : elle ne change ni de couleur ni de rythme,
          elle dit seulement où on en est. Les découpes matérialisent les
          phases (tours EMOM, travail/repos TABATA, blocs MIX). */}
      <ProgressStrip tokens={tokens} progress={progress} markers={markers} />
    </View>
  );
}, (a, b) =>
  a.tokens === b.tokens &&
  a.tone === b.tone &&
  a.name === b.name &&
  a.tag === b.tag &&
  a.roundLabel === b.roundLabel &&
  a.progress === b.progress &&
  a.isPaused === b.isPaused &&
  a.slim === b.slim &&
  a.onReturn === b.onReturn &&
  sameNumbers(a.markers, b.markers)
);

// Barre d'avancement de la séance (barre du haut et palier micro) : même dessin des deux
// côtés. Insensible à la pause (voir le commentaire de TopBar).
const ProgressStrip = memo(function ProgressStrip({ tokens, progress, markers }) {
  return (
    <View style={[styles.progressTrack, { backgroundColor: tokens.ringInactive }]}>
      <View
        style={[
          styles.progressFill,
          {
            backgroundColor: tokens.secondary,
            width: `${Math.min(100, progress * 100)}%`,
          },
        ]}
      />
      {(markers ?? []).map((m, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={[
            styles.progressNotch,
            { backgroundColor: tokens.trackNotch, left: `${m * 100}%` },
          ]}
        />
      ))}
    </View>
  );
}, (a, b) => a.tokens === b.tokens && a.progress === b.progress && sameNumbers(a.markers, b.markers));

// ─── Palier micro : seulement les chiffres ────────────────────────────────────
// Fenêtre minuscule (lib/windowTiers.js, hors MIX) : le chiffre prend toute la place, avec
// le tour et la phase au-dessus et la barre d'avancement en dessous. Rien d'autre ne tient :
// les commandes sortent d'un appui n'importe où sur cet écran (MicroControls).
const RunMicro = memo(function RunMicro({
  tokens,
  width,
  height,
  timeText,
  roundLabel,
  phaseLabel,
  isPaused,
  progress,
  markers,
  timeStyle,
  phaseLabelStyle,
  onPress,
}) {
  const size = microDigitsSize(width, height, timeText.length);
  const short = height < 150;
  // « 3/8 » seulement quand il y a des tours : un AMRAP (« ∞ ») n'a rien à compter ici.
  const hasRounds = /\d\s*\/\s*\d/.test(roundLabel || '');
  return (
    <Pressable
      style={styles.microRoot}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Afficher les commandes"
    >
      <View
        style={[
          styles.microInfo,
          { height: microInfoHeight(height), justifyContent: hasRounds ? 'space-between' : 'center' },
        ]}
      >
        {hasRounds ? (
          <Text
            style={[styles.microRound, short && styles.microRoundShort, { color: tokens.primary }]}
            numberOfLines={1}
          >
            {roundLabel}
          </Text>
        ) : null}
        <Animated.Text
          style={[
            styles.microPhase,
            short && styles.microPhaseShort,
            { color: isPaused ? tokens.primary : tokens.tertiary },
            phaseLabelStyle,
          ]}
          numberOfLines={1}
        >
          {isPaused ? 'EN PAUSE' : phaseLabel}
        </Animated.Text>
      </View>
      <View style={styles.microDigits}>
        <Animated.Text
          style={[
            styles.microTime,
            {
              color: tokens.primary,
              fontSize: size,
              lineHeight: Math.round(size * 1.05),
              letterSpacing: Math.round(size * MICRO_TRACKING),
            },
            timeStyle,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
        >
          {timeText}
        </Animated.Text>
      </View>
      <ProgressStrip tokens={tokens} progress={progress} markers={markers} />
    </Pressable>
  );
}, (a, b) =>
  // Comme TopBar : `markers` est un tableau recréé à chaque tick de 100 ms, on compare son
  // contenu ; le reste ne change qu'une fois par seconde ou par phase.
  a.tokens === b.tokens &&
  a.width === b.width &&
  a.height === b.height &&
  a.timeText === b.timeText &&
  a.roundLabel === b.roundLabel &&
  a.phaseLabel === b.phaseLabel &&
  a.isPaused === b.isPaused &&
  a.progress === b.progress &&
  a.timeStyle === b.timeStyle &&
  a.phaseLabelStyle === b.phaseLabelStyle &&
  a.onPress === b.onPress &&
  sameNumbers(a.markers, b.markers)
);

// Commandes du palier micro, posées PAR-DESSUS le chiffre : un voile semi-transparent (le chiffre
// reste lisible dessous) + la même rangée que les commandes du bas, réduite pour tenir. Un appui
// sur le voile, à côté des boutons, les referme ; sinon elles se referment seules (voir
// MICRO_AUTOHIDE_MS). `onActivity` relance ce délai à chaque appui — y compris le début d'un
// maintien (le toucher remonte jusqu'ici même quand un bouton le prend).
const MicroControls = memo(function MicroControls({
  width,
  height,
  onDismiss,
  onActivity,
  onReturn,
  ...controls
}) {
  const { settings } = useSettings();
  const holds = holdDurations(settings.rainMode);
  const { tokens, tone } = controls;
  // Texte noir sur fond jaune (TABATA) : un voile CLAIR garde les chiffres et les boutons lisibles.
  const scrim = tone === 'dark' ? 'rgba(255,255,255,0.34)' : 'rgba(0,0,0,0.42)';
  return (
    <Animated.View
      entering={FadeIn.duration(140)}
      exiting={FadeOut.duration(140)}
      style={styles.microOverlay}
      onTouchStart={onActivity}
      onTouchEnd={onActivity}
    >
      <Pressable
        style={[styles.microScrim, { backgroundColor: scrim }]}
        onPress={onDismiss}
        accessibilityLabel="Masquer les commandes"
      >
        <BottomControls
          {...controls}
          embedded
          fitW={width}
          fitH={height}
          hideLabels={!microShowsLabels(height)}
        />
        {microShowsReturn(height) ? (
          // « Retour » (jette la séance) : dans un coin, même maintien que la barre du haut.
          <View style={styles.microReturn}>
            <LongPressButton
              size={36}
              duration={holds.quit}
              tone={tone}
              ringColor={tokens.primary}
              labelColor={tokens.muted}
              onComplete={onReturn}
            >
              <AppIcon name="back" size={16} color={tokens.primary} />
            </LongPressButton>
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
});

const NEXT_MODE_NAMES = { amrap: 'AMRAP', emom: 'EMOM', tabata: 'TABATA', basic: 'BASIC' };

// « ENSUITE » — pendant un bloc REPOS d'un MIX, le prochain exercice écrit
// noir sur blanc (nom, format, tours, charge). La voix le dit déjà, mais
// quand on ne retient pas ce qu'on vient d'entendre il faut pouvoir le lire.
// Rien si le bloc suivant est lui-même un repos, ou s'il n'y en a plus.
const NextUp = memo(function NextUp({ next, weight = 0, editable, onWeightPress, tokens, compact, mini }) {
  const typed = (next.label || '').trim();
  const mode = NEXT_MODE_NAMES[next.type];
  const name = typed || mode || 'Exercice';
  const parts = [];
  if (typed && mode) parts.push(mode);
  if (next.type === 'amrap' && next.seconds > 0) parts.push(`${Math.max(1, Math.round(next.seconds / 60))} MIN`);
  else if (next.rounds > 1) parts.push(`${next.rounds} TOURS`);
  // Charge prévue : toujours dite (50 KG, ou « Poids de corps »), pour préparer
  // la machine pendant le repos.
  const weightText = weight > 0 ? `${String(weight).replace('.', ',')} KG` : 'POIDS DE CORPS';

  if (mini) {
    return (
      <Text style={[styles.nextMini, { color: tokens.secondary }]} numberOfLines={1}>
        ENSUITE · {name} · {weightText}
      </Text>
    );
  }
  return (
    <Animated.View
      entering={FadeIn.duration(260)}
      style={[
        styles.nextCard,
        compact && styles.nextCardCompact,
        { backgroundColor: tokens.chipBg, borderColor: tokens.chipBorder },
      ]}
    >
      <Text style={[styles.nextLabel, { color: tokens.muted }]}>Ensuite</Text>
      <Text
        style={[styles.nextName, { color: tokens.primary, fontSize: compact ? 20 : 24 }]}
        numberOfLines={2}
      >
        {name}
      </Text>
      {parts.length > 0 && (
        <Text style={[styles.nextMeta, { color: tokens.tertiary }]} numberOfLines={1}>
          {parts.join(' · ')}
        </Text>
      )}
      {editable ? (
        <PressTap
          onPress={onWeightPress}
          tapScale={0.95}
          accessibilityLabel={`Poids prévu : ${weightText}. Modifier`}
          containerStyle={styles.nextWeightWrap}
          style={[styles.nextWeightChip, { borderColor: tokens.primary }]}
        >
          <Text style={[styles.nextWeightLabel, { color: tokens.muted }]}>PRÉVU</Text>
          <Text style={[styles.nextWeightValue, { color: tokens.primary }]}>{weightText}</Text>
          <AppIcon name="edit" size={13} color={tokens.primary} />
        </PressTap>
      ) : (
        <Text style={[styles.nextMeta, { color: tokens.primary }]} numberOfLines={1}>
          {weightText}
        </Text>
      )}
    </Animated.View>
  );
}, (a, b) =>
  a.tokens === b.tokens && a.compact === b.compact && a.mini === b.mini &&
  a.weight === b.weight && a.editable === b.editable && a.onWeightPress === b.onWeightPress &&
  sameNext(a.next, b.next)
);

const PhasesPills = memo(function PhasesPills({ phases, tokens }) {
  if (!phases || phases.length === 0) return null;
  // Même capsules que le déroulé de l'accueil : la phase en cours est pleine
  // et un peu plus haute, les phases faites en retrait, les suivantes éteintes.
  const segments = phases.map((p) => {
    const rest = p.type === 'rest';
    return { kind: rest ? 'rest' : 'work', weight: rest ? 1 : 2, status: p.status };
  });
  return (
    <View style={styles.phasesWrap}>
      <Text style={[styles.derouleLabel, { color: tokens.muted }]}>Déroulé</Text>
      <PhaseBar
        segments={segments}
        active={tokens.ringActive}
        inactive={tokens.ringInactive}
        done={tokens.chipDone}
      />
    </View>
  );
}, (a, b) => a.tokens === b.tokens && samePhases(a.phases, b.phases));

function PhaseChip({ index, isCurrent, bg, border, color, label, tokens }) {
  const entryY = useSharedValue(16);
  const entryOpacity = useSharedValue(0);
  const entryScale = useSharedValue(0.85);
  useEffect(() => {
    const delay = 350 + index * 50;
    entryY.value = withDelay(delay, withSpring(0, springEnergetic));
    entryOpacity.value = withDelay(delay, withTiming(1, { duration: 300 }));
    entryScale.value = withDelay(delay, withSpring(1, springEnergetic));
  }, []);
  const entryStyle = useAnimatedStyle(() => ({
    opacity: entryOpacity.value,
    transform: [{ translateY: entryY.value }, { scale: entryScale.value }],
  }));

  // Pulse ring sur le chip current
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0);
  useEffect(() => {
    if (isCurrent) {
      pulseScale.value = withRepeat(
        withSequence(
          withTiming(1.15, { duration: 750, easing: Easing.out(Easing.ease) }),
          withTiming(1, { duration: 0 })
        ),
        -1
      );
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 0 }),
          withTiming(0, { duration: 750, easing: Easing.out(Easing.ease) })
        ),
        -1
      );
    } else {
      cancelAnimation(pulseScale);
      cancelAnimation(pulseOpacity);
      pulseOpacity.value = 0;
    }
    return () => {
      cancelAnimation(pulseScale);
      cancelAnimation(pulseOpacity);
    };
  }, [isCurrent]);
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
    transform: [{ scale: pulseScale.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.phaseChip,
        { backgroundColor: bg, borderColor: border },
        entryStyle,
      ]}
    >
      {isCurrent && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.phaseChipPulse,
            { borderColor: tokens.primary },
            pulseStyle,
          ]}
        />
      )}
      <Text style={[styles.phaseText, { color }]}>{label}</Text>
    </Animated.View>
  );
}

// Largeur naturelle de la rangée des commandes : 64 + 28 + 92 + 28 + 64 (276, voir
// controlsScale dans lib/windowTiers.js).

// Bulle de charge (« + kg ») : elle a une place FIXE, tout au bout de la
// rangée des commandes, après le bouton Skip. Jamais dans l'emplacement de
// Skip : celui-ci apparaît et disparaît selon la phase (REPOS, bloc BASIC en
// travail…), la bulle sauterait à chaque changement. Pour lui faire de la
// place sans la coller à Skip, la rangée rétrécit un peu quand elle est là :
// marge du bord (8) + bulle (48) + respiration (6), de chaque côté pour que
// la rangée reste centrée.
const WEIGHT_BUBBLE_SIZE = 48;
const WEIGHT_BUBBLE_EDGE = 8;
const CONTROLS_ACCESSORY_RESERVE = 2 * (WEIGHT_BUBBLE_EDGE + WEIGHT_BUBBLE_SIZE + 6);
// Marge basse des commandes (styles.bottom / styles.bottomReduced).
const BOTTOM_PAD = 56;
const BOTTOM_PAD_REDUCED = 12;

const BottomControls = memo(function BottomControls({
  tokens,
  tone,
  timerColor,
  isPaused,
  onReset,
  onPauseToggle,
  onSkip,
  skipLabel = 'Skip',
  showEndWork,
  endWorkLabel,
  onEndWork,
  hideSkip,
  showFinish,
  finishLabel = 'Fin',
  onFinish,
  accessory = null,
  // `embedded` : posées par-dessus le chiffre dans le palier micro (MicroControls) — sans marges
  // autour, réduites pour tenir dans la fenêtre (fitW × fitH) ; `hideLabels` : pas de libellés
  // sous les boutons ronds quand la fenêtre est très basse.
  embedded = false,
  fitW,
  fitH,
  hideLabels = false,
}) {
  // (V) Les commandes gardent leur taille de cible (on les vise en plein
  // effort, parfois en sueur) : seule la marge autour se resserre.
  const level = useLayoutLevel();
  const isReduced = level === 'mini' || level === 'compact';
  // (V) Fenêtre ÉTROITE : la rangée fait 276 dp (64 + 28 + 92 + 28 + 64) et
  // reste centrée, donc dans une fenêtre plus étroite Reset et Skip sortaient
  // de chaque côté — le chrono devenait inutilisable (retour d'un bêta-testeur
  // Samsung, fenêtre flottante réduite de côté). Tout se réduit
  // proportionnellement pour que la rangée tienne ; k vaut 1 dès que la place
  // suffit, donc rien ne change sur un téléphone normal.
  const { width: windowW } = useWindowSize();
  const k = embedded
    ? embeddedControlsScale(fitW ?? windowW, fitH ?? Infinity)
    : controlsScale(windowW, accessory ? CONTROLS_ACCESSORY_RESERVE : 24);
  const sideSize = Math.round(64 * k);
  const centerSize = Math.round(92 * k);
  const rowGap = Math.round(28 * k);
  const { settings } = useSettings();
  const holds = holdDurations(settings.rainMode);
  return (
    <View style={[styles.bottom, isReduced && styles.bottomReduced, embedded && styles.bottomEmbedded]}>
      <View style={[styles.bottomRow, { gap: rowGap }]}>
        <LongPressButton
          label={hideLabels ? undefined : 'Reset'}
          size={sideSize}
          duration={holds.reset}
          tone={tone}
          ringColor={tokens.primary}
          labelColor={tokens.muted}
          onComplete={onReset}
        >
          <AppIcon name="reset" size={Math.round(24 * k)} color={tokens.primary} />
        </LongPressButton>

        {/* (V) Bouton central — porcelaine (recette 'solid' de
            lib/buttonTokens.js : dégradé ; `flat` = sans ombre noire ni
            liseré sombre, qui faisaient une bordure noire, v14.1.1) + lueur
            diffuse qui respire à la couleur du mode tant que la séance
            tourne, et s'éteint en pause : la lueur qui s'arrête EST
            l'information. */}
        <View style={[styles.centralWrap, { width: centerSize, height: centerSize }]}>
          <PulseGlow color={timerColor || tokens.ctaBg} size={centerSize} active={!isPaused} />
          {showEndWork ? (
            <IconButton
              size={centerSize}
              variant="solid"
              tone={tone}
              flat
              onPress={holds.endWork > 0 ? () => {} : onEndWork}
              accessibilityLabel={endWorkLabel}
              icon={
                <Text
                  style={[
                    styles.centralLabel,
                    {
                      color: tokens.ctaText,
                      fontSize: Math.round(24 * k),
                      lineHeight: Math.round(29 * k),
                    },
                  ]}
                  numberOfLines={1}
                >
                  {endWorkLabel}
                </Text>
              }
            />
          ) : (
            <IconButton
              size={centerSize}
              variant="solid"
              tone={tone}
              flat
              onPress={holds.pause > 0 ? () => {} : onPauseToggle}
              accessibilityLabel={isPaused ? 'Reprendre' : 'Pause'}
              icon={
                <AppIcon
                  name={isPaused ? 'play' : 'pause'}
                  size={Math.round(30 * k)}
                  color={tokens.ctaText}
                />
              }
            />
          )}
          {showEndWork
            ? holds.endWork > 0 && (
                <HoldOverlay size={centerSize} color={tokens.ctaText} duration={holds.endWork} onComplete={onEndWork} />
              )
            : holds.pause > 0 && (
                <HoldOverlay size={centerSize} color={tokens.ctaText} duration={holds.pause} onComplete={onPauseToggle} />
              )}
        </View>

        {showFinish ? (
          // « Quitter » prend la place de Skip (AMRAP, TABATA, BASIC, EMOM).
          // Direct en mode normal (un appui) ; Pluie et Orage gardent le
          // maintien (voir lib/rainMode.js). La séance est gardée de toute façon.
          <LongPressButton
            label={hideLabels ? undefined : finishLabel}
            size={sideSize}
            duration={holds.finish}
            tone={tone}
            ringColor={tokens.primary}
            labelColor={tokens.muted}
            onComplete={onFinish}
          >
            <AppIcon name="finish" size={Math.round(18 * k)} color={tokens.primary} />
          </LongPressButton>
        ) : hideSkip ? (
          <View style={{ width: sideSize, height: sideSize }} />
        ) : (
          <LongPressButton
            label={hideLabels ? undefined : skipLabel}
            size={sideSize}
            duration={holds.skip}
            tone={tone}
            ringColor={tokens.primary}
            labelColor={tokens.muted}
            onComplete={onSkip}
          >
            <AppIcon name="skip" size={Math.round(24 * k)} color={tokens.primary} />
          </LongPressButton>
        )}
      </View>

      {accessory ? (
        // Posée dans le conteneur plein écran (pas dans la rangée) : une vue
        // enfant qui déborde de son parent ne reçoit pas les appuis sur Android.
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            right: WEIGHT_BUBBLE_EDGE,
            bottom:
              (isReduced ? BOTTOM_PAD_REDUCED : BOTTOM_PAD) +
              Math.round((centerSize - WEIGHT_BUBBLE_SIZE) / 2),
          }}
        >
          {accessory}
        </View>
      ) : null}
    </View>
  );
});

// Petite bulle à droite : « + kg » tant qu'aucune charge n'est renseignée, la
// charge sinon. Discrète en effort, bien visible en repos (c'est le moment où
// les mains sont libres).
function WeightBubble({ tokens, value, strong, caption, hint, onPress }) {
  const filled = value != null;
  return (
    <View pointerEvents="box-none">
      {caption ? (
        <Text
          pointerEvents="none"
          style={[styles.weightCaption, { color: tokens.muted }]}
          numberOfLines={1}
        >
          {`POIDS ${caption}`}
        </Text>
      ) : null}
      <PressTap
        onPress={onPress}
        tapScale={0.92}
        accessibilityLabel={filled ? `Charge ${value} kilos, modifier` : 'Renseigner la charge'}
        style={[
          styles.weightBubble,
          {
            backgroundColor: tokens.chipBg,
            borderColor: strong ? tokens.primary : tokens.chipBorder,
            opacity: strong ? 1 : 0.55,
          },
        ]}
      >
        <Text style={[styles.weightMain, { color: tokens.primary }]}>
          {filled ? String(value).replace('.', ',') : '+'}
        </Text>
        <Text style={[styles.weightUnit, { color: tokens.tertiary }]}>kg</Text>
      </PressTap>
      {/* Conseil de charge disponible : petite flèche en coin (le détail est dans la feuille). */}
      {hint ? (
        <View pointerEvents="none" style={[styles.weightHint, { backgroundColor: tokens.primary }]}>
          <AppIcon name="up" size={10} color={tokens.primary === '#FFFFFF' ? '#0A0A0A' : '#FFFFFF'} strokeWidth={2.6} />
        </View>
      ) : null}
    </View>
  );
}

const fallbackState = () => ({
  phase: '',
  phaseLabel: '—',
  phaseSecondsTotal: 0,
  phaseSecondsLeft: 0,
  currentRound: 0,
  totalRounds: 0,
  roundLabel: '—',
  totalSecondsTarget: 0,
  totalProgress: 0,
  ringProgress: 0,
  isComplete: false,
  phaseMarkers: [],
  phasesList: [],
});

const styles = StyleSheet.create({
  // Racine de l'écran de séance (le fond est posé dessous par RunBackdrop).
  screenRoot: { flex: 1 },
  safe: { flex: 1 },

  weightBubble: {
    width: WEIGHT_BUBBLE_SIZE,
    height: WEIGHT_BUBBLE_SIZE,
    borderRadius: WEIGHT_BUBBLE_SIZE / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Légende posée au-dessus de la bulle (hors flux : ne change pas sa taille).
  weightHint: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weightCaption: {
    position: 'absolute',
    top: -14,
    left: -20,
    width: WEIGHT_BUBBLE_SIZE + 40,
    textAlign: 'center',
    fontFamily: fonts.sansBold,
    fontSize: 8,
    letterSpacing: 1.2,
  },
  weightMain: { fontFamily: fonts.monoExtraBold, fontSize: 16, lineHeight: 20 },
  weightUnit: { fontFamily: fonts.sansBold, fontSize: 9, letterSpacing: 1 },

  topBar: {
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  // Fenêtre basse : barre du haut plus serrée (lib/windowTiers.js, TOPBAR_SLIM_H).
  topRowSlim: { marginBottom: 8 },
  topCenter: {
    alignItems: 'center',
    paddingTop: 4,
  },
  topName: {
    fontFamily: fonts.sansSemibold,
    fontSize: 10,
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  topTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  topTag: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    letterSpacing: -0.4,
  },
  topRight: {
    alignItems: 'flex-end',
    paddingTop: 4,
  },
  topRoundLabel: {
    fontFamily: fonts.sansSemibold,
    fontSize: 10,
    letterSpacing: 2.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  topRoundValue: {
    fontFamily: fonts.monoExtraBold,
    fontSize: 20,
  },
  // Même langage que les capsules du déroulé : pleine largeur mais plus
  // épaisse et arrondie, remplissage adouci (pas le blanc plein).
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressNotch: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 3,
    // `left` est le pourcentage exact de la frontière : on recentre le trait
    // dessus au lieu de le faire démarrer après.
    marginLeft: -1.5,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  ringWrap: {
    width: 320,
    height: 320,
    marginBottom: 32,
  },
  ringCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phaseLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 4,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  bigTime: {
    fontFamily: fonts.monoExtraBold,
    fontSize: 76,
    letterSpacing: -3,
    lineHeight: 80,
    includeFontPadding: false,
  },
  restantLabel: {
    fontFamily: fonts.sansSemibold,
    fontSize: 10,
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginTop: 8,
  },

  phasesWrap: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
  },
  nextCard: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 16,
  },
  nextCardCompact: { paddingVertical: 8, marginBottom: 10 },
  nextLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 2.7,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  nextName: {
    fontFamily: fonts.sansExtraBold,
    textAlign: 'center',
  },
  nextMeta: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.8,
    marginTop: 4,
  },
  nextWeightWrap: { marginTop: 8 },
  nextWeightChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  nextWeightLabel: { fontFamily: fonts.sansBold, fontSize: 9, letterSpacing: 2 },
  nextWeightValue: { fontFamily: fonts.sansExtraBold, fontSize: 14, letterSpacing: 1 },
  reorderHint: {
    position: 'absolute',
    left: 0,
    right: 0,
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  nextMini: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2,
    marginTop: 6,
    textAlign: 'center',
  },
  derouleLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 2.7,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  phasesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  phaseChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 40,
    alignItems: 'center',
    overflow: 'visible',
  },
  phaseChipPulse: {
    position: 'absolute',
    top: -2,
    left: -2,
    right: -2,
    bottom: -2,
    borderWidth: 2,
    borderRadius: 999,
  },
  phaseText: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },

  bottom: {
    paddingHorizontal: 24,
    // Les commandes tombaient trop près du bord bas (et du geste système
    // Android) : on les remonte franchement. S'ajoute à l'inset bas du
    // SafeAreaView. Remonté une deuxième fois (36→56, 24/09/2026) — retour
    // utilisateur terrain : posé sur un support à la salle, le bouton
    // restait trop bas pour l'atteindre confortablement sans prendre le
    // téléphone en main. Fixe, pas de réglage utilisateur (drag) : jugé
    // superflu face à une valeur qui marche pour tout le monde.
    paddingBottom: 56,
    paddingTop: 12,
  },
  // (V) Mise en page réduite — voir lib/responsive.js
  bottomReduced: {
    paddingBottom: 12,
    paddingTop: 6,
  },
  centerReduced: {
    paddingHorizontal: 12,
  },
  // Commandes posées par-dessus le chiffre (palier micro) : pas de marges autour.
  bottomEmbedded: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  // ── Palier micro (fenêtre minuscule) ──
  microRoot: {
    flex: 1,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 6,
  },
  microInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  microRound: {
    fontFamily: fonts.monoExtraBold,
    fontSize: 15,
  },
  microRoundShort: { fontSize: 12 },
  microPhase: {
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  microPhaseShort: { fontSize: 9, letterSpacing: 1.5 },
  microDigits: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Pleine largeur : adjustsFontSizeToFit a besoin d'une boîte à mesurer (piège n°11 : ce
  // texte est en flux normal, pas en surimpression, donc Android le réduit proprement).
  microTime: {
    fontFamily: fonts.monoExtraBold,
    includeFontPadding: false,
    textAlign: 'center',
    alignSelf: 'stretch',
  },
  // Voile + commandes : par-dessus tout l'écran de séance.
  microOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
  },
  microScrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  microReturn: {
    position: 'absolute',
    top: 8,
    left: 8,
  },
  miniCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPhaseLabel: {
    fontSize: 10,
    letterSpacing: 3,
    marginBottom: 2,
  },
  miniRestantLabel: {
    marginTop: 2,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  // Pas d'overflow:hidden : la lueur de PulseGlow déborde autour du bouton.
  centralWrap: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // « REPOS » / « FINI » dans le bouton central : la police des chiffres
  // géants (Anton). lineHeight à ×1,2 de la taille, sinon Android rogne les
  // lettres (piège n°19).
  centralLabel: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: 1.2,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
