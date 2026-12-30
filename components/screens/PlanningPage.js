import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, TextInput, StyleSheet, Keyboard } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import RevealBox from '../common/RevealBox';
import { ScrollRevealScope, useScrollReveal } from '../common/ScrollReveal';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import PressTap from '../common/PressTap';
import PageDots from '../common/PageDots';
import Button from '../common/Button';
import AppIcon from '../common/AppIcon';
import MixPill from '../common/MixPill';
import IconButton from '../common/IconButton';
import BlockSheet from '../common/BlockSheet';
import ConfirmSheet from '../common/ConfirmSheet';
import PlanningLinkedMixSheet from '../common/PlanningLinkedMixSheet';
import ExerciseLibrarySheet from '../common/ExerciseLibrarySheet';
import ExerciseDetailSheet from '../common/ExerciseDetailSheet';
import MixLibrarySheet from '../common/MixLibrarySheet';
import { usePremium } from '../../hooks/usePremium';
import { gatePromptText } from '../../lib/premiumFeatures';
import { useCarriedBlock } from '../../hooks/useCarriedBlock';
import { carryBlock, dropCarried, setPlanningInView } from '../../lib/carriedBlock';
import SaveFlashRing from '../common/SaveFlashRing';
import MiniToast from '../common/MiniToast';
import { goBackSafe, goHomeClean } from '../../lib/navigation';
import { fonts } from '../../lib/fonts';
import { categoryChip, getCategory } from '../../lib/exercises';
import { SoftFill } from '../common/SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { ROUND_SIZE } from '../../lib/buttonTokens';
import { loadHistory } from '../../lib/history';
import { buildMixFromBlock, linkToLibraryEntry } from '../../lib/planningMix';
import { useLongPress } from '../../hooks/useLongPress';
import { haptic } from '../../hooks/useHaptic';
import { useKeyboardHeight, scrollToFocusedInput } from '../../hooks/useKeyboardHeight';
import { useTimers } from '../../contexts/TimersContext';
import { useMixLauncher } from '../../hooks/useMixLauncher';
import { usePlanningMixLink } from '../../hooks/usePlanningMixLink';
import { linkedMixOfBlock } from '../../lib/libraryLimits';
import ChipRow from '../common/ChipRow';
import { findProgressionAdvice } from '../../lib/progression';
import BlockTagsSheet from '../common/BlockTagsSheet';
import BlockEvolutionSheet from '../common/BlockEvolutionSheet';
import BlockMatchCard from './BlockMatchCard';
import { canShowMatch, dayBlocks } from '../../lib/blockMatchShape';
import MiniCurve from '../common/MiniCurve';
import { usePremiumGate } from '../../hooks/usePremiumGate';
import { loadBlockLoads } from '../../lib/blockLoads';
import { ensureBlockLoadsBackfilled } from '../../lib/blockLoadsBackfill';
import {
  adviceText,
  blockAccentCategory,
  blockAdvice,
  blockEvolution,
  curveRows,
  evolutionText,
  indexSeries,
  previewTags,
  tagDetailText,
} from '../../lib/blockCardShape';
import {
  DAYS,
  addBlock,
  addTag,
  archiveDay,
  countDay,
  duplicateBlock,
  emptyPlanning,
  daysUsedThisWeek,
  formatArchiveDate,
  getDay,
  isBlockLaunchable,
  loadPlanning,
  moveBlock,
  removeBlock,
  removeTag,
  renameBlock,
  reopenBlock,
  reopenDay,
  setDayNote,
  todayKey,
  updateTag,
  withTagOrder,
  writePlanning,
} from '../../lib/planning';
import { SOFT_EDGE } from '../../lib/softEdge';
import EmptyState from '../common/EmptyState';
import { AnimatedSoftScrollView } from '../common/SoftScroll';

// Agrandissement de la rangée des jours quand elle est « zoomée » (voir rowZoomed).
const ROW_ZOOM_SCALE = 1.1;
// Dé-zoom doux et lent de la rangée quand personne ne touche la page depuis
// IDLE_ZOOM_MS (demande du 10/12) : un seul passage par pause, relancé par tout
// toucher sur la page (un toucher sur un jour re-zoome la rangée).
const IDLE_ZOOM_MS = 3000;
const IDLE_UNZOOM_DURATION_MS = 1100;

// Aucun conseil : une seule référence, pour ne pas redessiner la page pour rien.
const NO_ADVICE = {};
// Historique des charges pas encore lu (ou verrouillé) : une seule référence vide, partagée.
const NO_INDEX = new Map();
// Porte Premium de la case « Évolution » : la même que la courbe du Profil (lib/premiumFeatures.js).
const EVOLUTION_GATE = 'stats.progression';
// Couleur MIX (lib/timers-config.js) : la carte d'un bloc "activable" se
// teinte de cette couleur sans jamais perdre sa base noire (jamais remplacer
// une couleur, voir CLAUDE.md), même geste que le reste de l'app.
const MIX_COLOR = '#9575FF';

const ARCHIVE_HOLD_MS = 2000;
// Note du jour : sauvegardée toute seule dès que la frappe s'arrête 2 s (en
// plus de la sauvegarde à la perte de focus).
const NOTE_AUTOSAVE_MS = 2000;
// Durée d'affichage du message « Bloc déplacé ».
const TOAST_MS = 3600;
// Note en cours de saisie : distance gardée sous le haut de la zone qui
// défile, et au-dessus du clavier.
const NOTE_SCROLL_OFFSET = 16;
const NOTE_KEYBOARD_GAP = 12;
const NOTE_MIN_H = 44;

