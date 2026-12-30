import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  TextInput,
  Keyboard,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Swipeable } from 'react-native-gesture-handler';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import DraggableFlatList, {
  ScaleDecorator,
} from 'react-native-draggable-flatlist';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withSequence,
} from 'react-native-reanimated';

import GradientBackground from '../components/common/GradientBackground';
import MixBuilderSkeleton from '../components/screens/MixBuilderSkeleton';
import { SkeletonLayer } from '../components/common/Skeleton';
import WipeReveal from '../components/common/WipeReveal';
import { useScreenReady } from '../hooks/useScreenReady';
import BottomSheet from '../components/common/BottomSheet';
import WheelPicker from '../components/common/WheelPicker';
import PressTap from '../components/common/PressTap';
import Button from '../components/common/Button';
import Chip from '../components/common/Chip';
import IconButton from '../components/common/IconButton';
import ActionLinkRow from '../components/common/ActionLinkRow';
import Segmented from '../components/common/Segmented';
import { SoftFill } from '../components/common/SoftSurface';
import BlockRoleIcon from '../components/common/BlockRoleIcon';
import AppIcon from '../components/common/AppIcon';
import MixShareSheet, { publishErrorText } from '../components/common/MixShareSheet';
import MixPublicSheet from '../components/common/MixPublicSheet';
import MixLibrarySheet from '../components/common/MixLibrarySheet';
import UnsavedChangesSheet from '../components/common/UnsavedChangesSheet';
import ConfirmSheet from '../components/common/ConfirmSheet';
import MiniToast from '../components/common/MiniToast';
import SaveFlashRing from '../components/common/SaveFlashRing';
import MixMetaSheet from '../components/common/MixMetaSheet';
import DurationKeypad from '../components/common/DurationKeypad';
import NumberKeypad from '../components/common/NumberKeypad';
import {
  BLOCK_TYPES,
  blockDisplayName,
  countAutoRestGaps,
  insertAutoRests,
  getBlockType,
  blockTypePatch,
  SWITCHABLE_BLOCK_TYPES,
  getBlockDuration,
  getMixTotalDuration,
  hasEstimatedDuration,
  formatBlockSubtitle,
  makeBlock,
  MAX_BLOCK_NOTE_LENGTH,
  getRangesForType,
} from '../lib/mix-blocks';
import { makeDefaultMix, shouldStashMix, mixSignature } from '../lib/mixes';
import { findLibraryMatch, generateMixUid, withFreshUid } from '../lib/mixIdentity';
import { loadProfile } from '../lib/profile';
import { getPreviewMix } from '../lib/previewMix';
import { updatePublishedMix, fetchPublishedById } from '../lib/publicMixes';
import { samePublishedContent } from '../lib/publicMixShape';
import { sanitizeImportedPayload } from '../lib/mixShare';
import { privateCopyName, restoreFromPublication } from '../lib/publishedFork';
import PublishedSaveSheet from '../components/common/PublishedSaveSheet';
import { DISCIPLINES } from '../lib/disciplines';
import { formatSpan } from '../lib/formatters';
import { DAYS, loadPlanning, formatBlockAsText } from '../lib/planning';
import { BLOCK_ROLES, getBlockRole, resolveBlockRole } from '../lib/blockRoles';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import { SURFACE_END, SURFACE_HIGHLIGHT, SURFACE_START, softSurface } from '../lib/softSurface';
import { easeImpact, springBouncy, springEnergetic } from '../lib/animations';
import {
  BOTTOM_GAP,
  BUTTON_FONT,
  BUTTON_HEIGHT,
  NARROW_SCREEN,
  ROUND_SIZE,
  TAP_SCALE,
  buttonRecipe,
} from '../lib/buttonTokens';
import { useTallSheet } from '../lib/responsive';
import { useTimers } from '../contexts/TimersContext';
import { useHaptic } from '../hooks/useHaptic';
import { useHoldProgress } from '../hooks/useHoldProgress';
import { useMixLauncher } from '../hooks/useMixLauncher';
import MixTutorialSheet from '../components/screens/MixTutorialSheet';
import { loadMixTutorialSeen, markMixTutorialSeen, shouldShowMixTutorial } from '../lib/mixTutorial';
import { usePremium } from '../hooks/usePremium';
import { usePremiumGate } from '../hooks/usePremiumGate';
import { isDownloaded } from '../lib/libraryLimits';
import { isPlanningLinkDead, syncMixToPlanning } from '../lib/planningLink';
import { unlinkFromPlanning } from '../lib/planningMix';
import { MIX_EDIT_GATE } from '../lib/premiumFeatures';
import { useAuth } from '../contexts/AuthContext';
import { SOFT_EDGE, SOFT_EDGE_ROOM } from '../lib/softEdge';
import { useSoftEdges } from '../components/common/SoftScroll';
import { SPACE } from '../lib/spacing';

const ACCENT = '#9575FF';
// Un appui sur « Enregistrer » = enregistrement direct (ou mise à jour
// silencieuse) avec un retour éphémère. Maintenir 0,8 s = feuille « Couleur et
// note », qui enregistre ensuite (dans Mes mix ou comme ton MIX). La barre qui
// se remplit montre où on en est : le bouton ne paraît pas figé. Court exprès
// (retour du 17/11 : 1,5 s paraissait interminable) : la feuille ne détruit rien.
const SAVE_HOLD_MS = 800;

