import React, { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { BlurTargetView } from 'expo-blur';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import MixPill from '../components/common/MixPill';
import TrophyDetailSheet from '../components/common/TrophyDetailSheet';
import DisciplineSheet from '../components/common/DisciplineSheet';
import MixPublicSheet from '../components/common/MixPublicSheet';
import MixShareSheet from '../components/common/MixShareSheet';
import ConfirmSheet from '../components/common/ConfirmSheet';
import PseudoSheet from '../components/common/PseudoSheet';
import BodyWeightSheet from '../components/common/BodyWeightSheet';
import MaxLoadSheet from '../components/common/MaxLoadSheet';
import ProfileSkeleton from '../components/screens/ProfileSkeleton';
import ProfileTabSkeleton from '../components/screens/ProfileTabSkeleton';
import { SkeletonLayer } from '../components/common/Skeleton';
import useTabSwap from '../hooks/useTabSwap';
import WipeReveal from '../components/common/WipeReveal';
import RevealBox from '../components/common/RevealBox';
import ScrollReveal, { ScrollRevealGroup, ScrollRevealScope } from '../components/common/ScrollReveal';
import ProfileHeader from '../components/screens/ProfileHeader';
import ProfileAccount from '../components/screens/ProfileAccount';
import ProfileAnalytics from '../components/screens/ProfileAnalytics';
import ProfileMaxLoad from '../components/screens/ProfileMaxLoad';
import ProfileBody from '../components/screens/ProfileBody';
import ProfileWeight from '../components/screens/ProfileWeight';
import ProfileStrength from '../components/screens/ProfileStrength';
import ProfileMixShare from '../components/screens/ProfileMixShare';
import ProfileGamification from '../components/screens/ProfileGamification';
import ProfileSeasonRow from '../components/screens/ProfileSeasonRow';
import { useTimers } from '../contexts/TimersContext';
import { useAuth } from '../contexts/AuthContext';
import { usePremium } from '../hooks/usePremium';
import { denyPremium } from '../hooks/usePremiumGate';
import { gatePromptText } from '../lib/premiumFeatures';
import { useScreenReady } from '../hooks/useScreenReady';
import { haptic } from '../hooks/useHaptic';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import { loadTrophyEvaluation } from '../lib/trophyLoader';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  loadProfile,
  saveProfile,
  formatMemberSince,
  initialsOf,
  validatePseudo,
  DEFAULT_PSEUDO,
} from '../lib/profile';
import { computeProfileStats } from '../lib/profileStats';
import { computeLevel, displayLevel, LEVEL_MAX_KEY } from '../lib/levelShape';
import ProfileLevel from '../components/screens/ProfileLevel';
import ProfileWeek from '../components/screens/ProfileWeek';
import ProfileGlow from '../components/screens/ProfileGlow';
import { useProfileStill } from '../components/screens/profileMotion';
import BioSheet from '../components/common/BioSheet';
import { pickProfileAccent, sessionsToNextLevel, buildWeek } from '../lib/profileLookShape';
import { setCurtainAccent } from '../lib/pageCurtain';
import ProfilePublicCard from '../components/screens/ProfilePublicCard';
import ShareBlock, { SHARE_RESERVE_BARE } from '../components/screens/ShareBlock';
import ShareEditBar from '../components/screens/ShareEditBar';
import { ModeToggle } from '../components/screens/ProfileActivity';
import { getActivityFloat, subscribeActivityFloat } from '../lib/activityFloat';
import ProfilePeopleRow from '../components/screens/ProfilePeopleRow';
import ProfileLeaderboard, { LEADERBOARD_SHOWN_OWN, LEADERBOARD_SHOWN_VISIT } from '../components/screens/ProfileLeaderboard';
import ProfileSharedMixes from '../components/screens/ProfileSharedMixes';
import HandleSheet from '../components/common/HandleSheet';
import { useMyHandle } from '../hooks/useMyHandle';
import { suggestHandle } from '../lib/handleShape';
import ProfileTabs from '../components/screens/ProfileTabs';
import { ProfileTitleButton, ProfileTitlePanel, useTitleLive } from '../components/screens/ProfileTitleMenu';
import ActivityFocus from '../components/screens/ActivityFocus';
import { STACK_GAP } from '../components/screens/profileTheme';
import ShowcaseSheet from '../components/common/ShowcaseSheet';
import { usePublicProfile } from '../hooks/usePublicProfile';
import { countIncomingRequests } from '../lib/follows';
import { unlockedTrophyChoices, isBlockOn, anyBlockOn } from '../lib/publicProfileShape';
import { buildActivityViews } from '../lib/activityViews';
import { canAddActivity, activityBlockKey, activityIdOfBlock, packActivityViews, packExtraShares, sanitizeActivityIds } from '../lib/activityShareShape';
import { loadHistory } from '../lib/history';
import { loadBodyWeights, addBodyWeight, removeBodyWeight } from '../lib/bodyWeight';
import { loadMaxLoad, saveMaxLoad } from '../lib/maxLoad';
import { loadLoadHistory } from '../lib/loadHistory';
import { claimPseudo, PSEUDO_TAKEN_TEXT } from '../lib/pseudos';
import { SOFT_EDGE } from '../lib/softEdge';
import { AnimatedSoftScrollView } from '../components/common/SoftScroll';