function PlanningContent({
  width,
  height,
  screenH,
  pageIndex,
  onSelectPage,
  onSheetChange,
  // { dayKey, blockId, tagId } : arrivée depuis le conseil de surcharge
  // progressive de l'accueil (lib/progression.js) — on se place sur le jour
  // et on ouvre la fiche de l'étiquette pour ajuster la charge.
  focus = null,
  isPremium = false,
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { saveCurrentMix, library } = useTimers();
  // Bloc emporté (la pastille) : le bouton « Emporter » de la fiche des étiquettes le lit, et la
  // pastille se cache tant que cette page est à l'écran (la fiche du bloc y est déjà).
  const carriedState = useCarriedBlock();
  // Au focus de l'écran seulement : si on ouvre les Réglages depuis le Planning, il reste monté
  // dessous et la pastille doit réapparaître.
  useFocusEffect(
    useCallback(() => {
      setPlanningInView(pageIndex === 1);
      return () => setPlanningInView(false);
    }, [pageIndex])
  );
  const planningMixLink = usePlanningMixLink();
  const launchMix = useMixLauncher();
  const [planning, setPlanning] = useState(emptyPlanning);
  // Faux tant que le planning n'est pas lu : sans ça « Aucun bloc » clignotait un instant avant les vrais blocs.
  const [planningLoaded, setPlanningLoaded] = useState(false);
  // Rangée des 7 jours : zoomée à l'arrivée, rétrécie par un toucher hors de
  // la rangée, re-zoomée par un toucher sur un jour (demande du 10/12).
  const [rowZoomed, setRowZoomed] = useState(true);
  const rowScale = useSharedValue(ROW_ZOOM_SCALE);
  // Dé-zoom lent quand rien n'est touché depuis 3 s (voir armIdle) ; sinon 220 ms.
  const slowUnzoom = useRef(false);
  useEffect(() => {
    const duration = slowUnzoom.current ? IDLE_UNZOOM_DURATION_MS : 220;
    slowUnzoom.current = false;
    rowScale.value = withTiming(rowZoomed ? ROW_ZOOM_SCALE : 1, { duration });
  }, [rowZoomed, rowScale]);
  const rowZoomStyle = useAnimatedStyle(() => ({
    transform: [{ scale: rowScale.value }],
  }));
  const rowZoomedRef = useRef(true);
  rowZoomedRef.current = rowZoomed;
  const idleTimer = useRef(null);
  const armIdle = useCallback(() => {
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      if (!rowZoomedRef.current) return;
      slowUnzoom.current = true;
      setRowZoomed(false);
    }, IDLE_ZOOM_MS);
  }, []);
  useEffect(() => {
    armIdle();
    return () => clearTimeout(idleTimer.current);
  }, [armIdle]);
  const [dayKey, setDayKey] = useState(() =>
    focus?.dayKey && DAYS.some((d) => d.key === focus.dayKey) ? focus.dayKey : todayKey()
  );
  const [usedDays, setUsedDays] = useState(() => new Set());
  // Conseils « tu peux monter » (Premium, lib/progression.js) : { [tagId]: conseil } pour les
  // étiquettes des blocs vivants, recalculés quand le planning change.
  const [adviceByTag, setAdviceByTag] = useState(NO_ADVICE);
  useEffect(() => {
    if (!isPremium) {
      setAdviceByTag(NO_ADVICE);
      return undefined;
    }
    let cancelled = false;
    findProgressionAdvice({ planning }).then((res) => {
      if (!cancelled) setAdviceByTag(Object.keys(res.byTagId).length ? res.byTagId : NO_ADVICE);
    });
    return () => {
      cancelled = true;
    };
  }, [planning, isPremium]);
  // Historique long des charges (lib/loadHistory.js), lu UNE fois par arrivée sur la page et rangé par
  // exercice (lib/blockCardShape.js) : chaque fiche de bloc n'y fait que des recherches. Réservé à Premium
  // comme la courbe du Profil : un non-Premium ne le lit même pas.
  const { locked: gateLocked, deny: gateDeny } = usePremiumGate();
  const evolutionLocked = gateLocked(EVOLUTION_GATE);
  const [historyIndex, setHistoryIndex] = useState(NO_INDEX);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [sheet, setSheet] = useState(null);
  // Les feuilles ne s'empilent jamais : « Étiquettes » retient ici la suite (fiche d'un exercice ou
  // bibliothèque) et la page l'ouvre APRÈS sa fermeture (closeListSheet).
  const afterListRef = useRef(null);
  // Incrémenté à chaque VRAIE sauvegarde de note (texte réellement changé) —
  // fait jouer SaveFlashRing autour du champ. Pas de bouton "Enregistrer" :
  // ce contour vert est la seule confirmation que la note a bien été prise.
  const [noteSaveTick, setNoteSaveTick] = useState(0);
  // Une seule ouverture automatique : revenir sur la page (useFocusEffect
  // rejoue à chaque retour) ne doit pas rouvrir la fiche dans le dos de
  // l'utilisateur qui vient de la fermer.
  const focusConsumed = useRef(false);
  // Exercice qu'on vient de choisir dans la bibliothèque : sa fiche habituelle
  // (charge, séries, repos) s'ouvre juste après la fermeture de la feuille. Elle
  // n'impose RIEN : on règle ce qu'on veut, ou on ferme (retour utilisateur du
  // 01/10/2026 : la version obligatoire allait trop loin). Une promesse plutôt
  // qu'une valeur : l'ajout écrit dans AsyncStorage pendant que la feuille se
  // ferme, la fermeture doit attendre son résultat pour savoir quelle étiquette
  // ouvrir.
  const pendingDetailRef = useRef(null);
  // Même principe à la création d'un bloc : la feuille « Nouveau bloc » se
  // ferme, puis la bibliothèque d'exercices du bloc créé s'ouvre d'elle-même
  // (sur le premier muscle touché). Rien d'imposé : on la ferme si on veut.
  // Promesse de l'id du bloc créé (null = rien à ouvrir).
  const pendingLibraryRef = useRef(null);
  // Suppression d'un bloc qui a son mix dans « Mes mix » depuis la feuille du bloc : la question (le remettre dans
  // mes créations / tout supprimer) s'ouvre APRÈS la fermeture de cette feuille, jamais par-dessus.
  const pendingLinkedRef = useRef(null);

  // Dernière version du planning, lisible depuis une minuterie ou une feuille
  // sans tomber sur une copie périmée (la sauvegarde auto d'une note peut
  // arriver pendant qu'une feuille est ouverte).
  const planningRef = useRef(planning);
  planningRef.current = planning;
  const mountedRef = useRef(true);

  // Message « Bloc déplacé vers … » : { text, dayKey }.
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const showToast = (next) => {
    clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  };
  // Lancer depuis le planning est réservé à Premium : le message dit juste CE qui
  // est réservé (lib/premiumFeatures.js), « Voir Premium » ouvre la page Premium.
  const showPremiumToast = () =>
    showToast({
      premium: true,
      text: gatePromptText('planning.launch'),
    });

  // Sauvegarde de la note du jour. `notePending` = le texte pas encore écrit
  // ({ dayKey, text }) : il porte SON jour, donc une sauvegarde qui part après
  // un changement de jour tombe quand même sur le bon. Les écritures passent
  // l'une derrière l'autre (`noteQueue`) : la seconde voit le résultat de la
  // première et ne rejoue pas le retour visuel pour le même texte.
  const noteTimer = useRef(null);
  const notePending = useRef(null);
  const noteQueue = useRef(Promise.resolve());

  const saveNote = useCallback((key, text) => {
    noteQueue.current = noteQueue.current
      .then(async () => {
        const dayNow = planningRef.current[key] ?? {};
        if (dayNow.archivedAt) return; // jour verrouillé entre-temps
        if (text === (dayNow.note || '')) return; // rien de changé : pas de sauvegarde, pas de flash
        const next = await setDayNote(planningRef.current, key, text);
        planningRef.current = next;
        if (!mountedRef.current) return;
        setPlanning(next);
        setNoteSaveTick((n) => n + 1); // contour vert (SaveFlashRing)
        haptic.light();
      })
      .catch(() => {});
  }, []);

  const flushNote = useCallback(() => {
    clearTimeout(noteTimer.current);
    noteTimer.current = null;
    const pending = notePending.current;
    notePending.current = null;
    if (pending) saveNote(pending.dayKey, pending.text);
  }, [saveNote]);

  useEffect(
    () => () => {
      mountedRef.current = false;
      clearTimeout(toastTimer.current);
      // Quitter la page avec une note pas encore écrite ne la perd pas.
      flushNote();
    },
    []
  );

  // Clavier et note du jour. L'app est bord à bord : Android ne réduit plus
  // la fenêtre, le clavier passe par-dessus la page (barre du bas comprise).
  // Une cale de la hauteur du clavier en fin de contenu permet de faire
  // défiler la note au-dessus de lui.
  const keyboardHeight = useKeyboardHeight();
  const keyboardSpacer = useAnimatedStyle(() => ({ height: keyboardHeight.value }));
  // Liste animée (apparition des cartes au fil du doigt) : sa poignée vient de Reanimated, comme celle des roues
  // (WheelPicker), et garde `scrollTo` pour amener la note au-dessus du clavier.
  const bodyRef = useAnimatedRef();
  const bodyContentRef = useRef(null);
  const revealScroll = useScrollReveal();
  const noteRef = useRef(null);
  const bodyH = useRef(0);
  const bottomBarH = useRef(0);
  // Hauteur max de la note tant que le clavier est ouvert : sur un petit
  // écran, une note de plusieurs lignes dépasserait la place restante et le
  // curseur finirait sous le clavier. Plafonnée, elle défile en interne et
  // garde le curseur visible.
  const [noteMaxH, setNoteMaxH] = useState(null);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      if (!noteRef.current?.isFocused()) return;
      if (bodyH.current > 0) {
        // Le clavier se mesure depuis le bas de l'écran : il recouvre d'abord
        // la barre du bas, puis le bas de la zone qui défile.
        const kb = Math.max(keyboardHeight.value, (e?.endCoordinates?.height ?? 0) + insets.bottom);
        const hidden = Math.max(0, kb - bottomBarH.current);
        const room = bodyH.current - hidden - NOTE_SCROLL_OFFSET - NOTE_KEYBOARD_GAP;
        setNoteMaxH(Math.max(NOTE_MIN_H, room));
      }
      setTimeout(() => scrollToFocusedInput(bodyRef, bodyContentRef, NOTE_SCROLL_OFFSET), 60);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setNoteMaxH(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [insets.bottom]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadPlanning().then((p) => {
        if (cancelled) return;
        setPlanning(p);
        setPlanningLoaded(true);
        if (focusConsumed.current || !focus?.blockId || !focus?.tagId) return;
        focusConsumed.current = true;
        // Vérifié sur le planning fraîchement lu, pas sur les params : entre
        // le conseil et l'arrivée ici, l'étiquette a pu être retirée — la
        // fiche lit `tag.weight` au montage et planterait sur undefined.
        const block = (p[focus.dayKey]?.blocks || []).find((b) => b.id === focus.blockId);
        if (!block || block.archivedAt) return;
        if (!block.tags.some((t) => t.id === focus.tagId)) return;
        setSheet({ type: 'detail', blockId: focus.blockId, tagId: focus.tagId });
        onSheetChange?.(true);
      });
      loadHistory().then((sessions) => {
        if (!cancelled) setUsedDays(daysUsedThisWeek(sessions));
      });
      if (!evolutionLocked) {
        // Charges de CHAQUE bloc, séparées (lib/blockLoads.js) : jamais mélangées d'un bloc à l'autre.
        // Une fois : rattache au bloc les charges d'avant (rangées par exercice seulement).
        ensureBlockLoadsBackfilled().then(loadBlockLoads).then((entries) => {
          if (cancelled) return;
          setHistoryIndex(indexSeries(entries));
          setHistoryLoaded(true);
        });
      }
      return () => {
        cancelled = true;
      };
    }, [evolutionLocked])
  );

  const openSheet = (next) => {
    setSheet(next);
    onSheetChange?.(!!next);
  };
  // Nouvel ordre des exercices d'un bloc : montré tout de suite (la fiche ou l'ajout qui suit part du bon ordre),
  // puis écrit.
  const reorderTags = (blockId, ids) => {
    const next = withTagOrder(planningRef.current, dayKey, blockId, ids);
    if (next === planningRef.current) return;
    planningRef.current = next;
    setPlanning(next);
    writePlanning(next);
  };
  // Feuille à rouvrir quand celle du dessus se referme par un RETOUR (retour d'Android, flèche, Enregistrer) :
  // la liste du bloc derrière la fiche d'un exercice ou la bibliothèque, le menu du bloc derrière la question de
  // suppression. Un toucher à côté de la feuille ferme tout, lui.
  const returnRef = useRef(null);
  const returnTo = (target) => (target ? () => { returnRef.current = target; } : undefined);
  const closeSheet = () => {
    const back = returnRef.current;
    returnRef.current = null;
    setSheet(back);
    onSheetChange?.(!!back);
  };
  // Exercice retiré depuis sa fiche : on l'enlève APRÈS la fermeture. Avant, la fiche disparaissait pendant
  // son animation et sa fermeture pouvait ne jamais être signalée.
  const pendingRemoveRef = useRef(null);
  const closeDetailSheet = async () => {
    const gone = pendingRemoveRef.current;
    pendingRemoveRef.current = null;
    if (gone) setPlanning(await removeTag(planningRef.current, gone.dayKey, gone.blockId, gone.tagId));
    closeSheet();
  };
  // Fermeture de la bibliothèque : si un exercice vient d'être choisi, on
  // enchaîne sur sa fiche au lieu de revenir au planning. Les
  // feuilles ne se superposent jamais : la fiche remplace la bibliothèque
  // (onSheetChange reste à vrai, le pager de l'historique reste bloqué).
  const closeLibrarySheet = async () => {
    const pending = pendingDetailRef.current;
    pendingDetailRef.current = null;
    if (!pending) {
      closeSheet();
      return;
    }
    const detail = await pending;
    if (detail) openSheet({ ...detail, back: sheet?.back });
    else closeSheet();
  };
  // Fermeture de la feuille « Étiquettes » : si une étiquette ou « Ajouter » vient d'être touché, on enchaîne
  // sur la fiche de l'exercice ou la bibliothèque, jamais deux feuilles à la fois.
  const closeListSheet = () => {
    const next = afterListRef.current;
    afterListRef.current = null;
    if (next) openSheet(next);
    else closeSheet();
  };
  const closeBlockSheet = async () => {
    const asked = pendingLinkedRef.current;
    if (asked) {
      pendingLinkedRef.current = null;
      openSheet(asked);
      return;
    }
    const pending = pendingLibraryRef.current;
    pendingLibraryRef.current = null;
    if (!pending) {
      closeSheet();
      return;
    }
    const blockId = await pending;
    if (blockId && mountedRef.current) openSheet({ type: 'library', blockId });
    else closeSheet();
  };

  // Supprimer un bloc : s'il a son mix dans « Mes mix », on demande quoi en faire (le remettre dans mes créations,
  // ou tout supprimer) au lieu de le laisser accroché à un bloc qui n'existe plus (retour du 10/12/2026).
  // Depuis la feuille du bloc, la question s'ouvre après sa fermeture (closeBlockSheet) : jamais deux feuilles empilées.
  const deleteBlockNow = async (key, blockId) => {
    setPlanning(await removeBlock(planningRef.current, key, blockId));
    // Le MIX courant du constructeur peut encore porter le lien vers ce bloc : on le coupe, sinon il le recrée.
    await planningMixLink.detachCurrentFromBlock(blockId);
  };
  const requestDeleteBlock = async (blockId, { fromSheet = false } = {}) => {
    const mix = linkedMixOfBlock(library, blockId);
    // Plus de 2 exercices : on demande avant de tout jeter. (Avec un mix lié, la question existe déjà.)
    const block = findBlock(blockId);
    const count = block?.tags?.length ?? 0;
    if (!mix && count <= CONFIRM_DELETE_ABOVE) {
      await deleteBlockNow(dayKey, blockId);
      return;
    }
    const back = fromSheet ? { type: 'block', blockId } : null;
    const ask = mix
      ? { type: 'linkedMix', blockId, dayKey, mixId: mix.id, back }
      : { type: 'confirmBlock', blockId, dayKey, name: block?.name ?? '', count, back };
    if (fromSheet) pendingLinkedRef.current = ask;
    else openSheet(ask);
  };

  const day = getDay(dayKey);
  const dayState = planning[dayKey] ?? { blocks: [], archivedAt: null };
  const archived = !!dayState.archivedAt;

  // Valeur par défaut du champ de note. Le champ n'est pas contrôlé : si
  // `defaultValue` change pendant qu'on retape juste après une sauvegarde auto,
  // React Native peut réécrire le texte natif avec l'ancienne valeur et avaler
  // un caractère. Une fois qu'on a tapé dans le champ d'un jour, on garde donc
  // pour ce jour la valeur du départ (le texte réel est celui du champ) ; la
  // garde est levée au changement de jour, le champ étant alors remonté.
  const noteFrozen = useRef({ dayKey: null, value: '' });
  const noteDefault = noteFrozen.current.dayKey === dayKey ? noteFrozen.current.value : dayState.note;
  useEffect(() => {
    noteFrozen.current = { dayKey: null, value: '' };
  }, [dayKey]);
  const counts = countDay(planning, dayKey);
  const today = todayKey();
  // L'aide « maintiens un bloc pour le lancer en mix » se dit UNE fois en haut de la page (avant : sous chaque bloc).

  const findBlock = (id) => dayState.blocks.find((b) => b.id === id);

  // « Match des blocs » (16/12/2026) : dès que le JOUR affiché a un bloc, une carte sous les blocs ouvre la page qui
  // lit TOUS les blocs de ce jour ensemble, automatiquement (app/block-match.js) : 1 bloc, 2, 3… Aucun jour vide.
  const matchBlocks = useMemo(() => {
    const list = dayBlocks(planning, DAYS, dayKey);
    return canShowMatch(list) ? list : null;
  }, [planning, dayKey]);

  const handleArchiveToggle = async (key) => {
    const isArchivedDay = !!(planning[key] ?? {}).archivedAt;
    if (isArchivedDay) {
      setPlanning(await reopenDay(planning, key));
      return;
    }
    const { planning: next } = await archiveDay(planning, key);
    setPlanning(next);
  };

  // Deux déclencheurs, jamais à chaque frappe (éviter de marteler
  // AsyncStorage) : la perte de focus (sauvegarde immédiate) et une pause de
  // 2 s dans la frappe (sauvegarde auto, le clavier reste ouvert). Chaque vraie
  // sauvegarde joue le contour vert et un petit tap (saveNote). `key={dayKey}`
  // sur le TextInput (plus bas) le remonte à chaque changement de jour, donc son
  // texte affiché reste toujours celui du jour réellement sélectionné sans état
  // local à synchroniser.
  const handleNoteChange = (key, text) => {
    // Dès qu'on tape, la valeur par défaut du champ est figée (voir noteFrozen).
    if (noteFrozen.current.dayKey !== key) noteFrozen.current = { dayKey: key, value: noteDefault };
    notePending.current = { dayKey: key, text };
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(flushNote, NOTE_AUTOSAVE_MS);
  };
  const handleNoteBlur = (key, text) => {
    notePending.current = { dayKey: key, text };
    flushNote();
  };

  return (
    <View style={[styles.page, { width, height }]} onTouchStart={armIdle}>
      {/* Fil conducteur : un bloc du planning devient un MIX, et le MIX reste à
          un tap depuis cette page (components/common/MixPill.js). */}
      <View style={styles.statusBar}>
        <MixPill />
      </View>

      <View style={styles.topBar}>
        <IconButton
          icon="back"
          halo="left"
          haptic={haptic.light}
          onPress={() => goBackSafe(router)}
          accessibilityLabel="Retour"
        />

        <Text style={styles.topTitle}>Mon planning</Text>

        <IconButton
          icon="gear"
          halo="right"
          haptic={haptic.light}
          onPress={() => router.push('/settings')}
          accessibilityLabel="Réglages"
        />
      </View>

      <Animated.View style={rowZoomStyle}>
      <ChipRow
        style={styles.daysRow}
        contentContainerStyle={styles.daysContent}
        activeIndex={DAYS.findIndex((d) => d.key === dayKey)}
      >
        {DAYS.map((d) => {
          const dayBlocks = (planning[d.key] ?? {}).blocks ?? [];
          return (
            <DayChip
              key={d.key}
              day={d}
              isSelected={d.key === dayKey}
              isToday={d.key === today}
              isUsed={usedDays.has(d.key)}
              isArchived={!!(planning[d.key] ?? {}).archivedAt}
              blockCount={dayBlocks.length}
              onPress={() => {
                if (d.key !== dayKey) haptic.selection(); // jour déjà ouvert : pas de vibration pour rien
                setRowZoomed(true);
                setDayKey(d.key);
              }}
              onArchiveToggle={() => handleArchiveToggle(d.key)}
            />
          );
        })}
      </ChipRow>
      </Animated.View>

      <AnimatedSoftScrollView
        ref={bodyRef}
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
        fadingEdgeLength={SOFT_EDGE}
        onScroll={revealScroll.scrollProps.onScroll}
        scrollEventThrottle={16}
        onTouchStart={() => setRowZoomed(false)}
        onLayout={(e) => {
          bodyH.current = e.nativeEvent.layout.height;
          revealScroll.scrollProps.onLayout(e);
        }}
      >
        <ScrollRevealScope scroll={revealScroll}>
        {/* Posée tout en haut du contenu (sans marge haute) : ses cartes mesurent leur place directement dedans. */}
        <View ref={bodyContentRef} collapsable={false}>
          {planningLoaded && (
          <RevealBox index={0}>
          <View style={styles.dayTitleRow}>
            <Text style={styles.dayTitle}>{day.long}</Text>
            {archived && (
              <Svg width={13} height={13} viewBox="0 0 12 12" fill="none">
                <Path
                  d="M3.6 5.2V3.8a2.4 2.4 0 014.8 0v1.4"
                  stroke="rgba(255,255,255,0.4)"
                  strokeWidth={1.3}
                  strokeLinecap="round"
                />
                <Rect x={2.6} y={5.2} width={6.8} height={4.8} rx={1.3} fill="rgba(255,255,255,0.4)" />
              </Svg>
            )}
          </View>
          <Text style={styles.daySummary}>
            {archived
              ? `ARCHIVÉ · ${formatArchiveDate(dayState.archivedAt).toUpperCase()}`
              : `${counts.blocks} ${counts.blocks > 1 ? 'BLOCS' : 'BLOC'} · ${counts.tags} ${
                  counts.tags > 1 ? 'ÉTIQUETTES' : 'ÉTIQUETTE'
                }`}
          </Text>
          {archived && (
            <Text style={styles.archiveHint}>
              Appui long sur le jour pour le rouvrir et le modifier à nouveau.
            </Text>
          )}


          {archived ? (
            !!dayState.note && <Text style={styles.noteReadOnly}>{dayState.note}</Text>
          ) : (
            <SaveFlashRing trigger={noteSaveTick} radius={14} style={styles.noteWrap}>
              <TextInput
                key={dayKey}
                ref={noteRef}
                defaultValue={noteDefault}
                onChangeText={(text) => handleNoteChange(dayKey, text)}
                onEndEditing={(e) => handleNoteBlur(dayKey, e.nativeEvent.text)}
                placeholder="Ajouter une note pour ce jour…"
                placeholderTextColor="rgba(255,255,255,0.30)"
                selectionColor="#FFFFFF"
                multiline
                textAlignVertical="top"
                maxLength={280}
                style={[styles.noteInput, noteMaxH != null && { maxHeight: noteMaxH }]}
              />
            </SaveFlashRing>
          )}

          </RevealBox>
          )}
          {/* Une boîte par carte (plus une seule pour toute la liste) : les blocs du bas se révèlent au fil du doigt. */}
          {planningLoaded &&
          (dayState.blocks.length === 0 ? (
            <RevealBox index={1}>
              <EmptyState icon="blocks" title="Aucun bloc" hint="Ajoute ton premier bloc d'exercices pour ce jour" />
            </RevealBox>
          ) : (
            dayState.blocks.map((block, i) => (
              <RevealBox key={block.id} index={i + 1}>
              <BlockCard
                block={block}
                dayArchived={archived}
                onRename={() => openSheet({ type: 'block', blockId: block.id })}
                onOpenTag={(tagId) => openSheet({ type: 'detail', blockId: block.id, tagId })}
                onOpenTags={() => openSheet({ type: 'tags', blockId: block.id })}
                historyIndex={historyIndex}
                evolutionLocked={evolutionLocked}
                onOpenEvolution={() =>
                  evolutionLocked ? gateDeny(EVOLUTION_GATE) : openSheet({ type: 'evolution', blockId: block.id })
                }
                onDelete={async () => {
                  haptic.warning();
                  await requestDeleteBlock(block.id);
                }}
                adviceByTag={adviceByTag}
                launchLocked={!isPremium}
                onLaunch={async () => {
                  // Le bouton marche aussi sans Premium : il explique au lieu de lancer.
                  if (!isPremium) {
                    haptic.warning();
                    showPremiumToast();
                    return;
                  }
                  const mix = buildMixFromBlock(block, dayKey);
                  if (!mix) return;
                  // `fromPlanning` : mix de passage. Il se lance et s'ouvre dans le constructeur,
                  // mais n'est JAMAIS rangé dans « Mes mix » sans le maintien sur « Enregistrer »
                  // (lib/mixes.js, isTemporaryMix). Sauf si ce bloc a déjà son mix dans la section
                  // « Planning » de Mes mix : c'est alors cette entrée (même nom, même couleur) qui
                  // s'ouvre avec les exercices frais du Planning, et l'enregistrer la met à jour.
                  const entry = library.find((m) => m.planning?.blockId === block.id);
                  await saveCurrentMix(linkToLibraryEntry(mix, entry));
                  router.push('/mix-builder');
                }}
              />
              </RevealBox>
            ))
          ))}
          {planningLoaded && matchBlocks && (
            <RevealBox index={dayState.blocks.length + 1}>
              <BlockMatchCard
                blocks={matchBlocks}
                onPress={() => router.push({ pathname: '/block-match', params: { day: dayKey } })}
              />
            </RevealBox>
          )}
        </View>
        </ScrollRevealScope>
        <Animated.View style={keyboardSpacer} />
      </AnimatedSoftScrollView>

      {/* Le bouton d'abord, les points dessous : même padding bas et même
          rangée de points (12 dp, PageDots) que la barre du bas de
          HistoryPage, pour que les points ne sautent pas en glissant d'une
          page à l'autre (ils étaient au-dessus du bouton, ~60 dp plus haut).
          La vibration vient du handler de chaque bouton (une seule). */}
      <View
        style={[styles.bottom, { paddingBottom: 8 + insets.bottom }]}
        onLayout={(e) => {
          bottomBarH.current = e.nativeEvent.layout.height;
        }}
      >
        {archived ? (
          <Button
            variant="glass"
            size="lg"
            fullWidth
            label={`Voir tous les ${day.long.toLowerCase()}s archivés`}
            onPress={() => {
              haptic.light();
              router.push({ pathname: '/day-archives', params: { day: dayKey } });
            }}
          />
        ) : (
          // Le planning est libre pour tous. À côté de « Nouveau bloc », « Mes
          // mix » lance un mix déjà enregistré sans passer par le constructeur :
          // Premium seulement (couronne + message pour les autres, qui voient
          // ainsi ce qu'ils pourraient faire).
          <View style={styles.bottomRow}>
            {(library.length > 0 || !isPremium) && (
              <Button
                variant="glass"
                size="lg"
                icon={isPremium ? 'play' : 'crown'}
                label="Mes mix"
                accessibilityLabel={
                  isPremium ? 'Lancer un mix enregistré' : 'Lancer un mix enregistré (Premium)'
                }
                onPress={() => {
                  if (!isPremium) {
                    haptic.warning();
                    showPremiumToast();
                    return;
                  }
                  haptic.light();
                  openSheet({ type: 'mixes' });
                }}
              />
            )}
            <Button
              variant="solid"
              size="lg"
              icon="plus"
              label="Nouveau bloc"
              style={styles.newBlockBtn}
              onPress={() => {
                haptic.light();
                openSheet({ type: 'block' });
              }}
            />
          </View>
        )}

        <PageDots count={2} activeIndex={pageIndex} onSelect={onSelectPage} />
      </View>

      {sheet?.type === 'block' && screenH > 0 && (
        <BlockSheet
          screenH={screenH}
          initialName={sheet.blockId ? findBlock(sheet.blockId)?.name ?? '' : ''}
          archived={sheet.blockId ? !!findBlock(sheet.blockId)?.archivedAt : false}
          moveTargets={DAYS.filter((d) => d.key !== dayKey).map((d) => {
            const target = planning[d.key] ?? { blocks: [], archivedAt: null };
            return {
              key: d.key,
              long: d.long,
              count: target.blocks.length,
              archived: !!target.archivedAt,
            };
          })}
          onClose={closeBlockSheet}
          onSubmit={async (name, groups) => {
            if (sheet.blockId) {
              setPlanning(await renameBlock(planningRef.current, dayKey, sheet.blockId, name));
              return;
            }
            const created = (async () => {
              const next = await addBlock(planningRef.current, dayKey, name, groups);
              setPlanning(next);
              const blocks = next[dayKey]?.blocks || [];
              return blocks[blocks.length - 1]?.id ?? null;
            })();
            pendingLibraryRef.current = created;
            await created;
          }}
          onMove={async (toKey) => {
            const current = planningRef.current;
            const next = await moveBlock(current, dayKey, sheet.blockId, toKey);
            if (next === current) return; // refusé (jour archivé, bloc introuvable…)
            setPlanning(next);
            showToast({ text: `Bloc déplacé vers ${getDay(toKey).long}`, dayKey: toKey });
          }}
          onDuplicate={async (name) => {
            setPlanning(await duplicateBlock(planningRef.current, dayKey, sheet.blockId, name));
            showToast({ text: `Bloc « ${name} » créé`, dayKey });
          }}
          onReopen={async () => {
            setPlanning(await reopenBlock(planning, dayKey, sheet.blockId));
          }}
          onDelete={async () => {
            await requestDeleteBlock(sheet.blockId, { fromSheet: true });
          }}
        />
      )}

      {sheet?.type === 'confirmBlock' && screenH > 0 && (
        <ConfirmSheet
          screenH={screenH}
          title="Supprimer ce bloc ?"
          body={`« ${sheet.name} » et ses ${sheet.count} exercices seront retirés du planning.`}
          onConfirm={() => deleteBlockNow(sheet.dayKey, sheet.blockId)}
          onReturn={returnTo(sheet.back)}
          onClose={closeSheet}
        />
      )}

      {sheet?.type === 'linkedMix' && screenH > 0 && (
        <PlanningLinkedMixSheet
          screenH={screenH}
          blockName={findBlock(sheet.blockId)?.name}
          mix={library.find((m) => m.id === sheet.mixId)}
          canKeep={(() => {
            const mix = library.find((m) => m.id === sheet.mixId);
            return mix ? planningMixLink.canKeep(mix) : true;
          })()}
          onKeep={async () => {
            const mix = library.find((m) => m.id === sheet.mixId);
            if (mix) await planningMixLink.keepWithoutPlanning(mix);
            await deleteBlockNow(sheet.dayKey, sheet.blockId);
          }}
          onDeleteAll={async () => {
            const mix = library.find((m) => m.id === sheet.mixId);
            if (mix) await planningMixLink.deleteCompletely(mix);
            await deleteBlockNow(sheet.dayKey, sheet.blockId);
          }}
          onReturn={returnTo(sheet.back)}
          onClose={closeSheet}
        />
      )}

      {sheet?.type === 'mixes' && screenH > 0 && (
        <MixLibrarySheet
          screenH={screenH}
          library={library}
          launchMode
          onClose={closeSheet}
          onLoad={async (id) => {
            const mix = library.find((m) => m.id === id);
            if (!mix?.blocks?.length) return false;
            // Même porte que partout : useMixLauncher applique le quota, puis
            // enchaîne sur le 3-2-1 (le mix devient le MIX courant).
            const started = await launchMix({ ...mix, blocks: mix.blocks.map((b) => ({ ...b })) });
            return started ? undefined : false;
          }}
        />
      )}

      {sheet?.type === 'library' && screenH > 0 && (
        <ExerciseLibrarySheet
          screenH={screenH}
          blockName={findBlock(sheet.blockId)?.name}
          preferredCategory={findBlock(sheet.blockId)?.groups?.[0] ?? null}
          highlightCategories={findBlock(sheet.blockId)?.groups ?? []}
          onClose={closeLibrarySheet}
          onReturn={returnTo(sheet.back)}
          onPick={(picks) => {
            const blockId = sheet.blockId;
            // Un seul exercice : sa fiche s'ouvre. Plusieurs : on revient à ce qui était ouvert avant.
            if (picks.length > 1 && sheet.back) returnRef.current = sheet.back;
            pendingDetailRef.current = (async () => {
              let next = planning;
              for (const exercise of picks) next = await addTag(next, dayKey, blockId, exercise);
              setPlanning(next);
              if (picks.length !== 1) return null;
              const block = (next[dayKey]?.blocks || []).find((b) => b.id === blockId);
              const created = block?.tags?.[block.tags.length - 1];
              return created ? { type: 'detail', blockId, tagId: created.id } : null;
            })();
          }}
        />
      )}

      {sheet?.type === 'tags' && screenH > 0 && !!findBlock(sheet.blockId) && (
        <BlockTagsSheet
          screenH={screenH}
          blockName={findBlock(sheet.blockId).name}
          tags={findBlock(sheet.blockId).tags}
          adviceByTag={adviceByTag}
          readOnly={archived || !!findBlock(sheet.blockId).archivedAt}
          carry={{
            on: carriedState.carried?.blockId === sheet.blockId,
            onPress: () => {
              const block = findBlock(sheet.blockId);
              if (!block) return;
              if (carriedState.carried?.blockId === block.id) {
                haptic.light();
                dropCarried();
                return;
              }
              haptic.success();
              carryBlock({ dayKey, blockId: block.id, name: block.name, count: block.tags.length });
              // Bloc emporté : on file droit vers l'accueil des chronos (demande du 25/12/2026).
              goHomeClean(router);
            },
          }}
          onPickTag={(tagId) => {
            afterListRef.current = { type: 'detail', blockId: sheet.blockId, tagId, back: sheet };
          }}
          onAdd={() => {
            afterListRef.current = { type: 'library', blockId: sheet.blockId, back: sheet };
          }}
          onReorder={(ids) => reorderTags(sheet.blockId, ids)}
          onClose={closeListSheet}
        />
      )}

      {sheet?.type === 'evolution' && screenH > 0 && !!findBlock(sheet.blockId) && (
        <BlockEvolutionSheet
          screenH={screenH}
          blockName={findBlock(sheet.blockId).name}
          rows={curveRows(findBlock(sheet.blockId).tags, historyIndex, sheet.blockId)}
          loaded={historyLoaded}
          onClose={closeSheet}
        />
      )}

      {sheet?.type === 'detail' && screenH > 0 &&
        !!findBlock(sheet.blockId)?.tags.some((t) => t.id === sheet.tagId) && (
        <ExerciseDetailSheet
          screenH={screenH}
          tag={findBlock(sheet.blockId)?.tags.find((t) => t.id === sheet.tagId)}
          blockName={findBlock(sheet.blockId)?.name}
          dayLabel={day.long}
          advice={adviceByTag[sheet.tagId] || null}
          onReturn={returnTo(sheet.back)}
          onClose={closeDetailSheet}
          onSave={async (values) => {
            setPlanning(await updateTag(planning, dayKey, sheet.blockId, sheet.tagId, values));
          }}
          onRemove={() => {
            pendingRemoveRef.current = { dayKey, blockId: sheet.blockId, tagId: sheet.tagId };
          }}
        />
      )}

      {/* Confirmation d'un déplacement de bloc, posée au-dessus de la barre du
          bas ; « Voir » ouvre le jour d'arrivée. */}
      {toast && (
        <View pointerEvents="box-none" style={[styles.toastLayer, { bottom: bottomBarH.current + 4 }]}>
          <MiniToast
            text={toast.text}
            icon={toast.premium ? 'crown' : 'move'}
            actionLabel={toast.premium ? 'Voir Premium' : 'Voir'}
            onAction={() => {
              haptic.selection();
              if (toast.premium) {
                clearTimeout(toastTimer.current);
                setToast(null);
                router.push('/premium');
                return;
              }
              setDayKey(toast.dayKey);
              clearTimeout(toastTimer.current);
              setToast(null);
            }}
          />
        </View>
      )}
    </View>
  );
}