function MixBuilder() {
  const router = useRouter();
  const haptic = useHaptic();
  const { height: screenH } = useWindowDimensions();
  const {
    currentMix,
    library,
    saveCurrentMix,
    saveAsLibraryEntry,
    receiveMix,
    loadFromLibrary,
    removeFromLibrary,
    markPublished,
  } = useTimers();
  const insets = useSafeAreaInsets();

  const [draft, setDraft] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editingBlockId, setEditingBlockId] = useState(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareMix, setShareMix] = useState(null);
  // La publication liée au brouillon (publishedLink) ne vaut que pour LE
  // brouillon : partager un autre mix depuis « Mes mix » ne doit jamais mettre
  // à jour la publication du mix qu'on est en train de modifier.
  const [shareIsDraft, setShareIsDraft] = useState(false);
  // 'publish' = la feuille s'ouvre sur « Publier dans le fil public » (rangée du
  // bas de la liste) ; null = ouverture habituelle (icône Partager).
  const [shareFocus, setShareFocus] = useState(null);
  const [feedOpen, setFeedOpen] = useState(false);
  // Feuille « Couleur et note » (maintien de « Enregistrer », ou pastille du haut).
  const [metaOpen, setMetaOpen] = useState(false);
  // Retour visuel de « Enregistrer » : null | 'saved' | 'added'.
  const [saveStatus, setSaveStatus] = useState(null);
  const [saveTick, setSaveTick] = useState(0);
  const [toast, setToast] = useState(null);
  const [barH, setBarH] = useState(150);
  // Avertissement « modifications non sauvegardées » : { action } (remplacer le
  // brouillon par un autre mix) ou { leaving: true } (quitter le constructeur).
  const [unsaved, setUnsaved] = useState(null);
  // Nom déjà pris par un autre mix : { clash, meta } tant qu'on attend la réponse.
  const [overwriteAsk, setOverwriteAsk] = useState(null);
  // Mix publié modifié qu'on enregistre : { link, item, meta, after } tant qu'on
  // attend le choix « mettre à jour le fil » / « garder pour moi ».
  const [publishedAsk, setPublishedAsk] = useState(null);
  const toastTimer = useRef(null);
  const saveStatusTimer = useRef(null);
  const resetUndoRef = useRef(null);
  // Dernier brouillon rendu : lu par « Annuler » (undoReset), dont la copie du
  // brouillon est figée au moment du « Tout vider ».
  const draftLatestRef = useRef(null);
  const launchMix = useMixLauncher();
  const { user } = useAuth();
  const params = useLocalSearchParams();
  // Publication en cours de modification (v16.3.0) : ouverte depuis « Modifier »
  // sur un de MES mix publiés (Mes publications, ou ma carte dans le fil). Tant
  // qu'elle est liée, un bandeau propose d'envoyer les corrections au fil, et
  // la feuille de partage retrouve la publication par son id — renommer le mix
  // ne crée donc pas un doublon qu'on ne pourrait plus retirer.
  const [publishedLink, setPublishedLink] = useState(() =>
    params.publishedId
      ? {
          id: String(params.publishedId),
          category: params.publishedCategory ? String(params.publishedCategory) : null,
        }
      : null
  );
  const [pubState, setPubState] = useState({ phase: 'idle', text: null }); // idle | busy | ok | err
  // Aperçu (« Tester » sur un mix publié) : on voit ce qu'on va lancer, sans
  // rien pouvoir modifier ni réordonner. Maintenir Enregistrer l'ajoute à Mes
  // mix, et il devient alors modifiable comme les autres.
  // Un mix qui ne m'appartient pas (venu du fil public, pas encore enregistré) :
  // lecture seule — on peut le lancer ou l'enregistrer, rien d'autre (ni
  // modifier, ni partager, ni publier). Il l'est aussi quand l'écran s'ouvre sur
  // un MIX courant resté en aperçu après un lancement (`isPreview`) : sans ça,
  // « Modifier » l'ouvrait comme si c'était le mien, partage compris.
  // Il m'appartient dès qu'il est enregistré dans Mes mix.
  const [preview, setPreview] = useState(() => params.preview === '1' || !!currentMix?.isPreview);
  // Mix TÉLÉCHARGÉ (fil public, lien d'ami) déjà dans Mes mix : en gratuit il se
  // lance mais reste en LECTURE SEULE — ni blocs, ni nom, ni couleur, ni copie
  // pour le modifier (porte Premium `mix.editDownloaded`, lib/premiumFeatures.js).
  // Pour modifier : passer Pro, ou refaire le mix dans ses propres créations.
  // Un Premium n'y voit rien de spécial.
  const { locked: gateLocked, deny: denyGate, isPremium: userIsPremium } = usePremiumGate();
  const lockedMix = !preview && !!draft && gateLocked(MIX_EDIT_GATE) && isDownloaded(draft);
  const readOnly = preview || lockedMix;
  const denyEdit = () => denyGate(MIX_EDIT_GATE);
  // Verrou anti double-tap : le lancement est asynchrone (écriture du MIX
  // courant avant de partir), un second appui ne doit pas consommer deux
  // places du quota.
  const launchingRef = useRef(false);

  // Lignes de la liste : callbacks STABLES + ligne mémoïsée (BlockRow). Avant, un
  // `renderItem` recréé à chaque rendu du constructeur faisait refaire TOUTES les
  // lignes montées (30 blocs = ~30 × 25 éléments, dont Swipeable, 2 SVG et des
  // valeurs Reanimated) à chaque cran de roue d'un bloc, à chaque lettre tapée et
  // à chaque fin de glissé. Maintenant seule la ligne dont le bloc a changé se
  // refait (les autres gardent le même objet bloc). Les numéros de lignes sont
  // rafraîchis par `extraData` (voir blocksOrderSig) quand l'ORDRE change.
  const removeBlockRef = useRef(null);
  const handleEditRow = useCallback((id) => setEditingBlockId(id), []);
  const handleDeleteRow = useCallback((id) => removeBlockRef.current?.(id), []);
  const renderBlockRow = useCallback(
    ({ item, drag, isActive, getIndex }) => (
      <BlockRow
        block={item}
        index={getIndex() ?? 0}
        drag={drag}
        isActive={isActive}
        readOnly={readOnly}
        onEdit={handleEditRow}
        onDelete={handleDeleteRow}
      />
    ),
    [readOnly, handleEditRow, handleDeleteRow]
  );

  useEffect(
    () => () => {
      clearTimeout(toastTimer.current);
      clearTimeout(saveStatusTimer.current);
    },
    []
  );

  // Empreinte du CONTENU (nom + blocs) : ne bouge pas quand seul un lien de
  // publication change.
  const draftSig = draft ? mixSignature(draft) : '';

  // Une modification du brouillon (ou de sa catégorie) après une mise à jour
  // réussie (ou ratée) : le bandeau redevient « à envoyer ».
  useEffect(() => {
    setPubState((p) => (p.phase === 'ok' || p.phase === 'err' ? { phase: 'idle', text: null } : p));
  }, [draftSig, publishedLink?.category]);

  useEffect(() => {
    if (draft) return;
    const pv = params.preview === '1' ? getPreviewMix() : null;
    if (pv) {
      setDraft({ ...pv, blocks: pv.blocks.map((b) => ({ ...b })) });
    } else if (currentMix) {
      setDraft({ ...currentMix, blocks: currentMix.blocks.map((b) => ({ ...b })) });
    } else {
      setDraft(makeDefaultMix());
    }
  }, [currentMix]);

  // Le constructeur (liste déplaçable, feuilles) est lourd à monter : un
  // squelette respire sur le fil d'interface pendant ce temps, au lieu de
  // laisser l'écran vide et figé (hooks/useScreenReady.js).
  const { ready, skeletonGone, wipe } = useScreenReady({ dataReady: !!draft });

  // Tutoriel du MIX (lib/mixTutorial.js) : s'ouvre une seule fois à la première
  // arrivée ici, ou à la demande (Paramètres › Tutoriel, paramètre `tutorial=1`).
  const [tutorialOpen, setTutorialOpen] = useState(false);
  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    let timer = null;
    loadMixTutorialSeen().then((seen) => {
      if (cancelled || !shouldShowMixTutorial({ seen, forced: params.tutorial === '1' })) return;
      timer = setTimeout(() => {
        if (!cancelled) setTutorialOpen(true);
      }, 700);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [ready, params.tutorial]);
  const closeTutorial = useCallback(() => {
    setTutorialOpen(false);
    markMixTutorialSeen();
  }, []);

  // Bords doux de la liste des blocs : ils suivent le défilement (components/common/SoftScroll.js).
  // Un hook : il doit rester AVANT le `return` du squelette (sinon plantage à l'ouverture).
  const softList = useSoftEdges(SOFT_EDGE);

  if (!draft) {
    return (
      <GradientBackground colors={[ACCENT, '#0A0A0A', '#000000']} ambient textMode="light">
        {/* Même arbre que l'écran réel (un emplacement vide puis le calque du squelette) : le
            squelette n'est pas démonté ni remonté quand le brouillon arrive, son reflet ne
            repart pas de zéro (c'était une saccade au démarrage du constructeur). */}
        {null}
        <SkeletonLayer wipe={wipe} style={StyleSheet.absoluteFill}>
          <MixBuilderSkeleton />
        </SkeletonLayer>
      </GradientBackground>
    );
  }

  draftLatestRef.current = draft;

  // Ordre des blocs (ids) : ne change qu'à l'ajout, la suppression ou le
  // déplacement d'un bloc — PAS quand on règle un bloc. Passé en `extraData` à la
  // liste, il met à jour les numéros de lignes sans refaire les lignes inchangées.
  const blocksOrderSig = draft.blocks.map((b) => b.id).join('|');

  const totalSec = getMixTotalDuration(draft.blocks);
  const totalIsEstimate = hasEstimatedDuration(draft.blocks);
  const totalMin = Math.floor(totalSec / 60);
  const totalRest = totalSec % 60;

  const updateName = (v) => setDraft((d) => ({ ...d, name: v }));

  // Copie sans le drapeau « aperçu » : tout ce qui est enregistré devient un vrai mix.
  // Il perd aussi la marque « vient du Planning » (`fromPlanning`) : une copie faite pour
  // entrer dans Mes mix est un vrai mix. Pour rester de passage (simple appui sur Enregistrer,
  // Lancer), on la remet avec keepTemp.
  const cloneMix = (m) => {
    const { isPreview: _p, fromPlanning: _f, ...rest } = m;
    return { ...rest, blocks: m.blocks.map((b) => ({ ...b })) };
  };
  // Un mix fabriqué depuis le Planning reste « de passage » (jamais rangé dans Mes mix tout seul,
  // voir isTemporaryMix dans lib/mixes.js) quand on l'enregistre d'un simple appui ou qu'on le
  // lance : seul le maintien sur « Enregistrer » l'y ajoute.
  const keepTemp = (copy, src) => (src?.fromPlanning ? { ...copy, fromPlanning: true } : copy);

  // Le brouillon est une copie : une publication faite depuis la feuille de
  // partage n'y apparaît pas toute seule. On relit donc le lien de publication
  // là où il est tenu à jour (Mes mix, MIX courant).
  const withLatestPublishedId = (m) => {
    const lib = library.find((x) => x.id === m.id);
    const cur = currentMix?.id === m.id ? currentMix : null;
    const pid = lib?.publishedId ?? cur?.publishedId ?? m.publishedId;
    return pid ? { ...m, publishedId: pid } : m;
  };

  const inLibrary = library.some((m) => m.id === draft.id);
  // Le brouillon a-t-il changé depuis qu'il a été chargé ou enregistré ? Le MIX
  // courant est la référence : il est écrit à chaque chargement et à chaque
  // enregistrement.
  const dirty = !!currentMix && draftSig !== mixSignature(currentMix);
  // En aperçu, le brouillon n'est pas « modifié » : rien n'est à perdre.
  const hasUnsavedWork = dirty && !readOnly && draft.blocks.length > 0;

  // ---- Petits messages et retour visuel ----

  const showToast = (t, ms = 3200) => {
    clearTimeout(toastTimer.current);
    setToast({ ...t, id: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), ms);
  };

  const dismissUndo = () => {
    if (!resetUndoRef.current) return;
    resetUndoRef.current = null;
    clearTimeout(toastTimer.current);
    setToast(null);
  };

  const flashSaved = (status, text, ms) => {
    setSaveStatus(status);
    setSaveTick((t) => t + 1);
    showToast({ text, icon: 'check' }, ms);
    clearTimeout(saveStatusTimer.current);
    saveStatusTimer.current = setTimeout(() => setSaveStatus(null), 2000);
  };

  // ---- Blocs ----

  const addBlock = (typeId) => {
    const block = makeBlock(typeId);
    if (!block) return;
    haptic.light();
    dismissUndo();
    // Pas de rôle figé à la création : il suit le nom du bloc (resolveBlockRole)
    // tant que l'utilisateur n'a pas touché une pastille.
    // La feuille se referme elle-même (animation), puis onClose remet addOpen à false.
    setDraft((d) => ({ ...d, blocks: [...d.blocks, block] }));
  };

  // « Repos auto » (menu des blocs) : un repos d'une minute entre tous les blocs
  // voisins qui n'en ont pas, modifiables ensuite un par un.
  const handleAutoRest = () => {
    const added = countAutoRestGaps(draft.blocks);
    if (added === 0) return;
    haptic.medium();
    dismissUndo();
    setDraft((d) => ({ ...d, blocks: insertAutoRests(d.blocks) }));
    showToast({ text: added > 1 ? `${added} repos ajoutés entre les blocs` : '1 repos ajouté entre les blocs', icon: 'check' });
  };

  const removeBlock = (id) => {
    haptic.warning();
    setDraft((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id) }));
  };
  removeBlockRef.current = removeBlock;

  const updateBlock = (id, patch) => {
    setDraft((d) => ({
      ...d,
      blocks: d.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  };

  const handleDragEnd = ({ data }) => {
    haptic.selection();
    setDraft((d) => ({ ...d, blocks: data }));
  };

  // Tout vider en un appui (plus de suppression bloc par bloc). Les blocs ET le
  // nom du brouillon partent (retour utilisateur 06/10/2026 : un builder vidé
  // qui garde son ancien nom, c'est à moitié vidé) ; « Mes mix » et les
  // publications ne bougent pas. Un « Annuler » de quelques secondes rattrape
  // une erreur de doigt.
  //
  // Un builder vidé est un NOUVEAU mix : identifiant et clé unique neufs, plus de
  // lien avec la publication, de couleur ni de note. Avant, il gardait l'identité
  // du mix qu'on venait de modifier (chargé depuis « Mes mix ») : renommer et
  // reconstruire dessus, puis enregistrer, ÉCRASAIT l'ancien mix au lieu d'en
  // créer un autre (bug signalé le 15/10/2026).
  const undoReset = () => {
    const saved = resetUndoRef.current;
    if (!saved) return;
    resetUndoRef.current = null;
    haptic.light();
    clearTimeout(toastTimer.current);
    setToast(null);
    // On ne restaure que si le brouillon est resté vide : un nom ou un bloc
    // saisi entre-temps ne doit jamais être écrasé. Lu dans la ref : cette
    // fonction a été créée au moment du « Tout vider », sa copie du brouillon
    // est celle d'avant.
    const cur = draftLatestRef.current;
    if (cur && cur.blocks.length === 0 && !(cur.name || '').trim()) {
      setDraft(saved.draft);
      setPublishedLink(saved.link);
    }
  };

  const handleReset = () => {
    if (draft.blocks.length === 0) return;
    haptic.warning();
    resetUndoRef.current = { draft, link: publishedLink };
    setDraft({ id: `mix_${Date.now()}`, uid: generateMixUid(), name: '', blocks: [] });
    setPublishedLink(null);
    showToast({ text: 'Builder vidé', icon: 'reset', actionLabel: 'Annuler', onAction: undoReset }, 6000);
  };

  // ---- Enregistrer ----

  // Deux mix de Mes mix ne peuvent pas porter le même nom (hors le mix lui-même).
  const nameTaken = () => {
    const name = (draft.name || '').trim().toLowerCase();
    return !!name && library.some((m) => m.id !== draft.id && (m.name || '').trim().toLowerCase() === name);
  };
  // Refus : le bouton lui-même passe au rouge (« Nom déjà pris ») pendant 2,5 s.
  // Un simple petit message en bas passait inaperçu : le bouton se remplissait,
  // vibrait, et on croyait que ça avait enregistré.
  const refuseTakenName = () => {
    haptic.error();
    setSaveStatus('refused');
    setSaveTick((t) => t + 1);
    showToast({ text: 'Ce nom existe déjà : change le nom du mix pour l\'enregistrer.', icon: 'close' }, 4200);
    clearTimeout(saveStatusTimer.current);
    saveStatusTimer.current = setTimeout(() => setSaveStatus(null), 2500);
  };

  // Un mix NEUF (jamais enregistré dans Mes mix, ex. après « Tout vider ») qui
  // reprend le nom d'un mix existant : dans Mes mix, ou le MIX courant de
  // l'accueil (qu'un enregistrement remplacerait). Modifier un mix choisi dans
  // Mes mix ne passe jamais ici : il se met à jour normalement.
  const findNameClash = () => {
    const name = (draft.name || '').trim().toLowerCase();
    if (!name) return null;
    const same = (m) => m && m.id !== draft.id && (m.name || '').trim().toLowerCase() === name;
    const entry = library.find(same);
    if (entry) return { kind: 'library', entry };
    if (same(currentMix)) return { kind: 'current', entry: currentMix };
    return null;
  };

  const askOverwrite = (clash, meta) => {
    haptic.warning();
    setOverwriteAsk({ clash, meta: meta && typeof meta === 'object' && !meta.nativeEvent ? meta : null });
  };

  // « Écraser » confirmé : le mix existant est remplacé par ce brouillon (même
  // identité, donc pas de doublon). Pour le MIX courant seul, l'enregistrement
  // normal le remplace.
  const confirmOverwrite = async () => {
    const ask = overwriteAsk;
    setOverwriteAsk(null);
    if (!ask) return;
    if (ask.clash.kind === 'current') return handleSave(ask.meta, true);
    const target = ask.clash.entry;
    const source = { ...draft, ...(ask.meta || {}), id: target.id, uid: target.uid || draft.uid };
    setDraft(source);
    haptic.success();
    const mix = withLatestPublishedId(cloneMix(source));
    await saveCurrentMix(mix);
    await saveAsLibraryEntry({ ...mix, name: mix.name.trim() });
    flashSaved('saved', 'Enregistré · l\'ancien mix a été remplacé');
  };

  // Le brouillon devient le MIX courant ; s'il est déjà dans « Mes mix », son
  // entrée est mise à jour au passage (sinon la version enregistrée là-bas
  // restait l'ancienne).
  // Rend `false` si le téléphone n'a pas pu écrire le MIX courant.
  // Mix venu du Planning (`planning`) : à chaque enregistrement le bloc du Planning est remis à
  // jour d'après les exercices du mix (ajoutés, retirés, réordonnés, réglés : lib/planningLink.js).
  // Rend le mix dont les blocs portent leur lien (`planRef`) vers les étiquettes du Planning ; le
  // brouillon reçoit les mêmes liens, sinon le prochain enregistrement créerait des doublons.
  const syncPlanning = async (source) => {
    if (!source?.planning) return source;
    const res = await syncMixToPlanning(source);
    if (!res) {
      // Bloc supprimé depuis : le lien tombe (brouillon compris), le mix ne se ré-accroche pas à un bloc fantôme.
      if (await isPlanningLinkDead(source)) {
        setDraft((d) => unlinkFromPlanning(d));
        return unlinkFromPlanning(source);
      }
      return source;
    }
    const refs = new Map(res.blocks.map((b) => [b.id, b.planRef]));
    setDraft((d) => ({
      ...d,
      planning: res.planning,
      blocks: d.blocks.map((b) => {
        const r = refs.get(b.id);
        return r && (b.planRef?.tagId !== r.tagId || b.planRef?.dayKey !== r.dayKey) ? { ...b, planRef: r } : b;
      }),
    }));
    return { ...source, blocks: res.blocks, planning: res.planning };
  };

  const persistDraft = async (source = draft) => {
    const synced = await syncPlanning(source);
    const mix = keepTemp(withLatestPublishedId(cloneMix(synced)), source);
    const written = await saveCurrentMix(mix);
    if (inLibrary) {
      await saveAsLibraryEntry({ ...mix, name: mix.name?.trim() ? mix.name : 'Sans nom' });
    }
    return written !== false;
  };

  // Un appui : on enregistre et on RESTE sur la page (avant, l'écran se fermait
  // tout seul, ce qui surprenait). Le retour est visuel : contour vert, bouton
  // « Enregistré », petit message.
  // `meta` ({ color, note }) vient de la feuille « Couleur et note » : appliqué au
  // brouillon, puis enregistré avec lui.
  const handleSave = async (meta, overwriteConfirmed = false) => {
    if (draft.blocks.length === 0) return;
    // Mix qui ne m'appartient pas : un simple appui l'enregistre dans Mes mix
    // (il devient alors le mien) — plus besoin de maintenir.
    if (preview) return handleSavePreview();
    if (lockedMix) return denyEdit();
    // Un mix déjà rangé dans Mes mix ne peut pas prendre le nom d'un autre.
    if (inLibrary && nameTaken()) return refuseTakenName();
    // Mix neuf (pas encore dans Mes mix) qui porte le nom d'un mix existant :
    // jamais d'écrasement silencieux, on demande d'abord. SAUF un mix venu du Planning : un simple
    // appui ne l'écrit pas dans Mes mix (il met seulement le bloc du Planning à jour), donc son nom
    // (celui du bloc, ex. « Jambes ») n'a pas à être unique : le nom ne compte qu'au maintien de 3 s,
    // quand il entre vraiment dans la liste (retour du 10/12/2026).
    if (!inLibrary && !draft.planning && !overwriteConfirmed) {
      const clash = findNameClash();
      if (clash) return askOverwrite(clash, meta);
    }
    // Mix déjà publié et modifié : l'enregistrer ne doit pas laisser en silence deux
    // versions différentes (celle du téléphone, celle du fil). On demande laquelle garder.
    const cleanMeta = meta && typeof meta === 'object' && !meta.nativeEvent ? meta : null;
    const diff = await checkPublishedDiff(cleanMeta ? { ...draft, ...cleanMeta } : draft);
    if (diff) {
      haptic.warning();
      setPublishedAsk({ ...diff, meta: cleanMeta, after: null });
      return;
    }
    return commitSave(cleanMeta);
  };

  // Mix publié dont le contenu a changé depuis la version en ligne ? Rend
  // { link, item } (`item` = la version en ligne, null si on n'a pas pu la lire) ou
  // `null` (mix privé, ou identique à ce qui est en ligne : rien à choisir).
  const checkPublishedDiff = async (source) => {
    if (!inLibrary || preview || lockedMix) return null;
    const pid = publishedLink?.id ?? withLatestPublishedId(source).publishedId;
    if (!pid) return null;
    let item = null;
    if (user) {
      // Jamais bloqué par un réseau qui traîne : au bout de 4 s on juge sans.
      const res = await Promise.race([
        fetchPublishedById(pid, user.id),
        new Promise((resolve) => setTimeout(() => resolve({ ok: false }), 4000)),
      ]);
      if (res?.ok) {
        // Publication disparue du fil : il n'y a plus de version en ligne à protéger.
        if (!res.item) return null;
        item = res.item;
      }
    }
    if (item) {
      const sameCategory = !publishedLink?.category || publishedLink.category === item.category;
      if (samePublishedContent(source, item) && sameCategory) return null;
    } else {
      // Version en ligne illisible (hors connexion) : on compare à ce qui est déjà
      // enregistré sur le téléphone.
      const saved = library.find((m) => m.id === source.id);
      if (saved && mixSignature(saved) === mixSignature(source)) return null;
    }
    return { link: { id: item?.id ?? pid, category: publishedLink?.category ?? item?.category ?? null }, item };
  };

  // L'enregistrement lui-même (mix privé, ou mix publié une fois le choix fait).
  const commitSave = async (meta) => {
    haptic.success();
    const source = meta ? { ...draft, ...meta } : draft;
    if (meta) setDraft(source);
    const written = await persistDraft(source);
    if (!written) {
      // Jamais de faux « Enregistré » : le téléphone n'a pas pu écrire.
      haptic.error();
      showToast({ text: "L'enregistrement n'a pas pu être écrit sur le téléphone. Réessaie.", icon: 'close' }, 4200);
      return;
    }
    // Un mix pas encore dans la liste : on dit comment l'y mettre (le maintien).
    if (inLibrary) flashSaved('saved', source.planning ? 'Enregistré · Planning mis à jour' : 'Enregistré · Mes mix mis à jour');
    else flashSaved('saved', source.planning ? 'Planning mis à jour' : 'Enregistré · maintiens pour l\'ajouter à Mes mix', 3500);
  };

  // Maintien 2 s : archiver dans « Mes mix », sous un nom qui n'y existe pas
  // encore. Un mix qui n'y était pas y entre et le brouillon devient cette
  // entrée ; un mix déjà archivé, renommé, y laisse une COPIE.
  // Aperçu → Mes mix : une copie à moi, jamais liée à la publication d'origine.
  // Le nom n'est pas modifiable en aperçu : s'il existe déjà, on ajoute « 2 », « 3 »…
  //
  // Anti-doublon (clé unique du mix, lib/mixIdentity.js) : si ce mix est DÉJÀ dans
  // Mes mix, on n'en ajoute jamais une deuxième copie. Même version : on ouvre
  // celle qu'on a déjà. Version différente : on propose UNIQUEMENT de la mettre à
  // jour.
  const handleSavePreview = async () => {
    const base = cloneMix(draft);
    delete base.publishedId;
    delete base.own;
    const match = findLibraryMatch(library, base);

    if (match?.status === 'same') {
      haptic.warning();
      await stashBaseline();
      await saveCurrentMix(match.entry);
      setDraft(cloneMix(match.entry));
      setPreview(false);
      showToast({ text: userIsPremium ? 'Déjà dans Mes mix : ouvert pour modification.' : 'Déjà dans Mes mix.', icon: 'check' });
      return;
    }

    if (match) {
      haptic.warning();
      const applyUpdate = async () => {
        const res = await receiveMix(base, { update: true });
        if (res.status === 'limit') return;
        await stashBaseline();
        await saveCurrentMix(res.entry);
        setDraft(cloneMix(res.entry));
        setPreview(false);
        flashSaved('added', 'Mix mis à jour dans Mes mix');
      };
      showToast(
        {
          text: `« ${match.entry.name} » est déjà dans Mes mix, en version différente.`,
          icon: 'reset',
          actionLabel: 'Mettre à jour',
          onAction: applyUpdate,
        },
        7000
      );
      return;
    }

    haptic.success();
    await stashBaseline();
    const res = await receiveMix(base);
    if (res.status === 'limit') return;
    await saveCurrentMix(res.entry);
    setDraft(cloneMix(res.entry));
    setPreview(false);
    flashSaved('added', userIsPremium ? 'Ajouté à Mes mix : tu peux le modifier' : 'Ajouté à Mes mix');
  };

  const handleSaveAsNew = async (meta) => {
    if (draft.blocks.length === 0) return;
    if (preview) return handleSavePreview();
    if (lockedMix) return denyEdit();
    const baseName = (draft.name || '').trim() || 'Sans nom';
    // Archiver sous un nom déjà utilisé (y compris celui du mix d'origine) est
    // refusé : le nom doit être différent.
    if (library.some((m) => (m.name || '').trim().toLowerCase() === baseName.toLowerCase())) {
      // Copie d'un mix de Mes mix : le nom doit changer. Mix neuf : on propose
      // d'écraser celui qui porte ce nom (jamais en silence).
      if (inLibrary || draft.planning) return refuseTakenName();
      const clash = findNameClash();
      return clash ? askOverwrite(clash, meta) : refuseTakenName();
    }
    haptic.success();
    // Couleur et note choisies dans la feuille : elles vont sur l'entrée créée
    // (la copie, ou le mix qui entre dans Mes mix).
    const base0 = withLatestPublishedId(cloneMix(meta ? { ...draft, ...meta } : draft));
    // Un mix du Planning qui entre dans Mes mix remet d'abord son bloc à jour. Une COPIE, elle,
    // n'est plus liée au Planning (un seul mix par bloc).
    const base = inLibrary ? base0 : await syncPlanning(base0);
    const entry = { ...base, id: `mix_${Date.now()}`, name: baseName.slice(0, 28) };
    if (inLibrary) {
      delete entry.planning;
      // La copie est à moi, et n'est pas publiée. C'est un AUTRE mix : clé unique
      // neuve, sinon elle serait prise pour l'original (anti-doublon).
      delete entry.publishedId;
      delete entry.fromFeed;
      delete entry.own;
      delete entry.syncSig;
      // Refusé (limite gratuite atteinte : la fenêtre d'explication s'est déjà
      // ouverte) : rien n'a été ajouté, donc jamais de « Ajouté » à tort.
      const copy = await saveAsLibraryEntry(withFreshUid(entry));
      if (!copy) return;
      flashSaved('added', 'Ajouté à Mes mix');
      return;
    }
    // Le mix entre dans Mes mix : même mix, il garde sa clé unique. Si Mes mix en
    // contenait déjà un avec cette clé, c'est lui qui est mis à jour et rendu.
    // Rendu `null` = refusé (limite gratuite) : on s'arrête, rien n'est ajouté.
    const stored = await saveAsLibraryEntry(entry);
    if (!stored) return;
    await saveCurrentMix(stored);
    setDraft(cloneMix(stored));
    flashSaved('added', 'Ajouté à Mes mix');
  };

  // ---- Quitter / changer de mix sans rien perdre ----

  const handleCancel = () => {
    haptic.warning();
    if (hasUnsavedWork) {
      setUnsaved({ leaving: true });
      return;
    }
    goBackSafe(router);
  };

  // L'ancien MIX courant, s'il n'est nulle part ailleurs (ni dans Mes mix, ni le
  // MIX d'usine), est rangé dans Mes mix avant d'être remplacé : rien ne se perd
  // en silence (même règle que « Tester » depuis le fil).
  const stashBaseline = async () => {
    if (shouldStashMix(currentMix, library)) {
      await saveAsLibraryEntry(cloneMix(currentMix));
    }
  };

  // Remplace le brouillon par un autre mix (`action`). Si le brouillon a des
  // modifications non enregistrées, rien ne bouge : l'avertissement s'ouvre et
  // rend `false` (la feuille d'où l'on vient reste ouverte).
  const guardedReplace = async (action) => {
    if (hasUnsavedWork) {
      haptic.warning();
      setUnsaved({ action });
      return false;
    }
    await stashBaseline();
    await action();
    return true;
  };

  const handleUnsavedSave = async () => {
    const pending = unsaved;
    if (!pending) return;
    if (pending.leaving) {
      // Mix publié modifié : on demande d'abord s'il faut mettre le fil à jour.
      const diff = await checkPublishedDiff(draft);
      if (diff) {
        haptic.warning();
        setPublishedAsk({ ...diff, meta: null, after: () => goBackSafe(router) });
        return;
      }
      await persistDraft();
      goBackSafe(router);
      return;
    }
    // Changer de mix : le brouillon modifié est enregistré dans Mes mix (mis à
    // jour s'il y est déjà), puis on continue.
    if (nameTaken()) return refuseTakenName();
    const diff = await checkPublishedDiff(draft);
    if (diff) {
      haptic.warning();
      setPublishedAsk({
        ...diff,
        meta: null,
        after: async () => {
          await pending.action();
          setLibraryOpen(false);
          setFeedOpen(false);
        },
      });
      return;
    }
    const mix = withLatestPublishedId(cloneMix(await syncPlanning(draft)));
    const name = mix.name?.trim() ? mix.name : 'Sans nom';
    await saveAsLibraryEntry(inLibrary ? { ...mix, name } : { ...mix, id: `mix_${Date.now()}`, name });
    await pending.action();
    setLibraryOpen(false);
    setFeedOpen(false);
  };

  const handleUnsavedDiscard = async () => {
    const pending = unsaved;
    if (!pending) return;
    if (pending.leaving) {
      goBackSafe(router);
      return;
    }
    await stashBaseline();
    await pending.action();
    setLibraryOpen(false);
    setFeedOpen(false);
  };

  // Lancer = enregistrer ce brouillon comme MIX courant ET partir tout de
  // suite sur le 3-2-1, sans repasser par l'accueil. Même quota que le bouton
  // Lancer de l'accueil (hooks/useMixLauncher.js).
  const handleLaunch = async () => {
    if (draft.blocks.length === 0 || launchingRef.current) return;
    launchingRef.current = true;
    try {
      if (preview) {
        // Lancer un aperçu : le MIX courant devient ce mix (marqué « aperçu », jamais
        // rangé dans Mes mix tout seul) ; l'ancien reste sauvegardé s'il était à moi.
        await stashBaseline();
        await launchMix({ ...draft, isPreview: true });
        return;
      }
      await launchMix(keepTemp(cloneMix(draft), draft));
    } finally {
      launchingRef.current = false;
    }
  };

  // ---- Publication ----

  // Une publication faite (ou retirée) depuis la feuille de partage : le
  // brouillon, s'il s'agit de ce mix, retient son lien.
  const handlePublishedChange = (mixId, publishedId, category) => {
    setDraft((d) => {
      if (!d || d.id !== mixId) return d;
      const next = { ...d };
      if (publishedId) next.publishedId = publishedId;
      else delete next.publishedId;
      return next;
    });
    // Le lien du bandeau suit la publication : sans ça, sa catégorie (ou son id,
    // si elle a été remplacée) resterait celle d'avant, et « Mettre à jour le
    // fil » la remettrait.
    if (draft?.id === mixId && publishedLink) {
      setPublishedLink(publishedId ? { id: publishedId, category: category ?? publishedLink.category } : null);
    }
  };

  // Change la catégorie de la publication qu'on modifie. Elle part avec « Mettre
  // à jour le fil », comme le reste des corrections.
  const handleChangeCategory = (categoryId) => {
    if (!publishedLink || publishedLink.category === categoryId) return;
    setPublishedLink((l) => (l ? { ...l, category: categoryId } : l));
  };

  // Envoie les corrections (nom, orthographe, blocs) vers le fil public.
  // Rend la réponse de la base (`{ item, republished }`) ou `null` si la mise à jour
  // a été refusée (le message d'erreur est déjà affiché).
  const runPublishUpdate = async (link, source) => {
    if (!link || pubState.phase === 'busy') return null;
    if (!user) {
      haptic.warning();
      setPubState({ phase: 'err', text: 'Connecte-toi pour mettre à jour ton mix publié.' });
      showToast({ text: 'Connecte-toi pour mettre à jour ton mix publié.', icon: 'lock' });
      return null;
    }
    setPubState({ phase: 'busy', text: null });
    const profile = await loadProfile();
    const res = await updatePublishedMix(link.id, source, {
      userId: user.id,
      authorName: profile.pseudo,
      category: link.category,
    });
    if (!res.ok) {
      haptic.error();
      const text = publishErrorText(res);
      setPubState({ phase: 'err', text });
      showToast({ text, icon: 'close' });
      return null;
    }
    haptic.success();
    // L'id ne change que si la publication avait disparu et a été remise en
    // ligne (jamais un remplacement : étoiles et commentaires sont gardés).
    // Le bandeau « MIX PUBLIÉ » ne s'ouvre pas tout seul : il suit seulement un
    // lien qui existait déjà.
    setPublishedLink((l) => (l ? { id: res.item.id, category: res.item.category } : l));
    handlePublishedChange(source.id, res.item.id, res.item.category);
    await markPublished(source.id, res.item.id);
    const text = res.republished
      ? "Remis en ligne : l'ancienne publication n'existait plus."
      : 'À jour dans le fil public. Étoiles et commentaires gardés.';
    setPubState({ phase: 'ok', text });
    showToast({ text, icon: 'check' });
    return res;
  };

  const handlePublishUpdate = () => runPublishUpdate(publishedLink, draft);

  // Choix « Mettre à jour le fil public » (fenêtre « Ce mix est publié ») : le fil
  // reçoit la nouvelle version, PUIS elle est enregistrée sur le téléphone. Si le fil
  // refuse (connexion…), rien n'est enregistré : on reste sur le brouillon.
  const confirmPublishedUpdate = async () => {
    const ask = publishedAsk;
    setPublishedAsk(null);
    if (!ask) return;
    const source = ask.meta ? { ...draft, ...ask.meta } : draft;
    if (ask.meta) setDraft(source);
    const res = await runPublishUpdate(ask.link, source);
    if (!res) return;
    const mix = keepTemp({ ...cloneMix(source), publishedId: res.item.id }, source);
    await saveCurrentMix(mix);
    await saveAsLibraryEntry({ ...mix, name: mix.name?.trim() ? mix.name : 'Sans nom' });
    flashSaved('saved', 'Enregistré, et à jour dans le fil public.');
    ask.after?.();
  };

  // Choix « Garder pour moi » : la version modifiée devient un mix PRIVÉ à part
  // (nouveau mix, nouvelle clé unique, jamais relié à la publication). Le mix publié
  // reste ce qui est en ligne : s'il avait déjà dérivé sur le téléphone, il est
  // remis à la version du fil.
  const keepPublishedAsIs = async () => {
    const ask = publishedAsk;
    setPublishedAsk(null);
    if (!ask) return;
    const source = ask.meta ? { ...draft, ...ask.meta } : draft;
    // Le nom tapé s'il est libre (l'original reprendra celui du fil), sinon « (privé) ».
    const taken = library.filter((m) => m.id !== source.id).map((m) => m.name);
    if (ask.item?.name) taken.push(ask.item.name);
    const copy = withFreshUid({ ...cloneMix(source), id: `mix_${Date.now()}`, name: privateCopyName(source.name, taken) });
    delete copy.publishedId;
    delete copy.fromFeed;
    delete copy.own;
    delete copy.syncSig;
    delete copy.paused;
    // Refusé (limite gratuite des créations privées : la fenêtre d'explication
    // s'est déjà ouverte) : rien n'est enregistré, le brouillon reste ouvert.
    const stored = await saveAsLibraryEntry(copy);
    if (!stored) {
      haptic.warning();
      return;
    }
    const original = library.find((m) => m.id === source.id);
    if (original && ask.item) {
      const online = sanitizeImportedPayload(ask.item.payload);
      if (online && !samePublishedContent(original, ask.item)) {
        await saveAsLibraryEntry(restoreFromPublication(original, online));
      }
    }
    haptic.success();
    await saveCurrentMix(stored);
    setDraft(cloneMix(stored));
    setPublishedLink(null);
    setPubState({ phase: 'idle', text: null });
    flashSaved('added', "Gardé pour toi, dans tes créations privées. Le mix publié n'a pas changé.", 5000);
    ask.after?.();
  };

  // ---- Charger un autre mix ----

  const handleLoadMix = (mixId) =>
    guardedReplace(async () => {
      haptic.medium();
      const loaded = await loadFromLibrary(mixId);
      if (loaded) {
        dismissUndo();
        setPreview(false);
        setDraft(cloneMix(loaded));
        // Un autre mix n'est pas la publication qu'on modifiait.
        setPublishedLink(null);
        setPubState({ phase: 'idle', text: null });
      }
    });

  const handleDeleteMix = async (mixId) => {
    haptic.warning();
    await removeFromLibrary(mixId);
  };

  // Partage : un lien pour un ami (sans compte, sans backend) et la publication
  // dans le fil public (compte obligatoire) passent tous les deux par
  // MixShareSheet — aperçu avant d'envoyer, onglet « Recevoir » pour coller un
  // lien reçu (retour utilisateur v14.3.0 : beaucoup d'apps de messagerie ne
  // rendent pas cliquable un scheme personnalisé).
  const openShare = (mix, { isDraft = false, focus = null, silent = false } = {}) => {
    // Un mix qui ne m'appartient pas ne se partage pas (voir `preview`).
    if (preview) {
      haptic.warning();
      return;
    }
    if (lockedMix) return denyEdit();
    if (!silent) haptic.light();
    setShareMix(withLatestPublishedId(mix));
    setShareIsDraft(isDraft);
    setShareFocus(focus);
    setShareOpen(true);
  };

  const handleImported = (mix) => {
    dismissUndo();
    setPreview(false);
    setDraft(cloneMix(mix));
    setPublishedLink(null);
  };

  // « Modifier » sur ma carte du fil, depuis le constructeur : la publication
  // devient le brouillon, liée à son id. Un brouillon modifié n'est jamais
  // écrasé sans avertissement.
  const handleEditFromFeed = (mix, item) =>
    guardedReplace(async () => {
      await saveCurrentMix(mix);
      dismissUndo();
      setPreview(false);
      setDraft(cloneMix(mix));
      setPublishedLink({ id: item.id, category: item.category });
      setPubState({ phase: 'idle', text: null });
    });

  // « Tester » dans le fil public, depuis le Constructeur : le mix devient le
  // MIX courant ET le brouillon affiché (même geste que charger un mix de la
  // bibliothèque) au lieu de quitter l'écran avec un brouillon non enregistré.
  const handleTestFromFeed = (mix) =>
    guardedReplace(async () => {
      // Aperçu : rien n'est enregistré (ni MIX courant, ni Mes mix).
      dismissUndo();
      setPreview(true);
      setDraft(cloneMix(mix));
      setPublishedLink(null);
      setPubState({ phase: 'idle', text: null });
    });

  const editingBlock = editingBlockId
    ? draft.blocks.find((b) => b.id === editingBlockId)
    : null;

  // Règle des trois fois : publier et parcourir le fil ont ici une entrée qui le
  // DIT (l'icône Partager du haut n'a pas de texte). Au bas de la liste pour ne
  // rien pousser vers le bas : sur un builder vide, elles sont juste sous l'en-tête.
  // « Publier » : seulement pour un mix à moi, avec des blocs, et pas quand on
  // modifie une publication (le bandeau « MIX PUBLIÉ » et « Mettre à jour le fil »
  // font déjà ce travail).
  const ListFooter = (
    <View style={styles.feedLinks}>
      {!readOnly && !publishedLink && draft.blocks.length > 0 && (
        <ActionLinkRow
          icon="globe"
          title="Publier ce mix"
          sub="Dans le fil public."
          onPress={() => openShare(draft, { isDraft: true, focus: 'publish', silent: true })}
        />
      )}
      <ActionLinkRow
        icon="share"
        title="Parcourir le fil public"
        sub="Teste ceux des autres."
        onPress={() => setFeedOpen(true)}
      />
    </View>
  );

  const ListHeader = (
    <View>
      {preview && (
        <View style={styles.pubBanner}>
          {/* Verre doux teinté (plus de cadre au trait violet) : même matière que les rangées de blocs. */}
          <SoftFill color={ACCENT} level={2} />
          <View style={styles.pubBannerHead}>
            <AppIcon name="expand" size={13} color={ACCENT} />
            <Text style={styles.pubBannerKicker}>APERÇU</Text>
          </View>
          <Text style={styles.pubBannerText}>
            {userIsPremium
              ? "Ce mix n'est pas encore à toi : lance-le, ou enregistre-le pour le modifier."
              : "Ce mix n'est pas à toi : lance-le, ou enregistre-le dans Mes mix (lecture seule)."}
          </Text>
        </View>
      )}
      {lockedMix && (
        <View style={styles.pubBanner}>
          <SoftFill color={ACCENT} level={2} />
          <View style={styles.pubBannerHead}>
            <AppIcon name="lock" size={13} color={ACCENT} />
            <Text style={styles.pubBannerKicker}>LECTURE SEULE</Text>
          </View>
          <Text style={styles.pubBannerText}>
            Mix de la communauté : tu peux le lancer, pas le modifier.
          </Text>
        </View>
      )}
      {!!publishedLink && !preview && (
        <View style={styles.pubBanner}>
          <SoftFill color={ACCENT} level={2} />
          <View style={styles.pubBannerHead}>
            <AppIcon name="globe" size={13} color={ACCENT} />
            <Text style={styles.pubBannerKicker}>MIX PUBLIÉ</Text>
          </View>
          <Text style={styles.pubBannerText}>Tu modifies un mix du fil public.</Text>
          <Text style={styles.pubBannerLabel}>CATÉGORIE</Text>
          <View style={styles.pubBannerChips}>
            {DISCIPLINES.map((d) => {
              const active = d.id === publishedLink.category;
              // La vraie puce de l'app (verre doux, choix teinté), plus des capsules faites à la main avec un contour.
              return (
                <Chip
                  key={d.id}
                  label={d.short}
                  icon={d.icon}
                  size="sm"
                  color={ACCENT}
                  selected={active}
                  onPress={() => handleChangeCategory(d.id)}
                />
              );
            })}
          </View>
          {!!pubState.text && (
            <Text style={[styles.pubBannerFeedback, { color: pubState.phase === 'ok' ? '#1FC777' : '#FF5454' }]}>
              {pubState.text}
            </Text>
          )}
        </View>
      )}

      <View style={styles.hero}>
        <View style={styles.heroLeft}>
          {/* « Ton MIX » + la pastille de couleur du mix (touche = feuille
              « Couleur et note »). Vide et discrète tant qu'aucune couleur n'est
              choisie ; absente d'un aperçu (le mix n'est pas encore à moi). */}
          <View style={styles.heroKickerRow}>
            <Text style={styles.heroKicker}>Ton MIX</Text>
            {!readOnly && (
              // Rond plein de la couleur choisie (ou un rond de verre tant qu'aucune n'est posée) : plus de pointillé,
              // appui doux de l'app, zone d'appui élargie.
              <PressTap
                onPress={() => setMetaOpen(true)}
                onHapticIn={haptic.light}
                tapScale={TAP_SCALE.round}
                hitSlop={14}
                accessibilityLabel="Choisir la couleur et la note du mix"
                style={[styles.heroSwatch, draft.color ? { backgroundColor: draft.color } : styles.heroSwatchEmpty]}
              />
            )}
          </View>
          {!!draft.note && (
            <Text style={styles.heroNote} numberOfLines={2}>
              {draft.note}
            </Text>
          )}
          <TextInput
            value={draft.name}
            onChangeText={updateName}
            editable={!readOnly}
            style={styles.heroName}
            maxLength={28}
            placeholder="Nom du mix"
            placeholderTextColor="rgba(255,255,255,0.30)"
            selectionColor={ACCENT}
          />
          <Text style={styles.heroMeta}>
            {draft.blocks.length} bloc{draft.blocks.length > 1 ? 's' : ''} ·{' '}
            {totalIsEstimate ? '~' : ''}
            {formatTotalShort(totalSec)}
          </Text>
        </View>
        <View style={styles.heroRight}>
          <Text style={styles.heroDurLabel}>{totalIsEstimate ? 'Durée estimée' : 'Durée'}</Text>
          <Text style={styles.heroDurValue}>
            {totalSec >= 3600 ? (
              <>
                {Math.floor(Math.round(totalSec / 60) / 60)}
                <Text style={styles.heroDurSep}>h</Text>
                {String(Math.round(totalSec / 60) % 60).padStart(2, '0')}
              </>
            ) : (
              <>
                {String(totalMin).padStart(2, '0')}
                <Text style={styles.heroDurSep}>:</Text>
                {String(totalRest).padStart(2, '0')}
              </>
            )}
          </Text>
        </View>
      </View>

      <View style={styles.timeline}>
        {draft.blocks.length === 0 ? (
          <View style={styles.timelineEmpty} />
        ) : (
          draft.blocks.map((b) => {
            const t = getBlockType(b.type);
            const flex = Math.max(0.001, getBlockDuration(b)) / Math.max(1, totalSec);
            return (
              <View
                key={b.id}
                style={[
                  styles.timelineSeg,
                  { flex, backgroundColor: t?.color || '#FFFFFF' },
                ]}
              />
            );
          })
        )}
      </View>

      <View style={styles.sectionHead}>
        <View style={styles.sectionHeadText}>
          <Text style={styles.sectionTitle}>Blocs de la séance</Text>
          <Text style={styles.sectionHint}>
            {readOnly ? 'Lecture seule' : 'Touche pour modifier · glisse pour supprimer'}
          </Text>
        </View>
        {draft.blocks.length > 0 && !readOnly && (
          <Button
            variant="glass"
            size="sm"
            icon="reset"
            label="Tout vider"
            onPress={handleReset}
            accessibilityLabel="Vider le builder : retirer tous les blocs"
          />
        )}
      </View>
    </View>
  );

  return (
    <GradientBackground colors={[ACCENT, '#0A0A0A', '#000000']} ambient textMode="light">
      {ready && (
      <>
      {/* Caché derrière le squelette, posé seulement quand il a fini de s'éteindre (WipeReveal,
          comme le Profil et les Trophées) : avant, le vrai écran se voyait à travers le squelette
          translucide dès qu'il était monté. */}
      <WipeReveal wipe={wipe} style={styles.safe}>
      <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.topBar}>
          <IconButton icon="close" onPress={handleCancel} accessibilityLabel="Annuler" />
          <Text style={styles.topTitle}>Constructeur</Text>
          <View style={styles.topBarRight}>
            {!readOnly && (
              <IconButton
                icon="share"
                size={ROUND_SIZE.nav}
                onPress={() => openShare(draft, { isDraft: true })}
                accessibilityLabel="Partager ce mix"
              />
            )}
            <Button
              variant="glass"
              size="nav"
              icon="list"
              label={String(library.length)}
              accessibilityLabel="Mes mix enregistrés"
              haptic={haptic.light}
              onPress={() => setLibraryOpen(true)}
            />
          </View>
        </View>

        <View style={styles.listWrap}>
          <DraggableFlatList
            data={draft.blocks}
            onDragEnd={handleDragEnd}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={ListHeader}
            ListFooterComponent={ListFooter}
            contentContainerStyle={styles.listContent}
            fadingEdgeLength={softList.fadingEdgeLength}
            onScrollOffsetChange={softList.setOffset}
            onLayout={softList.onLayout}
            onContentSizeChange={softList.onContentSizeChange}
            style={styles.listInner}
            containerStyle={styles.listInner}
            activationDistance={6}
            extraData={blocksOrderSig}
            renderItem={renderBlockRow}
          />
        </View>

        {/* Fixe, jamais dans le scroll (retour utilisateur 25/09/2026 : avec
            beaucoup de blocs, "Ajouter un bloc" finissait tout en bas de la
            liste et fallait tout dérouler pour l'atteindre). */}
        <View style={styles.bottomBar} onLayout={(e) => setBarH(e.nativeEvent.layout.height)}>
          {!readOnly && (
            <Button
              variant="glass"
              fullWidth
              icon="plus"
              label="Ajouter un bloc"
              haptic={haptic.light}
              onPress={() => setAddOpen(true)}
            />
          )}
          {/* Lancer en premier plan (accent, plus large) : c'est l'action
              principale du constructeur. Enregistrer reste à côté, en verre.
              « Annuler » n'est plus ici : la croix en haut à gauche fait déjà
              ce travail, et trois boutons ne tiennent pas sur une rangée. */}
          <View style={styles.bottomActions}>
            <SaveButton
              disabled={draft.blocks.length === 0}
              oneTap={preview}
              inLibrary={inLibrary}
              onTap={handleSave}
              onLongComplete={() => {
                if (lockedMix) return denyEdit();
                haptic.medium();
                setMetaOpen(true);
              }}
              status={saveStatus}
              flashTick={saveTick}
            />
            {/* En modification d'un mix publié, l'action principale est
                « Mettre à jour le fil » (même état que l'encadré du haut) :
                « Lancer » n'a plus sa place ici. */}
            {publishedLink ? (
              <Button
                variant="accent"
                color={ACCENT}
                icon={pubState.phase === 'ok' ? 'check' : 'globe'}
                label={
                  pubState.phase === 'busy'
                    ? 'Envoi…'
                    : pubState.phase === 'ok'
                      ? 'À jour'
                      : 'Mettre à jour le fil'
                }
                disabled={pubState.phase === 'busy' || pubState.phase === 'ok' || draft.blocks.length === 0}
                onPress={handlePublishUpdate}
                accessibilityLabel="Mettre à jour ce mix dans le fil public"
                style={styles.launchSlot}
              />
            ) : (
              <Button
                variant="accent"
                color={ACCENT}
                icon="play"
                label="Lancer"
                disabled={draft.blocks.length === 0}
                onPress={handleLaunch}
                accessibilityLabel="Lancer ce mix"
                style={styles.launchSlot}
              />
            )}
          </View>
        </View>
      </View>
      </WipeReveal>

      {/* Petit message (enregistré, builder vidé…) juste au-dessus de la barre du bas. */}
      {!!toast && (
        <View style={[styles.toastLayer, { bottom: insets.bottom + barH + 4 }]} pointerEvents="box-none">
          <MiniToast
            key={toast.id}
            text={toast.text}
            icon={toast.icon}
            actionLabel={toast.actionLabel}
            onAction={toast.onAction}
          />
        </View>
      )}

      {/* Feuilles dans la fenêtre principale, pas dans des <Modal> : Android
          n'envoie ni les événements ni les insets du clavier à une Modal, le
          clavier y recouvrait les champs. Rendues en dernier pour passer
          au-dessus de la liste et de la barre du bas. */}
      {addOpen && (
        <AddBlockSheet
          screenH={screenH}
          onClose={() => setAddOpen(false)}
          onPick={addBlock}
          autoRestCount={countAutoRestGaps(draft.blocks)}
          draftBlockCount={draft.blocks.length}
          onAutoRest={handleAutoRest}
        />
      )}

      {metaOpen && (
        <MixMetaSheet
          screenH={screenH}
          color={draft.color}
          note={draft.note}
          // Déjà dans Mes mix : l'action principale met l'entrée à jour, l'autre
          // en fait une copie. Sinon : l'action principale l'ajoute à Mes mix.
          primary={
            inLibrary
              ? { label: 'Enregistrer', onPress: handleSave }
              : { label: 'Ajouter à Mes mix', onPress: handleSaveAsNew }
          }
          secondary={
            inLibrary
              ? { label: 'Enregistrer une copie', onPress: handleSaveAsNew }
              : { label: 'Enregistrer comme ton MIX', onPress: handleSave }
          }
          onClose={() => setMetaOpen(false)}
        />
      )}

      {!!editingBlock && (
        <EditBlockSheet
          screenH={screenH}
          block={editingBlock}
          onClose={() => setEditingBlockId(null)}
          onUpdate={(patch) => updateBlock(editingBlock.id, patch)}
        />
      )}

      {libraryOpen && (
        <MixLibrarySheet
          screenH={screenH}
          library={library}
          onClose={() => setLibraryOpen(false)}
          onLoad={handleLoadMix}
          onDelete={handleDeleteMix}
          onShare={(m) => {
            setShareMix(withLatestPublishedId(m));
            setShareIsDraft(false);
            setShareFocus(null);
            setShareOpen(true);
          }}
        />
      )}

      {shareOpen && (
        <MixShareSheet
          screenH={screenH}
          mix={shareMix}
          initialFocus={shareFocus}
          publishedLink={shareIsDraft ? publishedLink : null}
          onPublishedChange={handlePublishedChange}
          onClose={() => setShareOpen(false)}
          onImported={handleImported}
          onOpenFeed={() => setFeedOpen(true)}
        />
      )}

      {feedOpen && (
        <MixPublicSheet
          screenH={screenH}
          onClose={() => setFeedOpen(false)}
          onTest={handleTestFromFeed}
          onEdit={handleEditFromFeed}
        />
      )}

      {tutorialOpen && <MixTutorialSheet screenH={screenH} onDone={closeTutorial} />}

      {!!overwriteAsk && (
        <ConfirmSheet
          screenH={screenH}
          title="Un mix porte déjà ce nom"
          body={`« ${(draft.name || '').trim()} » existe déjà. Veux-tu l'écraser avec ce mix ? Sinon, change le nom pour garder les deux.`}
          confirmLabel="Écraser"
          cancelLabel="Changer le nom"
          onConfirm={confirmOverwrite}
          onClose={() => setOverwriteAsk(null)}
        />
      )}

      {!!publishedAsk && (
        <PublishedSaveSheet
          screenH={screenH}
          mixName={(draft.name || '').trim()}
          onUpdate={confirmPublishedUpdate}
          onKeep={keepPublishedAsIs}
          onClose={() => setPublishedAsk(null)}
        />
      )}

      {!!unsaved && (
        <UnsavedChangesSheet
          screenH={screenH}
          leaving={!!unsaved.leaving}
          mixName={(draft.name || '').trim()}
          onSave={handleUnsavedSave}
          onDiscard={handleUnsavedDiscard}
          onClose={() => setUnsaved(null)}
        />
      )}
      </>
      )}
      {!skeletonGone && (
        <SkeletonLayer wipe={wipe} style={StyleSheet.absoluteFill}>
          <MixBuilderSkeleton />
        </SkeletonLayer>
      )}
    </GradientBackground>
  );
}

// Mémoïsée : ne se refait que si SON bloc, son numéro ou son état change (voir
// renderBlockRow). `onEdit`/`onDelete` reçoivent l'id du bloc (callbacks stables).
const BlockRow = memo(function BlockRow({ block, index, drag, isActive, onEdit, onDelete, readOnly = false }) {
  const type = getBlockType(block.type);
  const swipeRef = useRef(null);
  const narrow = useWindowDimensions().width < NARROW_SCREEN;
  if (!type) return null;

  // Une pastille ronde rouge (bouton rond de l'app, variante « accent »), sans le mot « Supprimer » : plus de
  // rectangle plein à bords droits ni de bouton nu. La croix dit « supprimer », comme dans Mes mix.
  const renderRightActions = () => (
    <View style={styles.swipeDelete}>
      <IconButton
        icon={<AppIcon name="close" size={20} color="#FFFFFF" />}
        size={ROUND_SIZE.nav + 4}
        variant="accent"
        color="#FF5454"
        onPress={() => {
          swipeRef.current?.close();
          onDelete?.(block.id);
        }}
        accessibilityLabel="Supprimer ce bloc"
      />
    </View>
  );

  return (
    <ScaleDecorator>
      <Swipeable
        ref={swipeRef}
        renderRightActions={renderRightActions}
        overshootRight={false}
        friction={2}
        rightThreshold={40}
        enabled={!isActive && !readOnly}
        containerStyle={styles.swipeWrap}
      >
        <View style={styles.rowGap}>
        <PressTap
          onLongPress={readOnly ? undefined : drag}
          delayLongPress={250}
          onPress={readOnly ? undefined : () => onEdit?.(block.id)}
          tapScale={0.985}
          accessibilityLabel={`${blockDisplayName(block)}, bloc ${index + 1}`}
          style={[styles.row, narrow && styles.rowNarrow, isActive && styles.rowActive]}
        >
          {/* Verre doux (piste D, 08/12) : un dégradé teinté par le type du bloc, plus de cercle dans le coin. */}
          <LinearGradient
            colors={softSurface(type.color, 2)}
            start={SURFACE_START}
            end={SURFACE_END}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={[styles.rowIndex, { backgroundColor: `${type.color}26` }]}>
            <Text style={[styles.rowIndexText, { color: type.color }]}>{index + 1}</Text>
          </View>

          <View style={styles.rowInfo}>
            <View style={styles.rowInfoTop}>
              <View
                style={[
                  styles.rowBadge,
                  { backgroundColor: `${type.color}22` },
                ]}
              >
                <Text style={[styles.rowBadgeText, { color: type.color }]}>{type.name}</Text>
              </View>
              <Text style={styles.rowLabel} numberOfLines={1}>{blockDisplayName(block)}</Text>
            </View>
            <View style={styles.rowMeta}>
              <RoleBadge role={resolveBlockRole(block)} />
              <Text style={styles.rowSubtitle} numberOfLines={1}>
                {formatBlockSubtitle(block)}
              </Text>
            </View>
            {/* Note libre : quelle séance/quel exercice ce bloc contient,
                visible d'un coup d'œil chaque fois qu'on revoit la liste —
                le seul "avant le lancement" qui existe vraiment pour un MIX,
                puisqu'il se lance directement depuis Home sans écran
                intermédiaire (v15.0.0). */}
            {!!block.note && (
              <View style={styles.rowNoteWrap}>
                <AppIcon name="note" size={11} color="rgba(255,255,255,0.45)" />
                <Text style={styles.rowNote} numberOfLines={1}>{block.note}</Text>
              </View>
            )}
          </View>

          <View style={styles.dragHandle} pointerEvents="none">
            <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
              <Path
                d="M5 5h2M11 5h2M5 9h2M11 9h2M5 13h2M11 13h2"
                stroke="rgba(255,255,255,0.55)"
                strokeWidth={2}
                strokeLinecap="round"
              />
            </Svg>
          </View>
        </PressTap>
        </View>
      </Swipeable>
    </ScaleDecorator>
  );
});

function RoleBadge({ role }) {
  const info = getBlockRole(role);
  const pop = useSharedValue(1);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    pop.value = withSequence(
      withTiming(1.14, { duration: 120 }),
      withSpring(1, springBouncy)
    );
  }, [role]);

  const popStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value }],
  }));

  return (
    <Animated.View style={[styles.roleBadge, popStyle]}>
      <BlockRoleIcon role={role} size={11} opacity={0.85} />
      <Text style={styles.roleBadgeText} numberOfLines={1}>{info?.short}</Text>
    </Animated.View>
  );
}