/**
 * Hub Profil — remplace l'accès direct aux Paramètres depuis l'accueil.
 * Données réelles : profil persisté, historique, disciplines, stats calculées.
 */
function ProfileContent() {
  const router = useRouter();
  // Marges de sécurité lues côté JS (connues dès le premier rendu) au lieu du
  // SafeAreaView natif : celui-ci appliquait sa marge un instant APRÈS le
  // premier affichage d'un écran, la page « montait » puis redescendait.
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const { timers, currentMix, library } = useTimers();
  const { isPremium, loaded: premiumLoaded } = usePremium();
  const { user, signOut, updateDisplayName, hydrated: authHydrated } = useAuth();
  const blurTargetRef = useRef(null);

  const [profile, setProfile] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [disciplineSheet, setDisciplineSheet] = useState(false);
  const [publicMixSheet, setPublicMixSheet] = useState(false);
  // Mix proposé à la publication depuis le Profil (null = feuille fermée).
  const [publishMixSheet, setPublishMixSheet] = useState(null);
  const [feedRefresh, setFeedRefresh] = useState(0);
  const [ownMixesSheet, setOwnMixesSheet] = useState(false);
  // Trophées (lib/trophyLoader.js) : le résumé du Profil et la fiche ouverte au toucher.
  const [trophyEval, setTrophyEval] = useState(null);
  const [trophySheet, setTrophySheet] = useState(null); // null | { state, tierIndex }
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  // Rubrique affichée (components/screens/ProfileTabs.js) : me | stats | community.
  const [tab, setTab] = useState('me');
  // Changement de rubrique doux : `swap.shown` = la rubrique dont le contenu est monté.
  const swap = useTabSwap(tab);
  // Anti-spam des rubriques (10/12/2026) : tant qu'un changement de rubrique est en cours (squelette, montage,
  // fonte), les appuis rapides ne relancent pas tout ; seule la DERNIÈRE rubrique demandée est jouée ensuite.
  const pendingTab = React.useRef(null);
  const requestTab = React.useCallback(
    (id) => {
      if (swap.swapping) {
        pendingTab.current = id;
        return;
      }
      pendingTab.current = null;
      setTab(id);
    },
    [swap.swapping]
  );
  React.useEffect(() => {
    if (swap.swapping || pendingTab.current == null) return;
    const next = pendingTab.current;
    pendingTab.current = null;
    if (next !== tab) setTab(next);
  }, [swap.swapping, tab]);
  const activityFloat = useSyncExternalStore(subscribeActivityFloat, getActivityFloat);
  // Demandes pour me suivre (pastille de « Trouver des sportifs »), relues à chaque retour.
  const [requestCount, setRequestCount] = useState(0);
  // Profil public : feuille de la vitrine et confirmation du retrait.
  const [showcaseSheet, setShowcaseSheet] = useState(false);
  const [removePublicConfirm, setRemovePublicConfirm] = useState(false);
  const [pseudoSheet, setPseudoSheet] = useState(null); // null | 'edit' | 'welcome' | 'taken'
  const [handleSheet, setHandleSheet] = useState(false); // feuille « Ton identifiant » (@Yming)
  const myHandle = useMyHandle(user?.id);
  const [bioSheet, setBioSheet] = useState(false);
  // Suivi du poids (local) : lu avec le reste, pour que la hauteur de la page
  // soit connue avant de montrer le contenu (voir ProfileSkeleton).
  const [weights, setWeights] = useState([]);
  // Historique long des charges (local, lib/loadHistory.js) : courbe « Progression » de la rubrique Stats.
  const [loadRows, setLoadRows] = useState([]);
  const [weightSheet, setWeightSheet] = useState(false);
  const [maxLoad, setMaxLoad] = useState(null);
  const [maxLoadSheet, setMaxLoadSheet] = useState(false);
  const nameSyncedForRef = useRef(null);

  // Chargement en deux temps : un SQUELETTE d'abord (blocs gris qui respirent),
  // le vrai contenu ensuite. Avant, l'écran montait d'un coup tout son arbre
  // lourd (graphiques, flou, anneau) PENDANT l'animation d'ouverture — d'où le
  // petit gel — et montrait d'abord des valeurs par défaut (« Athlète », des
  // zéros) avant les vraies. Le contenu réel n'apparaît que lorsque les données
  // sont lues ET que la transition d'écran est terminée, avec un fondu depuis
  // le squelette. Aux retours sur l'écran (depuis les Paramètres…), on
  // rafraîchit les données sans remontrer le squelette.
  //
  // « Prêt » = tout ce qui peut changer la HAUTEUR de la page est connu : le
  // profil et l'historique lus, la transition d'écran finie, l'état de la
  // connexion (la carte « Se connecter » n'existe que sans compte, ~110 px) et
  // le réglage Premium (l'analyse avancée n'a pas la même forme verrouillée ou
  // non). Sans ça, la page changeait de taille après coup : trop haute quelques
  // secondes, puis elle « redescendait ». Une minuterie de sécurité (1,5 s)
  // évite qu'un état lent bloque l'écran sur le squelette.
  const [dataLoaded, setDataLoaded] = useState(false);
  // Plus haut niveau déjà atteint (lib/levelShape.js) : ne redescend jamais.
  const [storedMaxLevel, setStoredMaxLevel] = useState(1);
  // Le mécanisme (squelette → contenu en fondu, minuterie de sécurité) est celui
  // de tous les écrans : hooks/useScreenReady.js.
  const { ready, skeletonGone, wipe } = useScreenReady({
    dataReady: dataLoaded,
    // La ligne « @identifiant » de l'en-tête arrive avec le compte : on attend qu'elle soit connue pour que la page n'ait
    // plus à grandir de ~24 dp après l'apparition du contenu (la minuterie de sécurité lève l'attente si elle traîne).
    softReady: premiumLoaded && authHydrated && myHandle.status !== 'loading',
  });
  // Le halo de couleur remonte moins vite que la page (léger effet de profondeur) et s'estompe
  // un peu quand on descend. Calculé sur le fil d'interface, rien ne se redessine côté JS.
  const still = useProfileStill();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  // Boîtes qui se révèlent au fil du doigt (components/common/ScrollReveal.js, effet E24) : le même défilement, plus la
  // hauteur visible de la liste.
  const listH = useSharedValue(0);
  const revealScroll = useMemo(() => ({ scrollY, viewH: listH }), [scrollY, listH]);
  // Titre cliquable une fois les rubriques sorties de l'écran (components/screens/ProfileTitleMenu.js).
  const tabsThreshold = useSharedValue(0);
  const titleLive = useTitleLive(scrollY, tabsThreshold);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuSV = useSharedValue(0);
  const glowParallax = useAnimatedStyle(() => {
    const y = Math.max(0, Math.min(scrollY.value, 700));
    return still
      ? { opacity: 1 }
      : { opacity: 1 - (y / 700) * 0.45, transform: [{ translateY: -y * 0.35 }] };
  });

  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;
      (async () => {
        const [prof, hist, kgs, trophies, maxRaw, loads, best] = await Promise.all([
          loadProfile(),
          loadHistory(),
          loadBodyWeights(),
          loadTrophyEvaluation(),
          AsyncStorage.getItem(LEVEL_MAX_KEY).catch(() => null),
          loadLoadHistory(),
          loadMaxLoad(),
        ]);
        if (cancelled) return;
        setProfile(prof);
        setSessions(hist);
        setStoredMaxLevel(Math.max(1, Number(maxRaw) || 1));
        setWeights(kgs);
        setLoadRows(loads);
        setMaxLoad(best);
        setTrophyEval(trophies);
        setDataLoaded(true);
      })();
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const userIdForFollow = user?.id ?? null;
  useFocusEffect(
    React.useCallback(() => {
      if (!userIdForFollow) {
        setRequestCount(0);
        return undefined;
      }
      let cancelled = false;
      countIncomingRequests(userIdForFollow).then((res) => {
        if (!cancelled && res.ok) setRequestCount(res.count);
      });
      return () => {
        cancelled = true;
      };
    }, [userIdForFollow])
  );

  // Persister les disciplines quand elles changent
  const handleDisciplinesChange = async (newIds) => {
    if (profile) {
      const updated = await saveProfile({ ...profile, disciplineIds: newIds });
      setProfile(updated);
    }
  };

  // Nom du compte ↔ nom du Profil (une fois par connexion) : sur un nouveau
  // téléphone le nom du compte est repris ; sinon le nom local part sur le
  // compte ; sans aucun nom, on le demande une seule fois.
  React.useEffect(() => {
    if (!user || !profile || nameSyncedForRef.current === user.id) return;
    nameSyncedForRef.current = user.id;
    const meta = validatePseudo(user.user_metadata?.display_name);
    const localIsDefault = profile.pseudo === DEFAULT_PSEUDO;
    (async () => {
      // Un pseudo est UNIQUE entre comptes (anti-usurpation) : on le réserve à la
      // connexion ; s'il est déjà pris par un autre, on redemande un autre nom.
      if (meta.ok && localIsDefault) {
        const claim = await claimPseudo(user.id, meta.value);
        if (claim.reason === 'taken') {
          setPseudoSheet('taken');
          return;
        }
        setProfile(await saveProfile({ ...profile, pseudo: meta.value }));
      } else if (!meta.ok && !localIsDefault) {
        const claim = await claimPseudo(user.id, profile.pseudo);
        if (claim.reason === 'taken') {
          setPseudoSheet('taken');
          return;
        }
        updateDisplayName(profile.pseudo).catch(() => {});
      } else if (meta.ok && !localIsDefault) {
        // Le compte ET le Profil ont déjà un nom : on le réserve quand même (sinon la ligne de la
        // table des pseudos manque et le profil public est introuvable : sa fiche joint cette table).
        const claim = await claimPseudo(user.id, profile.pseudo);
        if (claim.reason === 'taken') {
          setPseudoSheet('taken');
          return;
        }
        if (meta.value !== profile.pseudo) updateDisplayName(profile.pseudo).catch(() => {});
      } else if (!meta.ok && localIsDefault) {
        const asked = await AsyncStorage.getItem('flexTimer_namePrompted');
        if (asked !== user.id) {
          await AsyncStorage.setItem('flexTimer_namePrompted', user.id);
          setPseudoSheet('welcome');
        }
      }
    })();
  }, [user, profile, updateDisplayName]);

  const handlePseudoSubmit = async (name) => {
    if (!profile) return { ok: true };
    // Connecté : le nom doit être libre (unique entre comptes). Sans compte, ou
    // si la base n'est pas joignable, il reste local comme avant.
    if (user) {
      const claim = await claimPseudo(user.id, name);
      if (claim.reason === 'taken') return { ok: false, reason: PSEUDO_TAKEN_TEXT };
    }
    setProfile(await saveProfile({ ...profile, pseudo: name }));
    if (user) updateDisplayName(name).catch(() => {});
    return { ok: true };
  };

  // Description libre (BioSheet) : locale, comme le reste du profil.
  const handleBioSubmit = async (bio) => {
    if (!profile) return;
    setProfile(await saveProfile({ ...profile, bio }));
  };

  // « Publier un de mes mix » (règle des trois fois) : on propose le MIX courant,
  // sinon le premier mix enregistré qui a des blocs (la feuille permet d'en
  // choisir un autre). Rien à publier → la page Mix et Partage, qui propose d'en
  // créer un. Un aperçu venu du fil n'est pas à moi : jamais proposé.
  const handlePublishMix = () => {
    const candidate =
      currentMix?.blocks?.length && !currentMix.isPreview
        ? currentMix
        : library.find((m) => m.blocks?.length) || null;
    if (!candidate) {
      router.push('/mix-hub');
      return;
    }
    setPublishMixSheet(candidate);
  };

  // Calculer les vraies stats — seulement une fois l'écran prêt : ce calcul
  // parcourt tout l'historique, il n'a pas à se jouer pendant la transition.
  const stats = useMemo(
    () => computeProfileStats(ready ? sessions : [], timers),
    [ready, sessions, timers]
  );

  // Niveau : calculé sur l'historique prêt ; le plus haut atteint est gardé.
  const levelCalc = useMemo(
    () => computeLevel(ready ? sessions : [], storedMaxLevel),
    [ready, sessions, storedMaxLevel]
  );
  const levelView = useMemo(
    () => displayLevel(levelCalc.xp, levelCalc.maxLevel),
    [levelCalc]
  );
  // Style « Ta couleur » (08/12/2026) : le Profil prend la couleur du mode le plus joué
  // (blanc sans aucune séance), et le niveau se dit en séances restantes.
  const accent = useMemo(() => pickProfileAccent(stats.formatBreakdown), [stats.formatBreakdown]);
  // Le rideau qui revient vers le Profil prend SA couleur (lib/pageCurtain.js).
  React.useEffect(() => {
    setCurtainAccent('/profile', accent.color);
  }, [accent.color]);
  const sessionsLeft = useMemo(
    () => sessionsToNextLevel(levelView.into, levelView.need, stats.rhythm?.avgSeconds),
    [levelView, stats.rhythm]
  );
  React.useEffect(() => {
    if (!dataLoaded || levelCalc.maxLevel <= storedMaxLevel) return;
    setStoredMaxLevel(levelCalc.maxLevel);
    AsyncStorage.setItem(LEVEL_MAX_KEY, String(levelCalc.maxLevel)).catch(() => {});
  }, [dataLoaded, levelCalc.maxLevel, storedMaxLevel]);

  // Profil public : trophées qu'on peut mettre en vitrine + chiffres envoyés
  // (seulement une fois l'écran prêt ; jamais ceux d'un widget éteint, voir
  // lib/publicProfileShape.js).
  const trophyChoices = useMemo(() => unlockedTrophyChoices(trophyEval?.list), [trophyEval]);
  const trophyChoiceIds = useMemo(() => trophyChoices.map((c) => c.id), [trophyChoices]);
  const weekForShare = useMemo(() => buildWeek(sessions), [sessions]);
  const publicStats = useMemo(
    () =>
      ready && dataLoaded && trophyEval
        ? {
            level: levelView.level,
            streak: stats.streak,
            sessions: stats.sessionCount,
            totalSeconds: stats.totalSeconds,
            progressPct: Math.round(levelView.ratio * 100),
            disciplines: profile?.disciplineIds ?? [],
            // Ta semaine : 7 barres (0 = pas de séance, sinon 1 à 100) et la cible par semaine.
            weekDays: weekForShare.days.map((d) => (d.state === 'done' ? Math.max(1, Math.round(d.ratio * 100)) : 0)),
            weekTarget: weekForShare.target,
            // Cartes d'« Activité » du moment, prêtes à envoyer (seules celles choisies partent).
            // + le poids et le temps sous tension (Premium), choisis dans le mode partage comme le reste.
            activityShares: {
              ...packActivityViews(buildActivityViews(stats, new Date(), { isPremium })),
              ...packExtraShares({ weights, stats, isPremium }),
            },
          }
        : null,
    [ready, dataLoaded, trophyEval, levelView, stats, profile, weekForShare, isPremium, weights]
  );
  const publicProfile = usePublicProfile({
    userId: user?.id ?? null,
    stats: publicStats,
    unlockedIds: trophyChoiceIds,
    pseudo: profile?.pseudo,
  });

  // Mode partage (le crayon) : un appui sur un bloc le montre aux autres (violet) ou le cache.
  const [editMode, setEditMode] = useState(false);
  const { settings: shareSettings, toggleBlock, hideAll, status: shareStatus } = publicProfile;
  const onShareTap = React.useCallback(
    (key) => {
      if (!user) {
        router.push('/login');
        return;
      }
      if (shareStatus === 'loading' || shareStatus === 'unavailable') return;
      if (key === 'showcase' && !isBlockOn(shareSettings, 'showcase')) {
        setShowcaseSheet(true);
        return;
      }
      // Activités : au plus ACTIVITY_SHARE_MAX cartes montrées (pas de surcharge). Au-delà, une vibration
      // d'avertissement ; le compteur « 3 / 3 » de la section dit déjà pourquoi.
      if (activityIdOfBlock(key) && !isBlockOn(shareSettings, key) && !canAddActivity(shareSettings.activities)) {
        haptic.warning();
        return;
      }
      toggleBlock(key);
    },
    [user, router, shareStatus, shareSettings, toggleBlock]
  );
  const shareWrap = React.useCallback(
    (key, node, style, radius, trim, reserve) => (
      <ShareBlock edit={editMode} on={isBlockOn(shareSettings, key)} onPress={() => onShareTap(key)} style={style} radius={radius} trim={trim} reserve={reserve} blockKey={key}>
        {node}
      </ShareBlock>
    ),
    [editMode, shareSettings, onShareTap]
  );

  // Identité du profil
  const identity = useMemo(
    () =>
      profile
        ? {
            pseudo: profile.pseudo,
            initials: initialsOf(profile.pseudo),
            memberSince: formatMemberSince(profile, stats.oldestSessionDate),
          }
        : { pseudo: 'Athlète', initials: 'A', memberSince: 'jamais' },
    [profile, stats.oldestSessionDate]
  );

  return (
    <View style={styles.root}>
      <BlurTargetView ref={blurTargetRef} style={StyleSheet.absoluteFill}>
        <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
          <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            {/* Halo à la couleur du profil : il arrive avec le contenu (même fondu), jamais
                avant, pour ne pas passer du blanc à la couleur sous les yeux. */}
            {ready && (
              <WipeReveal wipe={wipe} style={StyleSheet.absoluteFill} pointerEvents="none">
                <Animated.View style={[StyleSheet.absoluteFill, glowParallax]}>
                  <ProfileGlow color={accent.color} neutral={!accent.id} />
                </Animated.View>
              </WipeReveal>
            )}
            {/* Fil conducteur : le MIX reste à un tap (MixPill). */}
            <View style={styles.statusBar}>
              <MixPill />
            </View>

            <View style={styles.topBar}>
              <IconButton
                icon="back"
                haptic={haptic.light}
                onPress={() => goBackSafe(router)}
                accessibilityLabel="Retour"
              />
              <ProfileTitleButton live={titleLive} open={menuSV} onPress={() => setMenuOpen((v) => !v)} />
              <IconButton
                icon="gear"
                haptic={haptic.light}
                onPress={() => router.push('/settings')}
                accessibilityLabel="Paramètres"
              />
            </View>

            <View style={styles.body}>
            <AnimatedSoftScrollView
              style={styles.list}
              contentContainerStyle={[styles.listContent, editMode && styles.listContentEditing]}
              showsVerticalScrollIndicator={false}
              scrollEnabled={ready}
              // Le contenu qui défile s'efface en douceur sous la barre du haut (fondu natif Android :
              // un voile de couleur ne collait pas au fond, il faisait un « chapeau »).
              fadingEdgeLength={SOFT_EDGE}
              onScroll={onScroll}
              scrollEventThrottle={16}
              onLayout={(e) => {
                listH.value = e.nativeEvent.layout.height;
              }}
            >
              <ScrollRevealScope scroll={revealScroll}>
              {ready && (
              <WipeReveal wipe={wipe}>
              <ProfileHeader
                identity={identity}
                disciplineIds={profile?.disciplineIds ?? []}
                accent={accent.color}
                bio={profile?.bio ?? ''}
                onEditBio={() => setBioSheet(true)}
                onEditDisciplines={() => setDisciplineSheet(true)}
                onEditPseudo={() => setEditMode((v) => !v)}
                editing={editMode}
                shareWrap={shareWrap}
                accountConnected={!!user}
                onAccountPress={() => setLogoutConfirm(true)}
                accountSlot={<ProfileAccount />}
                handle={myHandle}
                onEditHandle={() => setHandleSheet(true)}
              />
              <View onLayout={(e) => { tabsThreshold.value = e.nativeEvent.layout.y + 24; }}>
                <ProfileTabs value={tab} onChange={requestTab} badge={requestCount} />
              </View>

              {/* Changement de rubrique en douceur (hooks/useTabSwap.js) : l'ancien contenu s'efface, un
                  squelette tient la place pendant que le nouveau se monte derrière, puis il apparaît.
                  Chaque rubrique est faite de BOÎTES (RevealBox) : elles arrivent l'une après l'autre, et celles qui
                  sont sous le bord du bas se révèlent au fil du doigt (15/12/2026). Le groupe ajoute la place des
                  rubriques (sous l'en-tête) à celle de leurs boîtes. */}
              <ScrollRevealGroup>
              <WipeReveal wipe={swap.wipe} armed={swap.armed} fade={swap.fade}>
              {swap.shown === 'me' && (
                <>
                  {/* Les tuiles arrivent l'une après l'autre (components/screens/profileMotion.js). */}
                  <RevealBox index={0}>
                    {shareWrap('progress', <ProfileLevel
                      level={levelView.level}
                      into={levelView.into}
                      need={levelView.need}
                      ratio={levelView.ratio}
                      accent={accent.color}
                      sessionsLeft={sessionsLeft}
                    />, undefined, 28, { bottom: STACK_GAP }, SHARE_RESERVE_BARE)}
                  </RevealBox>
                  {/* « Ta semaine » garde sa propre cascade (ses tuiles arrivent l'une après l'autre) ; au défilement, elle
                      se révèle comme UNE boîte. */}
                  <ScrollReveal>
                    <ProfileWeek sessions={sessions} stats={stats} level={levelView.level} accent={accent.color} revealFrom={1} shareWrap={shareWrap} />
                  </ScrollReveal>
                  <RevealBox index={4}>
                    <ProfileSeasonRow
                      sessions={sessions}
                      revealIndex={4}
                      onOpen={(key) => router.push({ pathname: '/season-recap', params: { key } })}
                    />
                  </RevealBox>
                  <RevealBox index={5}>
                    {shareWrap('showcase', <ProfileGamification
                      evaluation={trophyEval}
                      onOpenAllTrophies={() => router.push('/trophies')}
                      onOpenTrophy={(state, tierIndex) => setTrophySheet({ state, tierIndex })}
                    />, undefined, 28, { top: 0, bottom: 24 }, SHARE_RESERVE_BARE)}
                  </RevealBox>
                </>
              )}

              {/* Stats (15/12/2026, « pas d'animation d'apparition ») : la rubrique n'est plus UN seul bloc, chaque
                  section est sa propre boîte (components/screens/ProfileAnalytics.js) et arrive à son tour. */}
              {swap.shown === 'stats' && (
                <ProfileAnalytics
                  shareWrap={shareWrap}
                  shareEdit={editMode}
                  shareCount={sanitizeActivityIds(shareSettings.activities).length}
                  shareIds={shareSettings.activities}
                  stats={stats}
                  isPremium={isPremium}
                  onGoPremium={() => router.push('/premium')}
                  onLockedPress={() => denyPremium(gatePromptText('stats.advanced'))}
                  onOpenAnalysis={() => router.push('/analysis')}
                  weightSlot={(() => {
                    const weightNode = (
                      <ProfileWeight
                        entries={weights}
                        onAdd={() => setWeightSheet(true)}
                        onRemove={async (id) => setWeights(await removeBodyWeight(id))}
                      />
                    );
                    // Le poids se montre aux autres seulement si on veut (éteint par défaut) et s'il y a
                    // au moins deux pesées à tracer ; sinon rien à choisir.
                    const weightBlock =
                      weights.length >= 2 ? shareWrap(activityBlockKey('weight'), weightNode, undefined, 28) : weightNode;
                    // « Progression » (courbe des charges) : locale, jamais partagée ; se cache toute seule sans donnée.
                    return (
                      <>
                        <RevealBox index={2}>
                          <ProfileStrength entries={loadRows} />
                        </RevealBox>
                        <RevealBox index={3}>
                          <ProfileMaxLoad entry={maxLoad} onEdit={() => setMaxLoadSheet(true)} />
                        </RevealBox>
                        {/* Femme ou homme : local, jamais partagé. */}
                        <RevealBox index={3}>
                          <ProfileBody />
                        </RevealBox>
                        <RevealBox index={3}>{weightBlock}</RevealBox>
                      </>
                    );
                  })()}
                />
              )}

              {swap.shown === 'community' && (
                <>
                  {/* Rythme de la rubrique : une grande tuile d'entrée, puis une pause avant chaque
                      section (index 0, 2, 4, 6 = 140 ms entre deux arrivées au lieu de 70). */}
                  <RevealBox index={0}>
                    <ProfilePeopleRow badge={requestCount} onOpen={() => router.push('/people')} />
                  </RevealBox>
                  <RevealBox index={2}>
                    <ProfileLeaderboard
                      meId={user?.id}
                      pseudo={profile?.pseudo}
                      sharesMyLevel={publicProfile.status === 'on' && isBlockOn(shareSettings, 'progress')}
                      refreshKey={`${publicProfile.status}-${isBlockOn(shareSettings, 'progress')}`}
                      // 3 places sur son propre Profil (pour ne pas prendre toute la page) ; 5 en mode partage,
                      // comme les autres le voient sur la fiche.
                      shown={editMode ? LEADERBOARD_SHOWN_VISIT : LEADERBOARD_SHOWN_OWN}
                      tag={editMode ? 'Visible par défaut' : null}
                      onOpenPerson={(card) => router.push({ pathname: '/user-profile', params: { id: card.userId } })}
                    />
                  </RevealBox>
                  {/* Mode partage : mes mix partagés, visibles par défaut (déjà publics dans le fil). */}
                  {editMode && user && (
                    <RevealBox index={3}>
                      <ProfileSharedMixes ownerId={user.id} tag="Visible par défaut" refreshKey={feedRefresh} showEmpty onOpen={() => setOwnMixesSheet(true)} />
                    </RevealBox>
                  )}
                  <RevealBox index={4}>
                  <ProfilePublicCard
                    handle={myHandle}
                    onEditHandle={() => setHandleSheet(true)}
                    profile={publicProfile}
                    onLogin={() => router.push('/login')}
                    onStartEdit={() => {
                      setTab('me');
                      setEditMode(true);
                    }}
                    onAskRemove={() => setRemovePublicConfirm(true)}
                    onPreview={() => user && router.push({ pathname: '/user-profile', params: { id: user.id } })}
                  />
                  </RevealBox>
                  <RevealBox index={6}>
                    <ProfileMixShare
                      onOpenPublic={() => setPublicMixSheet(true)}
                      onOpenHub={() => router.push('/mix-hub')}
                      onPublish={handlePublishMix}
                      refreshKey={feedRefresh}
                    />
                  </RevealBox>
                </>
              )}
              </WipeReveal>
              {swap.swapping && (
                <SkeletonLayer wipe={swap.wipe} show={swap.show} style={styles.tabSkeleton}>
                  <ProfileTabSkeleton tab={tab} />
                </SkeletonLayer>
              )}
              </ScrollRevealGroup>
              </WipeReveal>
              )}
              </ScrollRevealScope>
            </AnimatedSoftScrollView>

            {/* Rubriques rappelées depuis le titre une fois la page défilée (ProfileTitleMenu.js). */}
            <ProfileTitlePanel
              open={menuOpen && titleLive}
              openSV={menuSV}
              scrollY={scrollY}
              tab={tab}
              badge={requestCount}
              onChange={setTab}
              onClose={() => setMenuOpen(false)}
            />

            {/* Toutes les vues d'« Activité » affichées : le sélecteur reste en bas pour revenir à une vue. */}
            {swap.shown === 'stats' && !swap.swapping && activityFloat && (
              <View pointerEvents="box-none" style={styles.activityFloat}>
                <ModeToggle floating mode={activityFloat.mode} onChange={activityFloat.onChange} />
              </View>
            )}

            {/* Barre du mode partage : posée par-dessus, elle ne décale rien. */}
            {editMode && (
              <ShareEditBar
                status={shareStatus}
                error={publicProfile.error}
                anyOn={anyBlockOn(shareSettings)}
                onLogin={() => router.push('/login')}
                onChangeName={() => setPseudoSheet('edit')}
                onHideAll={hideAll}
                onDone={() => setEditMode(false)}
              />
            )}

            {/* Squelette par-dessus, il fond d'un bord à l'autre puis se retire. */}
            {!skeletonGone && (
              <SkeletonLayer wipe={wipe} style={styles.skeletonLayer}>
                <ProfileSkeleton showAccount={!user} showHandle={!!user && myHandle.status !== 'unavailable'} />
              </SkeletonLayer>
            )}
            </View>
          </View>
        </GradientBackground>
      </BlurTargetView>

      {/* Carte d'« Activité » agrandie (toucher son centre) : fond flouté, donc posée HORS de la BlurTargetView. */}
      <ActivityFocus blurTargetRef={blurTargetRef} />

      {/* Feuilles hors SafeAreaView : elles ajoutent elles-mêmes la zone sûre du bas. */}
      {disciplineSheet && (
        <DisciplineSheet
          screenH={screenH}
          value={profile?.disciplineIds ?? []}
          onChange={handleDisciplinesChange}
          onClose={() => setDisciplineSheet(false)}
        />
      )}
      {weightSheet && (
        <BodyWeightSheet
          screenH={screenH}
          entries={weights}
          onSubmit={async (kg) => setWeights(await addBodyWeight(kg))}
          onClose={() => setWeightSheet(false)}
        />
      )}
      {maxLoadSheet && (
        <MaxLoadSheet
          screenH={screenH}
          initial={maxLoad?.kg ?? null}
          onSubmit={async (kg) => setMaxLoad(await saveMaxLoad(kg))}
          onClose={() => setMaxLoadSheet(false)}
        />
      )}
      {pseudoSheet && (
        <PseudoSheet
          screenH={screenH}
          initialValue={profile?.pseudo ?? ''}
          welcome={pseudoSheet === 'welcome' || pseudoSheet === 'taken'}
          initialError={pseudoSheet === 'taken' ? PSEUDO_TAKEN_TEXT : null}
          onSubmit={handlePseudoSubmit}
          onClose={() => setPseudoSheet(null)}
        />
      )}
      {handleSheet && (
        <HandleSheet
          screenH={screenH}
          current={myHandle.handle}
          suggestion={suggestHandle(profile?.pseudo)}
          daysLeft={myHandle.handle ? myHandle.daysLeft : 0}
          onSubmit={myHandle.save}
          onClose={() => setHandleSheet(false)}
        />
      )}
      {bioSheet && (
        <BioSheet
          screenH={screenH}
          initialValue={profile?.bio ?? ''}
          onSubmit={handleBioSubmit}
          onClose={() => setBioSheet(false)}
        />
      )}
      {ownMixesSheet && !!user && (
        <MixPublicSheet
          screenH={screenH}
          ownerId={user.id}
          ownerName={profile?.pseudo || ''}
          onClose={() => {
            setOwnMixesSheet(false);
            setFeedRefresh((k) => k + 1);
          }}
        />
      )}
      {publicMixSheet && (
        <MixPublicSheet
          screenH={screenH}
          onClose={() => {
            setPublicMixSheet(false);
            setFeedRefresh((k) => k + 1);
          }}
        />
      )}
      {publishMixSheet && (
        <MixShareSheet
          screenH={screenH}
          mix={publishMixSheet}
          initialFocus="publish"
          onClose={() => {
            setPublishMixSheet(null);
            setFeedRefresh((k) => k + 1);
          }}
          onOpenFeed={() => setPublicMixSheet(true)}
        />
      )}
      {trophySheet && (
        <TrophyDetailSheet
          screenH={screenH}
          state={trophySheet.state}
          tierIndex={trophySheet.tierIndex ?? null}
          isPremium={isPremium}
          onClose={() => setTrophySheet(null)}
        />
      )}
      {showcaseSheet && (
        <ShowcaseSheet
          screenH={screenH}
          choices={trophyChoices}
          selected={publicProfile.settings.showcase}
          onSave={(ids) => publicProfile.update({ showcase: ids })}
          onClose={() => setShowcaseSheet(false)}
        />
      )}
      {removePublicConfirm && (
        <ConfirmSheet
          screenH={screenH}
          title="Retirer ton profil public ?"
          body="On ne pourra plus te retrouver. Ton niveau et tes trophées restent sur ton téléphone."
          confirmLabel="Retirer"
          cancelLabel="Annuler"
          onConfirm={() => publicProfile.remove()}
          onClose={() => setRemovePublicConfirm(false)}
        />
      )}
      {logoutConfirm && (
        <ConfirmSheet
          screenH={screenH}
          title="Se déconnecter ?"
          body={user?.email}
          confirmLabel="Déconnexion"
          cancelLabel="Annuler"
          destructive={false}
          onConfirm={signOut}
          onClose={() => setLogoutConfirm(false)}
        />
      )}
    </View>
  );
}

// Plus de verrou « en travaux » (retiré le 09/12/2026 sur sa demande) : la maintenance passe
// uniquement par la page et le bandeau de maintenance.
export default ProfileContent;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  safe: { flex: 1 },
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
  body: { flex: 1 },
  activityFloat: { position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' },
  list: { flex: 1 },
  // Squelette d'une rubrique pendant un changement (hooks/useTabSwap.js) : posé par-dessus le contenu.
  tabSkeleton: { position: 'absolute', top: 0, left: 0, right: 0 },
  skeletonLayer: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  // Mode partage : de la place sous le dernier bloc pour la barre du bas (rien ne bouge en haut).
  listContentEditing: { paddingBottom: 120 },
});