/**
 * Le planning est GRATUIT pour tout le monde (décision du 16/10/2026, qui annule
 * le verrouillage total de la 16.25.0) : on organise sa semaine librement.
 * Premium = LANCER depuis le planning (bouton « Mes mix », maintien 2 s sur un
 * bloc). Tant que le réglage n'est pas lu, une page vide : jamais un éclair de
 * bouton déverrouillé chez quelqu'un qui n'y a pas droit.
 */
// Au-delà de ce nombre d’exercices, supprimer un bloc demande confirmation.
const CONFIRM_DELETE_ABOVE = 2;

export default function PlanningPage(props) {
  const { isPremium, loaded } = usePremium();
  if (!loaded) return <View style={{ width: props.width, height: props.height }} />;
  return <PlanningContent {...props} isPremium={isPremium} />;
}

function BlockCard({
  block,
  dayArchived,
  onRename,
  onOpenTag,
  onOpenTags,
  onOpenEvolution,
  onDelete,
  onLaunch,
  launchLocked = false,
  historyIndex = NO_INDEX,
  evolutionLocked = false,
  adviceByTag = NO_ADVICE,
}) {
  const swipeRef = useRef(null);
  const blockArchived = !!block.archivedAt;
  // Lecture seule si le jour OU le bloc est archivé. Le menu ⋮ reste visible
  // sur un bloc archivé dans un jour vivant : c'est par là qu'on le rouvre.
  const archived = dayArchived || blockArchived;
  // "Activable" (v15.1.0) : au moins une étiquette a un type de chrono réglé,
  // voir isBlockLaunchable() dans lib/planning.js.
  const launchable = !archived && isBlockLaunchable(block);
  // Fiche du bloc (lib/blockCardShape.js, pur) : recalculée seulement quand les étiquettes ou l'historique
  // changent, jamais à chaque rendu de la page. Aucune animation par étiquette.
  const { shown, extra } = useMemo(() => previewTags(block.tags), [block.tags]);
  const accent = useMemo(() => {
    const id = blockAccentCategory(block.tags);
    return id ? getCategory(id) : null;
  }, [block.tags]);
  const evoRaw = useMemo(
    () => (evolutionLocked ? null : blockEvolution(block.tags, historyIndex, block.id)),
    [block.tags, block.id, historyIndex, evolutionLocked]
  );
  const evo = useMemo(() => evolutionText(evoRaw), [evoRaw]);
  const proposal = useMemo(() => (archived ? null : blockAdvice(block.tags, adviceByTag)), [archived, block.tags, adviceByTag]);
  const accentColor = accent ? accent.text : '#FFFFFF';
  const exerciseCount = block.tags.length;
  // Le gros chiffre de gauche (style « Moi » du Profil) : le nombre seul en grand, l'unité en petit à côté.
  const big = useMemo(() => splitUnit(evo.big), [evo.big]);

  // Style « A » (choisi le 11/12/2026 sur la planche de styles) : la mise en forme de la rubrique « Moi » du
  // Profil. Plus de reflet qui passe, plus de maintien de 2 s qui remplit la carte : lancer en MIX est un vrai
  // bouton, en bas de la carte. En haut un petit titre espacé + le nom du bloc en grand, puis le chiffre de la
  // charge en très grand à côté de sa COURBE (à la place des graduations), puis les exercices en lignes.
  const card = (
    <View style={[styles.card, blockArchived && styles.cardArchived]}>
      <SoftFill level={blockArchived ? 1 : 2} />
      <View style={styles.cardHeader}>
        <View style={styles.cardKickerRow}>
          <View style={[styles.cardKickerDot, { backgroundColor: accentColor }]} />
          <Text style={styles.cardKicker} numberOfLines={1}>
            {exerciseCount} {exerciseCount > 1 ? 'EXERCICES' : 'EXERCICE'}
          </Text>
          {blockArchived && (
            <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
              <Path
                d="M3.6 5.2V3.8a2.4 2.4 0 014.8 0v1.4"
                stroke="rgba(255,255,255,0.4)"
                strokeWidth={1.3}
                strokeLinecap="round"
              />
              <Rect x={2.6} y={5.2} width={6.8} height={4.8} rx={1.3} fill="rgba(255,255,255,0.4)" />
            </Svg>
          )}
        </View>
        {!dayArchived && (
          <IconButton
            icon="more"
            variant="ghost"
            size={32}
            iconSize={16}
            hitSlop={10}
            accessibilityLabel="Options du bloc"
            onPress={() => {
              haptic.light();
              onRename();
            }}
            style={styles.blockMenu}
          />
        )}
      </View>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {block.name}
      </Text>

      {/* Évolution : un toucher ouvre la liste des courbes du bloc. Sans cadre (un seul niveau de surface,
          la carte) : le chiffre et la courbe respirent côte à côte comme le niveau du Profil. */}
      <PressTap
        onPress={onOpenEvolution}
        // Aucune vibration : ouvrir une liste n'en demande pas (retour du 11/12/2026). Verrouillée, le refus
        // commun (pop-up Premium) donne sa propre vibration d'alerte.
        tapScale={0.98}
        quietBounce
        accessibilityLabel="Évolution des charges de ce bloc"
        style={styles.evoRow}
      >
        {evolutionLocked ? (
          <View style={styles.evoSide}>
            <View style={styles.evoKickerRow}>
              <Text style={styles.evoKicker}>ÉVOLUTION</Text>
              <AppIcon name="crown" size={12} color="#F0C954" />
            </View>
            <Text style={styles.evoLocked}>Courbe de ta charge, réservée à Premium</Text>
          </View>
        ) : (
          <>
            <Text style={styles.evoBig} numberOfLines={1}>
              {big.value}
              {big.unit ? <Text style={styles.evoUnit}>{` ${big.unit}`}</Text> : null}
            </Text>
            <View style={[styles.evoSide, !evo.curve && styles.evoSideBare]}>
              <Text style={styles.evoKicker} numberOfLines={1}>
                {evo.caption.toUpperCase()}
              </Text>
              {evo.curve ? (
                <MiniCurve points={evoRaw.points} color={accentColor} height={44} fill style={styles.evoCurve} />
              ) : null}
            </View>
          </>
        )}
      </PressTap>

      <PressTap
        onPress={onOpenTags}
        tapScale={0.98}
        quietBounce
        accessibilityLabel={`Étiquettes du bloc ${block.name}, ouvrir la liste`}
        style={styles.tagList}
      >
        {shown.length === 0 ? (
          <Text style={styles.addHint}>{archived ? 'Aucun exercice' : '+ Ajouter un exercice'}</Text>
        ) : (
          shown.map((tag) => {
            const detail = tagDetailText(tag);
            return (
              <View key={tag.id} style={styles.tagRow}>
                <Text style={styles.tagRowLabel} numberOfLines={1}>
                  {tag.label}
                </Text>
                {detail ? (
                  <Text style={styles.tagRowDetail} numberOfLines={1}>
                    {detail}
                  </Text>
                ) : null}
              </View>
            );
          })
        )}
      </PressTap>

      {/* Proposition : le conseil de charge (Premium, lib/loadAdviceShape.js). Rien du tout quand il n'y en a
          pas : une case vide ne sert à rien. Un toucher ouvre la fiche de l'exercice pour monter la charge. */}
      {proposal && (
        <PressTap
          onPress={() => onOpenTag(proposal.tagId)}
          tapScale={0.98}
          quietBounce
          accessibilityLabel="Proposition de charge"
          containerStyle={styles.proposalWrap}
          style={styles.proposal}
        >
          <AppIcon name="bulb" size={18} color="#F0C954" />
          <View style={styles.proposalText}>
            <Text style={styles.proposalKicker}>PROPOSITION</Text>
            <Text style={styles.proposalBody}>
              {adviceText(proposal)}
              {proposal.extra > 0 ? `  (+${proposal.extra} autre${proposal.extra > 1 ? 's' : ''})` : ''}
            </Text>
          </View>
        </PressTap>
      )}

      {(shown.length > 0 || launchable) && (
        <View style={styles.cardFooter}>
          {shown.length > 0 ? (
            <PressTap onPress={onOpenTags} accessibilityLabel="Ouvrir la liste des exercices" style={styles.openLink}>
              <Text style={styles.openLinkText}>
                {extra > 0 ? `+${extra} autre${extra > 1 ? 's' : ''} · ` : ''}Ouvrir ›
              </Text>
            </PressTap>
          ) : (
            <View />
          )}
          {launchable && (
            <Button
              variant="accent"
              color={MIX_COLOR}
              size="nav"
              shine={false}
              icon={launchLocked ? 'crown' : 'play'}
              label="Lancer en MIX"
              haptic={launchLocked ? undefined : haptic.medium}
              onPress={onLaunch}
              accessibilityLabel={launchLocked ? 'Lancer en MIX : Premium' : 'Lancer ce bloc en MIX'}
            />
          )}
        </View>
      )}
    </View>
  );

  if (archived) return <View style={styles.cardSpacing}>{card}</View>;

  return (
    <Swipeable
      ref={swipeRef}
      renderRightActions={() => (
        // Une pastille ronde rouge (bouton rond de l'app), sans le mot « Supprimer » : plus de rectangle plein à
        // bords droits ni de bouton nu, comme dans le constructeur de MIX.
        <View style={styles.deleteAction}>
          <IconButton
            icon={
              <Svg width={20} height={20} viewBox="0 0 18 18" fill="none">
                <Path
                  d="M3 5h12M7 5V3h4v2M5 5l1 10h6l1-10M8 8v5M10 8v5"
                  stroke="#FFFFFF"
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            }
            size={ROUND_SIZE.nav + 4}
            variant="accent"
            color="#FF5454"
            onPress={() => {
              swipeRef.current?.close();
              onDelete();
            }}
            accessibilityLabel="Supprimer ce bloc"
          />
        </View>
      )}
      overshootRight={false}
      friction={2}
      rightThreshold={40}
      containerStyle={styles.swipeContainer}
    >
      {card}
    </Swipeable>
  );
}