function RoleChip({ role, selected, onPress, onLayout }) {
  const progress = useSharedValue(selected ? 1 : 0);
  const pop = useSharedValue(1);
  const mountedRef = useRef(false);

  useEffect(() => {
    progress.value = withTiming(selected ? 1 : 0, { duration: 200, easing: easeImpact });
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (selected) {
      pop.value = withSequence(
        withTiming(1.1, { duration: 110 }),
        withSpring(1, springBouncy)
      );
    }
  }, [selected]);

  // Plus de contour qui passe du gris au blanc : le choix se lit par le fond blanc qui apparaît (`onStyle`) ;
  // le reste de la puce est un verre doux.
  const chipStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value }],
  }));

  const onStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    // PressTap ne relaie pas onLayout : la mesure vit sur la View autour.
    <View onLayout={onLayout}>
      <PressTap onPress={onPress} tapScale={0.92} accessibilityLabel={role.label}>
        <Animated.View style={[sheetStyles.roleChip, chipStyle]}>
          <BlockRoleIcon role={role.id} size={14} opacity={0.7} />
          <Text style={sheetStyles.roleChipText}>{role.label}</Text>
          <Animated.View pointerEvents="none" style={[sheetStyles.roleChipOn, onStyle]}>
            <BlockRoleIcon role={role.id} size={14} color="#0A0A0A" />
            <Text style={[sheetStyles.roleChipText, sheetStyles.roleChipTextOn]}>
              {role.label}
            </Text>
          </Animated.View>
        </Animated.View>
      </PressTap>
    </View>
  );
}

// Enregistrer : un appui = enregistrer (on reste sur la page, avec un retour
// visuel), un maintien (SAVE_HOLD_MS) = feuille « Couleur et note ».
// Garde sa propre mécanique d'appui (la barre qui se remplit, que Button ne
// sait pas faire) mais porte le rendu de la recette 'glass' de
// lib/buttonTokens.js : même capsule que tous les autres boutons.
// Le maintien passe par useHoldProgress : UNE seule horloge pour la barre ET
// l'action. Avant, la barre (Reanimated) et le onLongPress du Pressable
// (minuteur d'Android) tournaient chacun de leur côté : barre pleine, rien ne
// s'ouvrait, une fois sur deux.
// `inLibrary` : le mix est déjà dans la liste « Mes mix ». Sinon, un appui simple
// ne l'enregistre que comme « ton MIX » et c'est le MAINTIEN qui l'ajoute à la
// liste : le petit texte du bouton le dit en mots simples (retour du 17/11).
function SaveButton({ disabled, onTap, onLongComplete, oneTap = false, inLibrary = false, status = null, flashTick = 0 }) {
  const haptic = useHaptic();
  const scale = useSharedValue(1);
  // La vibration de réussite est faite par le gestionnaire (une fois sûr que
  // l'action a lieu : un refus ne doit pas vibrer comme un succès).
  const hold = useHoldProgress(() => {
    if (!disabled) onLongComplete?.();
  }, SAVE_HOLD_MS, { successHaptic: false });
  // Verre, pas l'accent : le bouton Lancer à côté est l'action principale.
  const r = buttonRecipe({ variant: 'glass' });

  const fillStyle = useAnimatedStyle(() => ({
    width: `${hold.progress.value * 100}%`,
  }));
  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const confirmed = status === 'saved' || status === 'added';
  const refused = status === 'refused';
  // Le petit texte sous « Enregistrer » : des PHRASES, pas de « = » (« on dirait un
  // jeu pour enfants », 17/11), et des mots exacts. Un appui simple enregistre ton
  // MIX seulement ; l'ajout à la liste de mix est une AUTRE chose (le maintien).
  // Juste après l'appui, on dit donc franchement que le mix n'est pas dans la liste.
  let hintText = null;
  if (refused) hintText = 'Change le nom du mix';
  else if (status === 'saved') hintText = inLibrary ? null : 'Pas dans la liste de mix';
  else if (!confirmed) hintText = inLibrary ? 'Maintiens : une note' : 'Maintiens : liste de mix';

  return (
    // Contour vert qui se dessine à chaque enregistrement réussi : la
    // confirmation que « ça a bien été pris », sans quitter l'écran.
    <SaveFlashRing trigger={flashTick} radius={BUTTON_HEIGHT.lg / 2} style={styles.saveSlot}>
    <Pressable
      disabled={disabled}
      // Le doigt dérive pendant un maintien : au-delà de la tolérance par
      // défaut (quelques mm) Android annule l'appui et la barre se vide.
      // Large tolérance.
      pressRetentionOffset={{ top: 80, bottom: 80, left: 80, right: 80 }}
      onPressIn={(e) => {
        if (disabled) return;
        scale.value = withSpring(TAP_SCALE.lg, springEnergetic);
        // `oneTap` (mix qui n'est pas à moi) : un appui suffit, pas de barre de maintien.
        if (!oneTap) hold.start(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, springEnergetic);
        // Valide aussi un relâchement tout juste après la fin de la barre (voir
        // useHoldProgress) ; sinon la barre redescend.
        if (!oneTap) hold.cancel(e);
      }}
      onPress={() => {
        if (disabled) return;
        // Le maintien a déjà agi : ce tap n'est que le relâchement du doigt.
        if (hold.wasFired()) return;
        onTap?.();
      }}
      style={styles.savePress}
    >
      <Animated.View
        style={[styles.saveOuter, disabled ? styles.saveDisabled : { boxShadow: r.outer }, scaleStyle]}
      >
        <View
          style={[
            styles.saveInner,
            {
              backgroundColor: r.backgroundColor,
              borderColor: r.borderColor,
              borderWidth: r.borderWidth,
              boxShadow: r.inner,
            },
          ]}
        >
          {r.fill ? (
            <LinearGradient
              colors={r.fill}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <LinearGradient
            colors={r.sheen}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.saveSheen}
            pointerEvents="none"
          />
          <Animated.View pointerEvents="none" style={[styles.btnPrimaryFill, fillStyle]} />
          {confirmed && <AppIcon name="check" size={16} color="#1FC777" />}
          <Text
            style={[styles.saveText, { color: confirmed ? '#1FC777' : refused ? '#FF5454' : r.textColor }]}
            numberOfLines={1}
          >
            {status === 'added' ? 'Ajouté' : status === 'saved' ? 'Enregistré' : refused ? 'Nom déjà pris' : 'Enregistrer'}
          </Text>
          {!!hintText && !oneTap && (
            <Text style={[styles.btnPrimaryHint, refused && { color: '#FF5454' }]} numberOfLines={1} adjustsFontSizeToFit>
              {hintText}
            </Text>
          )}
        </View>
      </Animated.View>
    </Pressable>
    </SaveFlashRing>
  );
}

const REST_COLOR = getBlockType('rest').color;

function AddBlockSheet({ screenH, onClose, onPick, autoRestCount = 0, draftBlockCount = 0, onAutoRest }) {
  const haptic = useHaptic();
  // La feuille reste touchable pendant son animation de fermeture : sans ce
  // verrou, un double tap ajouterait deux blocs.
  const pickedRef = useRef(false);
  return (
    <BottomSheet screenH={screenH} onClose={onClose}>
      {({ close }) => (
        <View>
          <View style={sheetStyles.headerRow}>
            <View>
              <Text style={sheetStyles.kicker}>NOUVEAU BLOC</Text>
              <Text style={sheetStyles.title}>Choisis un type</Text>
            </View>
            <IconButton
              icon="close"
              size={ROUND_SIZE.sheet}
              haptic={haptic.light}
              onPress={close}
              accessibilityLabel="Fermer"
            />
          </View>

          <View style={sheetStyles.grid}>
            {BLOCK_TYPES.map((t) => (
              // Verre doux teinté du type (plus de cercle décoratif dans le coin), appui doux de l'app.
              <PressTap
                key={t.id}
                onPress={() => {
                  if (pickedRef.current) return;
                  pickedRef.current = true;
                  onPick(t.id);
                  close();
                }}
                onHapticIn={haptic.light}
                tapScale={TAP_SCALE.md}
                accessibilityLabel={`${t.name} : ${t.hint}`}
                containerStyle={sheetStyles.gridCellWrap}
                style={sheetStyles.gridCell}
              >
                <SoftFill color={t.color} level={2} />
                <View
                  style={[
                    sheetStyles.gridIcon,
                    { backgroundColor: `${t.color}22` },
                  ]}
                >
                  <AppIcon name={t.icon} size={20} color={t.color} />
                </View>
                <Text style={sheetStyles.gridName}>{t.name}</Text>
                <Text style={[sheetStyles.gridHint, { color: t.color }]}>{t.hint}</Text>
              </PressTap>
            ))}
            {/* La case libre de la grille : « Repos auto » ajoute un repos entre
                tous les blocs voisins qui n'en ont pas encore. Grisée quand il
                n'y a rien à insérer (moins de deux blocs, ou déjà tous séparés). */}
            <PressTap
              disabled={autoRestCount === 0}
              onPress={() => {
                if (pickedRef.current) return;
                pickedRef.current = true;
                onAutoRest();
                close();
              }}
              onHapticIn={haptic.light}
              tapScale={TAP_SCALE.md}
              accessibilityLabel="Repos auto : ajouter un repos entre tous les blocs"
              containerStyle={sheetStyles.gridCellWrap}
              style={[sheetStyles.gridCell, autoRestCount === 0 && { opacity: 0.4 }]}
            >
              <SoftFill color={REST_COLOR} level={2} />
              <View style={[sheetStyles.gridIcon, { backgroundColor: `${REST_COLOR}22` }]}>
                <AppIcon name="reset" size={20} color={REST_COLOR} />
              </View>
              <Text style={sheetStyles.gridName}>Repos auto</Text>
              <Text style={[sheetStyles.gridHint, { color: REST_COLOR }]}>
                {autoRestCount > 0
                  ? `+${autoRestCount} entre les blocs`
                  : draftBlockCount < 2
                    ? 'Il faut 2 blocs'
                    : 'Déjà séparés'}
              </Text>
            </PressTap>
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

// Les trois zones de la feuille d'un bloc : une seule visible à la fois (onglets `Segmented`).
const BLOCK_TABS = [
  { value: 'settings', label: 'Réglages' },
  { value: 'role', label: 'Rôle' },
  { value: 'note', label: 'Note' },
];

// Titre d'une roue : le toucher bascule entre la roue et le clavier numérique (un petit crayon le dit, une
// flèche ramène à la roue). Il remplace les trois boutons « Clavier » posés sous les roues.
function FieldLabel({ text, typing, onPress }) {
  const haptic = useHaptic();
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.selection}
      tapScale={TAP_SCALE.sm}
      hitSlop={8}
      accessibilityLabel={typing ? `${text} : revenir à la roue` : `${text} : saisir au clavier`}
      style={sheetStyles.fieldLabel}
    >
      <Text style={sheetStyles.pickerLabelInline}>{text}</Text>
      <AppIcon name={typing ? 'back' : 'edit'} size={10} color="rgba(255,255,255,0.45)" />
    </PressTap>
  );
}

// Les points de couleur d'en-tête : un par type (AMRAP, BASIC, EMOM, TABATA). Toucher un point change le type du
// bloc sans le refaire (nom, note et rôle restent). Le type en cours est cerclé ; le retoucher ne fait rien.
function TypeDots({ current, onPick }) {
  const haptic = useHaptic();
  return (
    <View style={sheetStyles.typeDots} accessibilityRole="radiogroup" accessibilityLabel="Type du bloc">
      {SWITCHABLE_BLOCK_TYPES.map((id) => {
        const t = getBlockType(id);
        const active = id === current;
        return (
          <PressTap
            key={id}
            selected={active}
            onPress={() => {
              if (!active) onPick(id);
            }}
            onHapticIn={active ? undefined : haptic.selection}
            tapScale={0.88}
            hitSlop={6}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t.name}
          >
            <View style={[sheetStyles.typeDotRing, active && { borderColor: t.color }]}>
              <View style={[sheetStyles.typeDot, { backgroundColor: t.color }]} />
            </View>
          </PressTap>
        );
      })}
    </View>
  );
}

// Champ de nom d'une seule ligne qui montre toujours le DÉBUT du texte tant qu'on ne le touche pas : sur Android, un
// nom plus long que le champ s'ouvrait sur sa fin (le curseur est posé en fin de texte). Au toucher, le champ redevient
// normal (on peut déplacer le curseur et faire défiler) ; en le quittant, il revient au début.
function StartAlignedInput(props) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...props}
      selection={focused ? undefined : { start: 0, end: 0 }}
      onFocus={(e) => {
        setFocused(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        props.onBlur?.(e);
      }}
    />
  );
}