// « 14 kg » → { value: '14', unit: 'kg' } ; « +2,5 kg » → { value: '+2,5', unit: 'kg' } ; « — » reste seul.
function splitUnit(text) {
  const m = /^(.*\S)\s+(kg|séries?|exercices?)$/.exec(text || '');
  return m ? { value: m[1], unit: m[2] } : { value: text || '—', unit: '' };
}

function DayChip({
  day,
  isSelected,
  isToday,
  isUsed,
  isArchived,
  blockCount,
  onPress,
  onArchiveToggle,
}) {
  // Le maintien sur un jour ne l'archive plus (décision du 10/12) : il sert
  // seulement à rouvrir un jour déjà archivé.
  const archivable = isArchived;
  const { isPressing, progress, start, cancel } = useLongPress(onArchiveToggle, ARCHIVE_HOLD_MS);

  const w = isSelected ? 54 : 44;
  const h = isSelected ? 68 : 58;
  const radius = Math.min(w, h) / 2 - 4;
  const circumference = 2 * Math.PI * radius;

  const bg = isArchived
    ? 'rgba(255,255,255,0.02)'
    : isSelected
      ? '#FFFFFF'
      : 'rgba(255,255,255,0.05)';
  const border = isArchived
    ? 'rgba(255,255,255,0.06)'
    : isSelected
      ? '#FFFFFF'
      : 'rgba(255,255,255,0.09)';
  const labelColor = isArchived
    ? 'rgba(255,255,255,0.30)'
    : isSelected
      ? '#0A0A0A'
      : 'rgba(255,255,255,0.55)';

  const dotColor = isToday ? '#FF5454' : isUsed ? '#FFC933' : null;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={archivable ? start : undefined}
      onPressOut={archivable ? cancel : undefined}
      style={[
        styles.dayChip,
        { width: w, height: h, backgroundColor: bg, borderColor: border },
      ]}
    >
      <Text style={[styles.dayChipLabel, { color: labelColor }]}>{day.short}</Text>

      {isSelected && !isArchived && blockCount > 0 && (
        <Text style={styles.dayChipCount}>
          {blockCount} {blockCount > 1 ? 'BLOCS' : 'BLOC'}
        </Text>
      )}

      {!!dotColor && !isArchived && (
        <View style={[styles.dayDot, { backgroundColor: dotColor }]} />
      )}

      {isArchived && (
        <View style={styles.lockBadge}>
          <Svg width={9} height={9} viewBox="0 0 12 12" fill="none">
            <Path
              d="M3.6 5.2V3.8a2.4 2.4 0 014.8 0v1.4"
              stroke="#0A0A0A"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
            <Rect x={2.6} y={5.2} width={6.8} height={4.8} rx={1.3} fill="#0A0A0A" />
          </Svg>
        </View>
      )}

      {isPressing && (
        <Svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Circle
            cx={w / 2}
            cy={h / 2}
            r={radius}
            stroke="rgba(255,255,255,0.14)"
            strokeWidth={2.5}
            fill="none"
          />
          <Circle
            cx={w / 2}
            cy={h / 2}
            r={radius}
            stroke={isSelected ? '#0A0A0A' : '#FFFFFF'}
            strokeWidth={2.5}
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={circumference - progress * circumference}
            strokeLinecap="round"
            transform={`rotate(-90 ${w / 2} ${h / 2})`}
          />
        </Svg>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Pas de `flex: 1` : dans une FlatList horizontale le conteneur est en
  // flexDirection row, donc flex:1 écraserait la largeur (flexBasis 0) et
  // laisserait la hauteur se faire dicter par le contenu — ce qui écrasait
  // aussi les feuilles, positionnées en absoluteFill de cette page.
  page: {},

  statusBar: {
    paddingHorizontal: 24,
    paddingTop: 4,
    alignItems: 'center',
  },
  statusText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 4,
    color: 'rgba(255,255,255,0.55)',
  },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
  },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },

  daysRow: {
    flexGrow: 0,
    marginBottom: 20,
  },
  daysContent: {
    paddingHorizontal: 24,
    gap: 7,
    alignItems: 'center',
  },
  dayChip: {
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayChipLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
    letterSpacing: 1.5,
  },
  dayChipCount: {
    fontFamily: fonts.monoBold,
    fontSize: 8.5,
    color: 'rgba(10,10,10,0.75)',
    marginTop: 4,
  },
  dayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 5,
  },
  lockBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  body: { flex: 1 },
  bodyContent: {
    paddingHorizontal: 24,
    paddingBottom: SPACE.xl,
  },

  dayTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  dayTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  daySummary: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.40)',
    marginTop: SPACE.xs,
    marginBottom: SPACE.xl,
  },
  archiveHint: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.50)',
    marginTop: -SPACE.md,
    marginBottom: SPACE.xl,
  },
  // Champ de note : fond doux sans contour (même champ que « Nouveau mix », la note d'un bloc et le nom d'un bloc).
  noteInput: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    boxShadow: SURFACE_HIGHLIGHT,
    borderRadius: 16,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.lg,
    minHeight: 56,
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  // Le marginBottom vit ici plutôt que sur noteInput : SaveFlashRing mesure
  // son enfant direct par onLayout, une marge externe sur le TextInput lui-
  // même fausserait la boîte mesurée.
  noteWrap: {
    marginBottom: SPACE.xl,
  },
  noteReadOnly: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.55)',
    backgroundColor: 'rgba(255,255,255,0.04)',
    boxShadow: SURFACE_HIGHLIGHT,
    borderRadius: 16,
    padding: SPACE.lg,
    marginBottom: SPACE.xl,
  },

  // Carte d'un bloc : verre doux (SoftFill posé dedans), sans contour, 24 de marge, 16 entre deux cartes.
  card: {
    borderRadius: 24,
    padding: SPACE.xl,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  cardSpacing: {
    marginBottom: SPACE.lg,
  },
  swipeContainer: {
    marginBottom: SPACE.lg,
    borderRadius: 24,
    overflow: 'hidden',
  },
  // Zone qui se découvre au glissé : seulement la pastille ronde, centrée sur la carte (plus de rectangle rouge).
  deleteAction: {
    width: 76,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  // Carte d'un bloc, style « A » (11/12/2026) : la mise en forme de la rubrique « Moi » du Profil. Petit titre
  // espacé, nom en grand, gros chiffre + courbe côte à côte, exercices en lignes, bouton « Lancer en MIX » en bas.
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardArchived: {
    opacity: 0.7,
  },
  cardKickerRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginRight: SPACE.md,
  },
  cardKickerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cardKicker: {
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.60)',
  },
  cardTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: '#FFFFFF',
    marginTop: SPACE.xs,
  },
  // Menu ⋮ : bouton rond de 32 dp, mais qui n'occupe dans la mise en page
  // que les 16 × 16 dp de l'ancienne icône (marges négatives de 8 dp de
  // chaque côté) : l'en-tête de la carte garde sa hauteur, le titre sa
  // largeur, et le glyphe reste à la même place.
  blockMenu: {
    margin: -8,
  },
  // Évolution : le chiffre à gauche, la courbe à droite, sans cadre (comme le niveau du Profil).
  evoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    marginTop: SPACE.lg,
  },
  // Chiffre vedette : la police des chiffres (×1,18 pour la hauteur de ligne, piège n°15).
  evoBig: {
    fontFamily: fonts.display,
    fontSize: 72,
    lineHeight: 85,
    color: '#FFFFFF',
    flexShrink: 0,
  },
  evoUnit: {
    fontSize: 28,
    color: 'rgba(255,255,255,0.55)',
  },
  evoSide: {
    flex: 1,
    minWidth: 0,
  },
  // Sans courbe : la légende se pose sur la ligne de base du gros chiffre (au niveau de l'unité), avec de
  // l'air avant elle, au lieu de flotter plus haut et de coller le mot « séries ».
  evoSideBare: {
    alignSelf: 'flex-end',
    paddingLeft: SPACE.md,
    paddingBottom: 14,
  },
  evoKickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  evoKicker: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.60)',
  },
  evoCurve: {
    marginTop: SPACE.sm,
  },
  evoLocked: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.70)',
    marginTop: SPACE.xs,
  },
  // Exercices : lignes pleine largeur séparées par un trait fin, le réglage à droite. Pas de cadre.
  tagList: {
    marginTop: SPACE.lg,
  },
  tagRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  tagRowLabel: {
    flex: 1,
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  tagRowDetail: {
    fontFamily: fonts.monoRegular,
    fontSize: 13,
    color: 'rgba(255,255,255,0.60)',
  },
  // Bas de carte : « +N autres · Ouvrir › » à gauche, « Lancer en MIX » à droite.
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
    marginTop: SPACE.sm,
  },
  openLink: {
    minHeight: 44,
    justifyContent: 'center',
  },
  openLinkText: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: 'rgba(255,255,255,0.60)',
  },
  addHint: {
    fontFamily: fonts.sansSemibold,
    fontSize: 15,
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center',
    marginVertical: SPACE.lg,
  },
  // Proposition (conseil de charge) : un bandeau calme sous la colonne, 16 plus bas.
  proposalWrap: {
    marginTop: SPACE.lg,
  },
  proposal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    borderRadius: 18,
    padding: SPACE.md,
    backgroundColor: 'rgba(255,255,255,0.06)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  proposalText: {
    flex: 1,
  },
  proposalKicker: {
    fontFamily: fonts.monoBold,
    fontSize: 10,
    letterSpacing: 1.5,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: 2,
  },
  proposalBody: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#FFFFFF',
  },


  // paddingBottom (8 + inset bas, posé en ligne) identique à celui de
  // HistoryPage : les points tombent pile au même endroit sur les deux pages.
  // 10 dp entre le bouton et la rangée de points.
  bottom: {
    paddingHorizontal: 24,
    paddingTop: SPACE.md,
    paddingBottom: 8,
    gap: SPACE.md,
  },
  bottomRow: {
    flexDirection: 'row',
    gap: SPACE.md,
  },
  newBlockBtn: {
    flex: 1,
  },

  // Calque du message « Bloc déplacé » : MiniToast se pose en bas de son
  // parent ; `bottom` (posé en ligne) le remonte au-dessus de la barre du bas.
  toastLayer: {
    position: 'absolute',
    left: 20,
    right: 20,
    top: 0,
  },
});