function EditBlockSheet({ screenH, block, onClose, onUpdate }) {
  const haptic = useHaptic();
  const [labelDraft, setLabelDraft] = useState(block?.label || '');
  const [noteDraft, setNoteDraft] = useState(block?.note || '');
  const [importOpen, setImportOpen] = useState(false);
  // UNE seule zone visible à la fois (retour du 10/12 : « trop d'éléments quand on touche un bloc ») :
  // Réglages (les roues), Rôle ou Note.
  const [tab, setTab] = useState('settings');
  // Un réglage à la fois peut être tapé au clavier numérique plutôt qu'à la
  // roue : 'duration' | 'rest' | 'rounds' (null = toutes les roues).
  const [typingField, setTypingField] = useState(null);
  const toggleTyping = (field) => {
    if (typingField === field) Keyboard.dismiss();
    setTypingField((cur) => (cur === field ? null : field));
  };
  const { isPremium } = usePremium();
  const roleScrollRef = useRef(null);
  const roleRevealedFor = useRef(null);

  // (V) Même contrainte que PickerSheet : en fenêtre réduite les roues
  // passent à 3 valeurs, sinon la feuille dépasse par le haut. Les trois
  // sont côte à côte, donc c'est bien la hauteur d'une seule qui compte.
  const tall = useTallSheet();
  const wheelItems = tall ? 5 : 3;
  // En réduit, une seule rangée qui défile : trois rangées de chips feraient déborder la feuille.
  const rolesInline = !tall;
  // Hauteur fixe de la zone des onglets = celle des roues (52 dp par valeur, voir WheelPicker) + leur titre :
  // la feuille ne saute pas quand on change d'onglet.
  const bodyMin = wheelItems * 52 + 28;

  useEffect(() => {
    setLabelDraft(block?.label || '');
    setNoteDraft(block?.note || '');
    setImportOpen(false);
    setTypingField(null);
    setTab('settings');
    roleRevealedFor.current = null;
  }, [block?.id]);

  if (!block) return null;
  const type = getBlockType(block.type);
  // Le retour referme d'abord ce qui est ouvert DANS la feuille (clavier d'un réglage, liste d'import).
  const stepBack = () => {
    if (typingField) setTypingField(null);
    else if (importOpen) setImportOpen(false);
    else return false;
    return true;
  };

  const ranges = getRangesForType(block.type, block);
  // BASIC se règle comme le BASIC normal : travail libre, donc pas de roue
  // de travail, seulement le repos et les tours.
  const showWork = block.type !== 'basic';
  const showRest = block.type === 'tabata' || block.type === 'basic';
  const showRounds = block.type !== 'rest' && block.type !== 'amrap';
  const currentRole = resolveBlockRole(block);

  const pickRole = (id) => {
    haptic.selection();
    if (block.role !== id) onUpdate({ role: id });
  };

  // Le rôle choisi peut être hors champ dans la rangée qui défile (REPOS est le dernier).
  const revealRole = (id, e) => {
    if (!rolesInline || id !== currentRole || roleRevealedFor.current === block.id) return;
    roleRevealedFor.current = block.id;
    const x = e.nativeEvent.layout.x;
    roleScrollRef.current?.scrollTo({ x: Math.max(0, x - 20), animated: false });
  };

  const roleChips = BLOCK_ROLES.map((r) => (
    <RoleChip
      key={r.id}
      role={r}
      selected={r.id === currentRole}
      onPress={() => pickRole(r.id)}
      onLayout={(e) => revealRole(r.id, e)}
    />
  ));

  return (
    <BottomSheet screenH={screenH} onClose={onClose} onBack={stepBack} keyboardAware>
      {({ close }) => (
        <View>
          <View style={[sheetStyles.headerRow, { alignItems: 'center' }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              {/* Petit titre à gauche, points de type à droite : le nom garde toute la largeur dessous. */}
              <View style={sheetStyles.kickerRow}>
                <Text style={[sheetStyles.kicker, { marginBottom: 0 }]}>BLOC {type.name}</Text>
                {block.type !== 'rest' && (
                  <TypeDots
                    current={block.type}
                    onPick={(id) => {
                      const patch = blockTypePatch(block, id);
                      if (!patch) return;
                      // Un clavier numérique ouvert viserait un réglage qui n'existe peut-être plus.
                      Keyboard.dismiss();
                      setTypingField(null);
                      onUpdate(patch);
                    }}
                  />
                )}
              </View>
              <StartAlignedInput
                value={labelDraft}
                onChangeText={(v) => {
                  setLabelDraft(v);
                  onUpdate({ label: v });
                }}
                style={sheetStyles.titleInput}
                maxLength={32}
                selectionColor={type.color}
                placeholder="Nom du bloc"
                placeholderTextColor="rgba(255,255,255,0.30)"
              />
            </View>
            <IconButton
              icon="close"
              size={ROUND_SIZE.sheet}
              haptic={haptic.light}
              onPress={close}
              accessibilityLabel="Fermer"
            />
          </View>

          <View style={sheetStyles.tabsWrap}>
            <Segmented
              options={BLOCK_TABS}
              value={tab}
              color={type.color}
              accessibilityLabel="Réglages du bloc"
              onChange={(v) => {
                if (v === tab) return;
                haptic.selection();
                Keyboard.dismiss();
                setTypingField(null);
                setImportOpen(false);
                if (v === 'role') roleRevealedFor.current = null;
                setTab(v);
              }}
            />
          </View>

          {/* Une seule zone à la fois, sur une hauteur fixe. */}
          <View style={[sheetStyles.tabBody, { minHeight: bodyMin }]}>
            {tab === 'settings' && (
              <View style={sheetStyles.pickersRow}>
                {showWork && (
                  <View style={sheetStyles.pickerCol}>
                    <FieldLabel
                      text={
                        block.type === 'rest' ? 'DURÉE'
                          : block.type === 'amrap' ? 'DURÉE'
                          : block.type === 'emom' ? 'INTERVALLE'
                          : 'TRAVAIL'
                      }
                      typing={typingField === 'duration'}
                      onPress={() => toggleTyping('duration')}
                    />
                    {typingField === 'duration' ? (
                      // Durée tapée au clavier numérique. Seule une valeur valide
                      // remplace le réglage du bloc.
                      block.type === 'amrap' ? (
                        <DurationKeypad
                          seconds={block.duration}
                          withSeconds
                          minTotalSeconds={10}
                          maxMinutes={60}
                          color={type.color}
                          onChange={(total, valid) => {
                            if (valid) onUpdate({ duration: total });
                          }}
                        />
                      ) : (
                        <View style={[sheetStyles.typingBox, { height: wheelItems * 52 }]}>
                          <NumberKeypad
                            value={block.duration}
                            min={block.type === 'emom' ? 10 : 5}
                            max={block.type === 'rest' ? 600 : 300}
                            unit="s"
                            color={type.color}
                            compact
                            onChange={(n, valid) => {
                              if (valid) onUpdate({ duration: n });
                            }}
                          />
                        </View>
                      )
                    ) : (
                      <WheelPicker
                        values={ranges.duration}
                        selectedValue={block.duration}
                        type="seconds"
                        accentColor={type.color}
                        onChange={(v) => onUpdate({ duration: v })}
                        visibleItems={wheelItems}
                      />
                    )}
                  </View>
                )}

                {showRest && (
                  <View style={sheetStyles.pickerCol}>
                    <FieldLabel text="REPOS" typing={typingField === 'rest'} onPress={() => toggleTyping('rest')} />
                    {typingField === 'rest' ? (
                      <View style={[sheetStyles.typingBox, { height: wheelItems * 52 }]}>
                        <NumberKeypad
                          value={block.rest || 0}
                          min={5}
                          max={block.type === 'basic' ? 600 : 300}
                          unit="s"
                          color={type.color}
                          compact
                          onChange={(n, valid) => {
                            if (valid) onUpdate({ rest: n });
                          }}
                        />
                      </View>
                    ) : (
                      <WheelPicker
                        values={ranges.rest}
                        selectedValue={block.rest || 0}
                        type="seconds"
                        accentColor={type.color}
                        onChange={(v) => onUpdate({ rest: v })}
                        visibleItems={wheelItems}
                      />
                    )}
                  </View>
                )}

                {showRounds && (
                  <View style={sheetStyles.pickerCol}>
                    <FieldLabel text="TOURS" typing={typingField === 'rounds'} onPress={() => toggleTyping('rounds')} />
                    {typingField === 'rounds' ? (
                      <View style={[sheetStyles.typingBox, { height: wheelItems * 52 }]}>
                        <NumberKeypad
                          value={block.rounds || 1}
                          min={1}
                          max={30}
                          color={type.color}
                          compact
                          onChange={(n, valid) => {
                            if (valid) onUpdate({ rounds: n });
                          }}
                        />
                      </View>
                    ) : (
                      <WheelPicker
                        values={ranges.rounds}
                        selectedValue={block.rounds || 1}
                        type="rounds"
                        accentColor={type.color}
                        onChange={(v) => onUpdate({ rounds: v })}
                        visibleItems={wheelItems}
                      />
                    )}
                  </View>
                )}
              </View>
            )}

            {tab === 'role' &&
              (rolesInline ? (
                // "handled" : clavier ouvert, un tap sur une pastille la choisit
                // au lieu de seulement fermer le clavier.
                <ScrollView
                  ref={roleScrollRef}
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  style={sheetStyles.roleScroll}
                  contentContainerStyle={sheetStyles.roleScrollContent}
                >
                  {roleChips}
                </ScrollView>
              ) : (
                <View style={sheetStyles.roleWrap}>{roleChips}</View>
              ))}

            {/* Note libre : quelle séance/quel exercice ce bloc contient — la
                seule information "avant le lancement" qu'un MIX porte, puisqu'il
                se lance directement depuis Home (v15.0.0, voir CLAUDE.md). */}
            {tab === 'note' && (
              <View>
                {importOpen ? (
                  <PlanningImportPicker
                    accentColor={type.color}
                    onPick={(text) => {
                      if (!text) return;
                      haptic.success();
                      const merged = noteDraft.trim() ? `${noteDraft.trim()}\n${text}` : text;
                      const clamped = merged.slice(0, MAX_BLOCK_NOTE_LENGTH);
                      setNoteDraft(clamped);
                      onUpdate({ note: clamped });
                      setImportOpen(false);
                    }}
                  />
                ) : (
                  <TextInput
                    value={noteDraft}
                    onChangeText={(v) => {
                      const clamped = v.slice(0, MAX_BLOCK_NOTE_LENGTH);
                      setNoteDraft(clamped);
                      onUpdate({ note: clamped });
                    }}
                    style={sheetStyles.noteInput}
                    multiline
                    maxLength={MAX_BLOCK_NOTE_LENGTH}
                    placeholder="Ex : Pompes 3x15, Dips 3x12…"
                    placeholderTextColor="rgba(255,255,255,0.30)"
                    selectionColor={type.color}
                    textAlignVertical="top"
                  />
                )}
                {/* Le planning est une fonction Premium : sans lui, pas d'import. */}
                {isPremium && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={importOpen ? 'back' : 'calendar'}
                    label={importOpen ? 'Annuler' : 'Importer depuis le Planning'}
                    onPress={() => setImportOpen((v) => !v)}
                    style={sheetStyles.noteImportBtn}
                  />
                )}
              </View>
            )}
          </View>

          <Button
            variant="accent"
            color={type.color}
            fullWidth
            label="OK"
            haptic={haptic.light}
            onPress={close}
            style={sheetStyles.doneCta}
          />
        </View>
      )}
    </BottomSheet>
  );
}

// Pioche un bloc du Planning (jour -> bloc) et renvoie son contenu formaté en
// texte, pour remplir la note d'un bloc MIX sans tout retaper (v15.0.0).
// Chargement paresseux : seulement à l'ouverture, pas à chaque édition de bloc.
function PlanningImportPicker({ accentColor, onPick }) {
  const haptic = useHaptic();
  const [planning, setPlanning] = useState(null);
  const [dayKey, setDayKey] = useState(null);

  useEffect(() => {
    let alive = true;
    loadPlanning().then((p) => {
      if (!alive) return;
      setPlanning(p);
      const firstDay = DAYS.find((d) => dayHasImportable(p[d.key]));
      setDayKey(firstDay?.key ?? null);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!planning) {
    return <Text style={sheetStyles.importEmpty}>Chargement…</Text>;
  }

  const daysWithBlocks = DAYS.filter((d) => dayHasImportable(planning[d.key]));

  if (daysWithBlocks.length === 0) {
    return (
      <Text style={sheetStyles.importEmpty}>
        Ton Planning ne contient pas encore d'exercices à importer.
      </Text>
    );
  }

  const dayBlocks = (dayKey ? planning[dayKey]?.blocks || [] : []).filter(
    (b) => (b.tags?.length || 0) > 0
  );

  return (
    <View style={sheetStyles.importPicker}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={sheetStyles.importDayRow}
      >
        {daysWithBlocks.map((d) => {
          const selected = d.key === dayKey;
          return (
            <Chip
              key={d.key}
              label={d.short}
              size="sm"
              color={accentColor}
              selected={selected}
              onPress={() => setDayKey(d.key)}
            />
          );
        })}
      </ScrollView>

      <View style={sheetStyles.importBlockList}>
        {dayBlocks.map((b) => (
          <PressTap
            key={b.id}
            onPress={() => onPick(formatBlockAsText(b))}
            onHapticIn={haptic.light}
            tapScale={TAP_SCALE.md}
            accessibilityLabel={`${b.name || 'Bloc'}, ${b.tags.length} exercice${b.tags.length > 1 ? 's' : ''}`}
            style={sheetStyles.importBlockRow}
          >
            <Text style={sheetStyles.importBlockName} numberOfLines={1}>
              {b.name || 'Bloc'}
            </Text>
            <Text style={sheetStyles.importBlockCount}>
              {b.tags.length} exercice{b.tags.length > 1 ? 's' : ''}
            </Text>
          </PressTap>
        ))}
      </View>
    </View>
  );
}

const dayHasImportable = (day) => (day?.blocks || []).some((b) => (b.tags?.length || 0) > 0);

const formatTotalShort = (s) => formatSpan(s);

const styles = StyleSheet.create({
  safe: { flex: 1 },

  // UN seul titre (le petit libellé « BUILDER MIX » en double a disparu), comme sur Mix et Partage.
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.sm,
  },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    letterSpacing: -0.4,
    color: '#FFFFFF',
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  listWrap: {
    flex: 1,
  },
  listInner: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: SPACE.xl,
    // Place sous la brume du haut (lib/softEdge.js).
    paddingTop: SOFT_EDGE_ROOM,
    paddingBottom: SPACE.xl,
  },
  // Entrées « Publier » / « Parcourir le fil » au bas de la liste des blocs.
  feedLinks: {
    gap: SPACE.lg,
    marginTop: SPACE.xl,
  },

  // Bandeau « MIX PUBLIÉ / APERÇU / LECTURE SEULE » : verre doux teinté du violet du mode MIX (SoftFill posé
  // dedans), aucune couleur nouvelle et plus de trait dur.
  pubBanner: {
    marginTop: SPACE.sm,
    marginBottom: SPACE.xl,
    padding: SPACE.xl,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  pubBannerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginBottom: SPACE.sm,
  },
  pubBannerKicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.6,
    color: ACCENT,
  },
  pubBannerText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.72)',
  },
  pubBannerBtn: {
    alignSelf: 'flex-start',
    marginTop: SPACE.lg,
  },
  pubBannerLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.6,
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.xl,
    marginBottom: SPACE.md,
  },
  pubBannerChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.md,
  },
  pubBannerFeedback: {
    fontFamily: fonts.sansSemibold,
    fontSize: 13,
    lineHeight: 19,
    marginTop: SPACE.md,
  },

  hero: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 4,
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.xl,
    gap: SPACE.md,
  },
  heroLeft: { flex: 1, minWidth: 0 },
  heroKickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginBottom: SPACE.sm,
  },
  heroKicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: ACCENT,
  },
  // Pastille du code couleur : un rond plein de la teinte choisie, ou un rond de verre tant qu'aucune n'est
  // posée (plus de pointillé ni de contour).
  heroSwatch: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  heroSwatchEmpty: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  heroNote: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: 6,
  },
  heroName: {
    color: '#FFFFFF',
    fontFamily: fonts.sansExtraBold,
    fontSize: 28,
    letterSpacing: -0.7,
    padding: 0,
    margin: 0,
    lineHeight: 32,
  },
  heroMeta: {
    fontFamily: fonts.sansSemibold,
    fontSize: 11,
    color: 'rgba(255,255,255,0.50)',
    marginTop: 6,
  },
  heroRight: {
    alignItems: 'flex-end',
  },
  heroDurLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.5,
    color: 'rgba(255,255,255,0.50)',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  heroDurValue: {
    fontFamily: fonts.display,
    fontSize: 38,
    letterSpacing: -1.5,
    // Piège n° 15 : pas de lineHeight ≤ fontSize sur la police des chiffres (le glyphe dépasse sa boîte) : × 1,18.
    lineHeight: 45,
    includeFontPadding: false,
    color: '#FFFFFF',
  },
  heroDurSep: {
    color: 'rgba(255,255,255,0.40)',
  },

  timeline: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    gap: 2,
    marginBottom: 24,
  },
  timelineEmpty: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 4,
  },
  timelineSeg: {
    height: '100%',
    borderRadius: 2,
  },

  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
    marginBottom: SPACE.lg,
    paddingHorizontal: 4,
  },
  sectionHeadText: {
    flexShrink: 1,
    gap: 4,
  },
  sectionTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    textTransform: 'uppercase',
  },
  sectionHint: {
    fontFamily: fonts.sansMedium,
    fontSize: 10,
    color: 'rgba(255,255,255,0.50)',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    // Verre doux : le fond est le dégradé posé dans la ligne, sans bordure.
    borderRadius: 24,
    boxShadow: SURFACE_HIGHLIGHT,
    padding: SPACE.lg,
    overflow: 'hidden',
    minHeight: 84,
  },
  rowNarrow: { gap: SPACE.md, padding: SPACE.md },
  // Bloc qu'on est en train de déplacer : un fond violet plus marqué et une lueur douce (plus de trait violet dur).
  rowActive: {
    backgroundColor: 'rgba(149,117,255,0.18)',
    boxShadow: '0 14px 30px -14px rgba(149,117,255,0.65)',
  },
  rowIndex: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIndexText: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
    includeFontPadding: false,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
  },
  rowInfoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 3,
  },
  rowBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  rowBadgeText: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.6,
  },
  rowLabel: {
    flex: 1,
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.10)',
    flexShrink: 0,
  },
  roleBadgeText: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1.1,
    color: 'rgba(255,255,255,0.78)',
    textTransform: 'uppercase',
  },
  rowSubtitle: {
    flexShrink: 1,
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
  },
  rowNoteWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  rowNote: {
    flex: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.45)',
  },
  iconAction: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragHandle: {
    width: 28,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // L'interligne (10) n'est PAS une marge : une marge est hors du Swipeable, donc
  // sur le vide entre deux blocs seul le geste de glisser-déposer de la liste
  // recevait le doigt et bloquait le défilement (retour du 08/12). Il vit
  // maintenant dans `rowGap` (dedans), comme le bloc lui-même.
  swipeWrap: {
    overflow: 'hidden',
  },
  rowGap: {
    paddingBottom: SPACE.lg,
  },
  // Zone qui se découvre quand on glisse un bloc vers la gauche : la pastille ronde est centrée sur la rangée
  // (marginBottom = l'écart sous la rangée), sans fond plein ni coins droits.
  swipeDelete: {
    marginBottom: SPACE.lg,
    width: 72,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },


  bottomBar: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: BOTTOM_GAP,
    // Pas de fond : une bande noire opaque ne suit pas le dégradé de la page (coupure nette vue le
    // 08/12). La liste s'efface en douceur au-dessus (fadingEdgeLength).
    backgroundColor: 'transparent',
  },
  bottomActions: {
    flexDirection: 'row',
    gap: SPACE.md,
    marginTop: SPACE.lg,
  },
  saveSlot: {
    flex: 1,
  },
  // Dans SaveFlashRing (hauteur = celle du bouton) : jamais de flex ici, une
  // base nulle écraserait le bouton (piège n°14).
  savePress: {
    alignSelf: 'stretch',
  },
  toastLayer: {
    position: 'absolute',
    left: SPACE.xl,
    right: SPACE.xl,
    height: 52,
    zIndex: 50,
  },
  // Lancer : plus large que Enregistrer (flex 1.35 contre 1).
  launchSlot: {
    flex: 1.35,
  },
  saveOuter: {
    height: BUTTON_HEIGHT.lg,
    borderRadius: BUTTON_HEIGHT.lg / 2,
  },
  saveDisabled: {
    opacity: 0.38,
  },
  // paddingBottom : remonte un peu « Enregistrer » pour laisser respirer
  // l'indice « Maintiens 2s » posé en bas de la capsule.
  saveInner: {
    flex: 1,
    borderRadius: BUTTON_HEIGHT.lg / 2,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingBottom: 8,
  },
  saveSheen: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: '55%',
  },
  saveText: {
    fontFamily: fonts.sansExtraBold,
    fontSize: BUTTON_FONT.lg,
    letterSpacing: -0.1,
    includeFontPadding: false,
  },
  btnPrimaryFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  // Bornée par la capsule arrondie : la phrase rétrécit au lieu d'être coupée par son bord.
  btnPrimaryHint: {
    position: 'absolute',
    left: 12,
    right: 12,
    textAlign: 'center',
    bottom: 4,
    color: 'rgba(255,255,255,0.65)',
    fontFamily: fonts.sansMedium,
    fontSize: 9,
    letterSpacing: 0.6,
  },
});

// La coquille (voile, poignée, fond opaque) vient de BottomSheet.
const sheetStyles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACE.xl,
  },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: SPACE.sm,
  },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.xs,
  },
  typeDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  // Cercle de 26 dp : le contour (transparent tant que le type n'est pas le bon) évite que la rangée saute.
  typeDotRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  titleInput: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.5,
    padding: 0,
    margin: 0,
    textAlign: 'left',
    includeFontPadding: false,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: SPACE.md,
    rowGap: SPACE.lg,
  },
  gridCellWrap: {
    width: '48%',
  },
  // Verre doux teinté du type de bloc (SoftFill posé dedans) : plus de fond plein, de bordure ni de cercle dans le coin.
  gridCell: {
    minHeight: 124,
    padding: SPACE.lg,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  gridIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACE.lg,
  },
  gridName: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 16,
    color: '#FFFFFF',
    letterSpacing: -0.3,
    marginBottom: SPACE.xs,
  },
  gridHint: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },

  // Onglets Réglages / Rôle / Note : un seul groupe visible à la fois, sur une hauteur fixe.
  tabsWrap: {
    marginBottom: SPACE.xl,
  },
  tabBody: {
    marginBottom: SPACE.xl,
  },
  roleWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.md,
  },
  roleScroll: {
    flexGrow: 0,
    marginHorizontal: -20,
  },
  roleScrollContent: {
    paddingHorizontal: 20,
    gap: 6,
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  roleChipOn: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
  },
  roleChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.1,
    color: 'rgba(255,255,255,0.72)',
    textTransform: 'uppercase',
  },
  roleChipTextOn: {
    color: '#0A0A0A',
  },

  pickersRow: {
    flexDirection: 'row',
    gap: 4,
  },
  pickerCol: {
    flex: 1,
    alignItems: 'center',
  },
  // Clavier numérique d'une colonne : même hauteur que la roue, centré dessus (la saisie tombe au niveau de la valeur
  // choisie des autres roues, pas collée sous le titre).
  typingBox: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Titre d'une roue, touchable : bascule roue ↔ clavier numérique.
  fieldLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: SPACE.sm,
  },
  pickerLabelInline: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.45)',
  },
  doneCta: {
    marginTop: SPACE.sm,
  },

  // Champ de la note : fond doux sans contour (même champ que « Nouveau mix »), assez haut pour écrire.
  noteInput: {
    minHeight: 120,
    maxHeight: 160,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.07)',
    boxShadow: SURFACE_HIGHLIGHT,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: '#FFFFFF',
  },
  noteImportBtn: {
    alignSelf: 'flex-start',
    marginTop: SPACE.md,
  },
  importEmpty: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
    paddingVertical: SPACE.lg,
  },
  importPicker: {
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.055)',
    padding: SPACE.lg,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  importDayRow: {
    gap: SPACE.md,
    paddingBottom: SPACE.lg,
  },
  importBlockList: {
    gap: SPACE.md,
  },
  importBlockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.lg,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  importBlockName: {
    flex: 1,
    fontFamily: fonts.sansSemibold,
    fontSize: 12.5,
    color: '#FFFFFF',
    paddingRight: 8,
  },
  importBlockCount: {
    fontFamily: fonts.monoRegular,
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.50)',
  },

});

export default MixBuilder;
