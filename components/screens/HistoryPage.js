import { memo, useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import PageDots from '../common/PageDots';
import Button from '../common/Button';
import IconButton from '../common/IconButton';
import Chip from '../common/Chip';
import PressTap from '../common/PressTap';
import { SoftFill } from '../common/SoftSurface';
import { SPACE } from '../../lib/spacing';
import { NARROW_SCREEN, ROUND_SIZE } from '../../lib/buttonTokens';
import MixPill from '../common/MixPill';
import CollapsingTitle, { CollapsingSubtitle } from '../common/CollapsingHeader';
import RollingNumber from '../common/RollingNumber';
import RollText from '../common/RollText';
import { fitFontSize } from '../../lib/rollingNumberShape';
import ScrollReveal, { ScrollRevealGroup, ScrollRevealScope, useScrollReveal } from '../common/ScrollReveal';
import { goBackSafe } from '../../lib/navigation';
import { TIMERS } from '../../lib/timers-config';
import MixCompositionBar from '../common/MixCompositionBar';
import {
  GAME_HISTORY_COLOR,
  GAME_HISTORY_NAME,
  gameTagLabel,
  isGameSession,
} from '../../lib/gameHistoryShape';
import { HOME_HISTORY_COLOR, HOME_HISTORY_NAME, isHomeSession } from '../../lib/homeWorkoutShape';
import AppIcon from '../common/AppIcon';
import {
  loadHistory,
  removeSession,
  keepSession,
  groupByDay,
  computeStreak,
  streakRemainingDays,
  computeScopedTotals,
  computeTypeBreakdown,
  defaultTimeScope,
  formatSessionTime,
  formatMixBreakdown,
  historyReadStamp,
  isHistoryStampFresh,
} from '../../lib/history';
import { formatClock } from '../../lib/formatters';
import { fonts } from '../../lib/fonts';
import { SURFACE_END, SURFACE_HIGHLIGHT, SURFACE_START, softSurface, tint } from '../../lib/softSurface';
import { SOFT_EDGE } from '../../lib/softEdge';
import { D, easeImpact, popIn, popOut } from '../../lib/animations';
import { useHaptic } from '../../hooks/useHaptic';
import useScreenActive from '../../hooks/useScreenActive';
import { useLongPress } from '../../hooks/useLongPress';
import ChipRow from '../common/ChipRow';
import HistorySkeleton from './HistorySkeleton';
import EmptyState from '../common/EmptyState';
import { AnimatedSoftScrollView } from '../common/SoftScroll';

// « JEU » = les parties du menu Jeux (lib/gameHistory.js) : un jeu reste un exercice.
const FILTERS = ['TOUS', 'AMRAP', 'BASIC', 'EMOM', 'TABATA', 'MIX', GAME_HISTORY_NAME];

// Jours affichés d'un coup. Chaque jour monte plusieurs lignes Swipeable
// (un gesture handler chacune) : en limiter le nombre garde la liste fluide
// sur les longs historiques.
const DAYS_PER_PAGE = 3;

// Carrousel des cartes de tête (appui long sur "Séances" ou "Temps") :
// aujourd'hui, puis la semaine, puis retour à l'affichage par défaut.
const SCOPE_HOLD_MS = 2000;
const SCOPE_STEP_MS = 5000;
// Brillance : une fois à l'ouverture, puis rappel espacé pour signaler que
// les deux cartes réagissent à l'appui long sans clignoter en permanence.
const SHIMMER_EVERY_MS = 30000;

// Sous-titre de la carte : sans lui, un chiffre "du jour" à la place du cumul
// de toujours serait un mensonge silencieux. Version courte de SCOPE_LABEL
// (lib/history.js) — les cartes font ~90 px de large.
const SCOPE_CAPTION = {
  all: 'TOTAL',
  day: "AUJOURD'HUI",
  week: 'SEMAINE',
};

// Une seule liste vide partagée : une identité stable évite de recalculer les
// dérivés à chaque rendu tant que rien n'est chargé.
const EMPTY_SESSIONS = [];

// `memo` : le pager (app/history.js) se re-rend à chaque ouverture/fermeture d'une
// feuille du Planning (`onSheetChange`). Sans lui, cette page — hors de l'écran,
// mais montée — recalculait tout son historique et refaisait toutes ses lignes à
// chaque fois, ce qui alourdissait le gel déjà ressenti sur le Planning.
function HistoryPage({
  width,
  height,
  pageIndex,
  onSelectPage,
}) {
  const router = useRouter();
  const haptic = useHaptic();
  const insets = useSafeAreaInsets();
  // Les cartes de séance qui entrent par le bas se révèlent au fil du doigt (components/common/ScrollReveal.js, effet E24,
  // 16/12/2026). C'est le seul écouteur de défilement de la liste : celui de l'ancien en-tête replié est retiré.
  const revealScroll = useScrollReveal();
  // `null` tant que l'historique n'est pas lu : l'écran montre alors un squelette
  // (HistoryListSkeleton) au lieu du message « Aucune séance » qui clignotait une
  // fraction de seconde avant l'arrivée des vraies données.
  const [loadedSessions, setSessions] = useState(null);
  const loaded = loadedSessions !== null;
  const sessions = loadedSessions ?? EMPTY_SESSIONS;
  const [filter, setFilter] = useState('TOUS');
  const [visibleDays, setVisibleDays] = useState(DAYS_PER_PAGE);
  // null = affichage par défaut ; 'day' / 'week' = étape du carrousel.
  const [scope, setScope] = useState(null);

  // Carrousel des cartes de tête : une seule séquence à la fois.
  const scopeTimers = useRef([]).current;
  const clearScopeTimers = () => {
    scopeTimers.forEach(clearTimeout);
    scopeTimers.length = 0;
  };

  const startScopeCarousel = () => {
    clearScopeTimers();
    setScope('day');
    scopeTimers.push(setTimeout(() => setScope('week'), SCOPE_STEP_MS));
    scopeTimers.push(setTimeout(() => setScope(null), SCOPE_STEP_MS * 2));
  };

  useEffect(() => clearScopeTimers, []);

  // Relue à chaque retour sur la page seulement si elle a pu changer (lot 11, fluidité, 25/12/2026 ; lib/history.js) :
  // sinon toute la liste se refaisait pendant la transition au retour d'une fiche de séance ou des réglages.
  const stampRef = useRef(null);
  useFocusEffect(
    useCallback(() => {
      if (isHistoryStampFresh(stampRef.current)) return undefined;
      const stamp = historyReadStamp();
      let cancelled = false;
      loadHistory().then((list) => {
        if (cancelled) return;
        stampRef.current = stamp;
        setSessions(list);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const handleDelete = async (id) => {
    haptic.warning();
    const next = await removeSession(id);
    setSessions(next ?? sessions.filter((s) => s.id !== id));
  };

  const handleKeep = async (id) => {
    haptic.success();
    const next = await keepSession(id);
    setSessions(
      next ??
        sessions.map((s) => {
          if (s.id !== id) return s;
          const { pendingDelete, ...rest } = s;
          return rest;
        })
    );
  };

  // La puce « MAISON » n'apparaît qu'à partir de la première séance Maison.
  const filters = sessions.some(isHomeSession) ? [...FILTERS, HOME_HISTORY_NAME] : FILTERS;
  const activeFilter = filters.includes(filter) ? filter : 'TOUS';
  const filtered =
    activeFilter === 'TOUS' ? sessions : sessions.filter((s) => s.name === activeFilter);

  const grouped = groupByDay(filtered);
  const shown = grouped.slice(0, visibleDays);
  const remainingDays = grouped.length - shown.length;
  const streak = computeStreak(sessions);
  const streakLeft = streakRemainingDays(sessions);

  // Hors carrousel, seule la carte "Temps" bascule sur la journée, et
  // seulement si elle est bien remplie (> 5 min) : un 02:00 mis en avant à la
  // place du cumul de toujours ferait plus petit qu'on est.
  const timeScope = scope ?? defaultTimeScope(sessions);
  const countScope = scope ?? 'all';
  const timeTotals = computeScopedTotals(sessions, timeScope);
  const countTotals = computeScopedTotals(sessions, countScope);
  const breakdown = scope ? computeTypeBreakdown(sessions, scope) : [];

  // Ligne sous le titre : la série si elle est lancée, sinon le cumul de toujours (elle s'efface quand on défile).
  const allTotals = computeScopedTotals(sessions, 'all');
  const subtitle = !loaded
    ? ' '
    : sessions.length === 0
      ? 'Ton premier chrono t’attend'
      : streak > 0
        ? `${streak} jour${streak > 1 ? 's' : ''} de suite · il te reste ${streakLeft} j`
        : `${allTotals.count} chronos · ${allTotals.timeLabel}`;

  const handleFilter = (f) => {
    setFilter(f);
    setVisibleDays(DAYS_PER_PAGE);
  };

  const handleShowMore = () => {
    haptic.light();
    setVisibleDays((n) => n + DAYS_PER_PAGE);
  };

  return (
    <View style={[styles.page, { width, height }]}>
      {/* Fil conducteur : le MIX reste à un tap depuis toutes les grandes
          pages (components/common/MixPill.js). */}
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

      </View>

      {/* En-tête qui se replie, v2 (16/12/2026, comme la planche) : le titre reste en haut à gauche et rétrécit au
          défilement ; sa ligne d'explication est la première ligne de la liste et s'efface. La v1 (10/12) faisait planter
          l'app (OutOfMemoryError dans scheduleOnUI) : elle animait une hauteur et avait son propre écouteur. La v2 n'anime
          qu'une échelle et des opacités, et lit l'écouteur du Défilement (un seul). */}
      <CollapsingTitle scrollY={revealScroll.scrollY} title="Mon historique" style={styles.titleRow} />

      <AnimatedSoftScrollView
        {...revealScroll.scrollProps}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        // Les cartes s'effacent en douceur sous le titre (jamais une coupure nette au bord de la liste).
        fadingEdgeLength={SOFT_EDGE}
      >
      <ScrollRevealScope scroll={revealScroll}>
      <CollapsingSubtitle scrollY={revealScroll.scrollY} text={subtitle} style={styles.subtitleLine} />
      <View style={styles.heroRow}>
        <ShimmerClock visible={pageIndex === 0}>
          {(shimmerTick) => (
            <>
              <HeroStat
                label="CHRONOS"
                value={loaded ? String(countTotals.count) : '–'}
                count={loaded ? countTotals.count : null}
                caption={SCOPE_CAPTION[countScope]}
                color="#FFFFFF"
                shimmerKey={shimmerTick}
                pulseKey={scope}
                onLongPress={startScopeCarousel}
              />
              <HeroStat
                label="TEMPS"
                value={loaded ? timeTotals.timeLabel : '–'}
                caption={SCOPE_CAPTION[timeScope]}
                color="#1FC777"
                shimmerKey={shimmerTick}
                pulseKey={scope}
                onLongPress={startScopeCarousel}
              />
              <HeroStat
                label="STREAK"
                value={loaded ? String(streak) : '–'}
                count={loaded ? streak : null}
                unit={loaded ? 'j' : undefined}
                caption={loaded && streak > 0 ? `IL TE RESTE ${streakLeft} J` : "D'AFFILÉE"}
                short={loaded && streak > 0 ? `RESTE ${streakLeft} J` : null}
                color="#FFC933"
                shimmerKey={shimmerTick}
                pulseKey={scope}
                onLongPress={startScopeCarousel}
              />
            </>
          )}
        </ShimmerClock>
      </View>

      {/* Bande de répartition : n'apparaît que pendant le carrousel — AUCUNE
          hauteur réservée hors de ce moment, la mise en page redevient
          exactement celle d'avant une fois revenu à l'affichage par défaut.
          Le View racine anime son propre passage de 0 à sa hauteur réelle
          via `layout`. Barre segmentée aux couleurs des modes plutôt qu'une
          liste "NOM nombre" écrite — plus lisible d'un coup d'œil, et un
          rectangle plein se centre proprement (contrairement à du texte, qui
          traîne toujours un peu de marge de police asymétrique autour de sa
          ligne de base — retour utilisateur). Chaque segment est large
          proportionnellement à son compte (`flex: count`) et anime sa propre
          largeur (`layout`) quand on bascule jour ↔ semaine. */}
      <Animated.View
        layout={LinearTransition.duration(D.base).easing(easeImpact)}
        style={styles.breakdownRow}
      >
        {!!scope && (
          <Animated.View
            entering={popIn(0.82, D.medium)}
            exiting={popOut(1.06, D.fast)}
            style={styles.breakdownInner}
          >
            {breakdown.length === 0 ? (
              <Animated.Text
                key="empty"
                entering={popIn(0.85, D.base)}
                exiting={popOut(1.05, D.fast)}
                layout={LinearTransition.duration(D.base).easing(easeImpact)}
                style={styles.breakdownEmpty}
              >
                {scope === 'day' ? "RIEN AUJOURD'HUI" : 'RIEN CETTE SEMAINE'}
              </Animated.Text>
            ) : (
              <View style={styles.breakdownBarTrack}>
                {breakdown
                  .slice(0, 4)
                  .map((b) => (
                    <BreakdownSegment key={b.name} count={b.count} color={b.color} />
                  ))}
              </View>
            )}
          </Animated.View>
        )}
      </Animated.View>

      <ChipRow
        style={styles.filtersRow}
        contentContainerStyle={styles.filtersContent}
        activeIndex={filters.indexOf(activeFilter)}
      >
        {filters.map((f) => {
          // Vraie puce de l'app (verre doux, sans contour) : teintée de la couleur du mode quand elle est choisie.
          return (
            <Chip
              key={f}
              label={f}
              selected={f === activeFilter}
              color={f === 'TOUS' ? undefined : findColor(f)}
              onPress={() => handleFilter(f)}
            />
          );
        })}
      </ChipRow>
        {/* Groupes : ils ajoutent leur place (sous les cartes de tête et les filtres) à celle des cartes de séance. */}
        <ScrollRevealGroup style={styles.sessions}>
        {!loaded ? (
          <HistorySkeleton />
        ) : grouped.length === 0 ? (
          <EmptyState
            icon="history"
            title="Aucun chrono"
            hint={sessions.length === 0 ? "Lance ton premier chrono depuis l'accueil" : 'Aucun chrono dans cette catégorie'}
          />
        ) : (
          <>
            {shown.map((group) => (
              <ScrollRevealGroup key={group.key} style={styles.group}>
                <Text style={styles.groupLabel}>{group.date}</Text>
                {group.items.map((s) => (
                  <ScrollReveal key={s.id}>
                    <SessionRow
                      session={s}
                      onPress={() =>
                        router.push({ pathname: '/session-detail', params: { id: s.id } })
                      }
                      onDelete={() => handleDelete(s.id)}
                      onKeep={() => handleKeep(s.id)}
                    />
                  </ScrollReveal>
                ))}
              </ScrollRevealGroup>
            ))}

            {remainingDays > 0 && (
              <View style={styles.moreWrap}>
                {/* Système de boutons (lib/buttonTokens.js) : petite capsule
                    de verre. La vibration vient de handleShowMore (une seule). */}
                <Button variant="glass" size="sm" label="Voir plus" onPress={handleShowMore} />
                <Text style={styles.moreHint}>
                  ENCORE {remainingDays} {remainingDays > 1 ? 'JOURS' : 'JOUR'}
                </Text>
              </View>
            )}
          </>
        )}
        </ScrollRevealGroup>
      </ScrollRevealScope>
      </AnimatedSoftScrollView>

      <View style={[styles.bottom, { paddingBottom: 8 + insets.bottom }]}>
        <PageDots count={2} activeIndex={pageIndex} onSelect={onSelectPage} />
      </View>
    </View>
  );
}

// Horloge de la brillance des 3 cartes du haut (une fois à l'ouverture, puis toutes les 30 s). Elle vit ICI et pas dans
// HistoryPage : avant, chaque rappel refaisait toute la page (liste, série, totaux), même cachée derrière le Planning ou une
// autre page (lot 11, fluidité, 25/12/2026). Maintenant seules les 3 cartes se refont, et seulement quand la page est à
// l'écran (`visible` = page du pager affichée, useScreenActive = écran au premier plan).
function ShimmerClock({ visible, children }) {
  const [tick, setTick] = useState(0);
  const screenOn = useScreenActive();
  const running = visible && screenOn;
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setTick((n) => n + 1), SHIMMER_EVERY_MS);
    return () => clearInterval(id);
  }, [running]);
  return children(tick);
}

// Taille maxi du grand chiffre des cartes du haut ; place gardée pour l'unité (« j ») à côté du chiffre.
const HERO_VALUE_MAX = 36;
const HERO_UNIT_ROOM = 12;

// `short` : la même phrase en plus court, quand la carte est trop étroite.
function HeroStat({ short = null, label, value, count = null, unit, color, caption, shimmerKey, pulseKey, onLongPress }) {
  const [cardW, setCardW] = useState(0);
  const { isPressing, progress, start, cancel } = useLongPress(onLongPress, SCOPE_HOLD_MS);

  // Compteur à rouleau (E26, 16/12/2026) : pendant le carrousel jour → semaine → total, le chiffre ROULE vers sa
  // nouvelle valeur (l'ancien monte et s'efface, le nouveau arrive du bas). Plus d'`adjustsFontSizeToFit` (il se figeait
  // sur une taille fausse quand le texte bouge, voir plus bas) : la taille est calculée pour tenir dans la carte, et la
  // hauteur de ligne suit la règle ×1,18 (piège n° 15 : le chiffre n'est plus rogné).
  const valueSize = fitFontSize({
    text: value,
    width: Math.max(0, cardW - 2 * SPACE.sm - (unit ? HERO_UNIT_ROOM : 0)),
    max: HERO_VALUE_MAX,
    spacing: styles.heroValue.letterSpacing,
  });
  const valueStyle = useMemo(
    () => [styles.heroValue, { color, fontSize: valueSize, lineHeight: Math.ceil(valueSize * 1.18) }],
    [color, valueSize]
  );
  const rolls = value !== '–';

  // Signal de changement à chaque bascule jour → semaine → total : PAS sur le
  // texte lui-même (deux essais précédents — scale au montage, puis
  // remontage par clé — ont fini par désaligner durablement le chiffre :
  // `adjustsFontSizeToFit` mesure le texte pendant qu'une transform lui est
  // appliquée et se fige sur une taille fausse une fois l'animation finie).
  // On pulse à la place le halo coloré déjà présent derrière la carte —
  // seule l'opacité bouge. (16/12/2026 : le chiffre roule maintenant
  // colonne par colonne, sans `adjustsFontSizeToFit`, donc sans ce piège.)
  // `pulseKey` (la portée courante) en plus de value/caption : Streak affiche
  // le même nombre de jours quelle que soit la portée, donc sans lui sa carte
  // resterait inerte pendant que les deux autres pulsent — l'incohérence que
  // l'ajout de l'appui long sur cette carte devait justement faire
  // disparaître.
  const blobPulse = useSharedValue(0);
  useEffect(() => {
    blobPulse.value = 0;
    blobPulse.value = withSequence(
      withTiming(1, { duration: 220, easing: easeImpact }),
      withTiming(0, { duration: 700, easing: easeImpact })
    );
  }, [value, caption, pulseKey]);
  // Piste D (08/12) : plus de cercle dans le coin ; c'est toute la carte qui se teinte un instant.
  const blobStyle = useAnimatedStyle(() => ({
    opacity: blobPulse.value * 0.1,
  }));

  // Brillance : une bande claire traverse la carte de gauche à droite.
  const shine = useSharedValue(-1);
  useEffect(() => {
    if (shimmerKey == null) return;
    shine.value = -1;
    shine.value = withDelay(
      120,
      withTiming(1, { duration: 1200, easing: Easing.out(Easing.quad) })
    );
  }, [shimmerKey]);
  const shineStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shine.value * (cardW + 70) }],
  }));

  const card = (
    <View
      // Léger bloom de la couleur sous la carte (rayon large, très transparent) : elle se pose dans le fond.
      style={[styles.heroCard, { boxShadow: `${SURFACE_HIGHLIGHT}, 0 8px 26px -12px ${tint(color, 0.28)}` }]}
      onLayout={(e) => setCardW(e.nativeEvent.layout.width)}
    >
      <LinearGradient
        colors={softSurface(color, 1)}
        start={SURFACE_START}
        end={SURFACE_END}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <Animated.View
        style={[styles.heroBlob, { backgroundColor: color }, blobStyle]}
        pointerEvents="none"
      />

      {shimmerKey != null && cardW > 0 && (
        <Animated.View style={[styles.heroShine, shineStyle]} pointerEvents="none">
          <LinearGradient
            colors={[
              'rgba(255,255,255,0)',
              'rgba(255,255,255,0.16)',
              'rgba(255,255,255,0)',
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}

      <Text style={styles.heroLabel}>{label}</Text>
      {/* Le chiffre roule colonne par colonne (compteur à rouleau) ; jamais de transform sur toute la ligne ni
          d'`adjustsFontSizeToFit` (voir le commentaire sur blobPulse plus haut). Le halo derrière la carte
          pulse en même temps. Un nombre entier (chronos, série) roule dans le bon sens ; le temps (« 3h20 »)
          roule comme un texte. */}
      <View style={styles.heroValueRow}>
        {!rolls ? (
          <Text style={valueStyle} numberOfLines={1}>
            {value}
          </Text>
        ) : count != null ? (
          <RollingNumber value={count} style={valueStyle} />
        ) : (
          <RollText text={value} style={valueStyle} />
        )}
        {unit && <Text style={styles.heroUnit}>{unit}</Text>}
      </View>
      {!!caption && (
        <Text style={styles.heroCaption} numberOfLines={1} adjustsFontSizeToFit>
          {short && cardW > 0 && cardW < 106 ? short : caption}
        </Text>
      )}

      {isPressing && (
        <View
          style={[styles.heroHold, { width: `${progress * 100}%`, backgroundColor: color }]}
          pointerEvents="none"
        />
      )}
    </View>
  );

  if (!onLongPress) return card;

  return (
    <Pressable
      style={styles.heroPressable}
      onPressIn={start}
      onPressOut={cancel}
      // Pas de onPress : la carte n'est pas un bouton, seul l'appui long
      // (2 s, avec son trait de progression) déclenche quelque chose.
    >
      {card}
    </Pressable>
  );
}

/**
 * Un segment de la barre de répartition — un rectangle plein coloré, large
 * proportionnellement à `count` (`flex: count` dans une rangée : la même
 * logique qu'une jauge de stockage empilée). `layout` anime le changement de
 * largeur quand un mode gagne ou perd du terrain d'un scope à l'autre — pas
 * besoin d'un pulse de valeur séparé (contrairement à l'ancienne version en
 * texte) : un segment qui grossit ou rétrécit EST déjà l'animation.
 */
function BreakdownSegment({ count, color }) {
  return (
    <Animated.View
      entering={popIn(0.5, D.medium)}
      exiting={popOut(1, D.fast)}
      layout={LinearTransition.duration(D.base).easing(easeImpact)}
      style={{ flex: count, minWidth: 6, backgroundColor: color || '#FFFFFF' }}
    />
  );
}

// Délai avant l'ouverture automatique d'une carte en sursis : laisse l'écran
// se poser pour que le glissement se voie, au lieu d'arriver déjà ouvert.
const PENDING_OPEN_DELAY_MS = 450;

function SessionRow({ session, onPress, onDelete, onKeep }) {
  const narrow = useWindowDimensions().width < NARROW_SCREEN;
  // Séance arrêtée avant 6 s (lib/history.js) : la carte arrive déjà glissée
  // du côté opposé à la suppression, sur « Annuler la suppression ». Pour la
  // supprimer tout de suite, on la glisse dans l'autre sens comme une autre.
  const pending = !!session.pendingDelete;
  const color = session.color || '#FFFFFF';
  // Une partie de jeu montre l'exercice noté par la personne (« Tractions + Pompes »), sinon le jeu.
  const tag = isGameSession(session) ? gameTagLabel(session) : session.intensity || '—';
  const hasComposition = !!formatMixBreakdown(session);
  const roundsLabel = isGameSession(session)
    ? `${session.reps || 0} rép.`
    : isHomeSession(session)
      ? `${session.completedRounds} ${session.sets ? 'série' : 'exercice'}${session.completedRounds > 1 ? 's' : ''}`
      : session.totalRounds && session.completedRounds != null
        ? `${session.completedRounds} tours`
        : '∞';
  const swipeRef = useRef(null);

  useEffect(() => {
    if (!pending) return undefined;
    const t = setTimeout(() => swipeRef.current?.openLeft(), PENDING_OPEN_DELAY_MS);
    return () => clearTimeout(t);
  }, [pending]);

  // Actions au glissé : une pastille ronde (bouton rond de l'app) au lieu d'un grand rectangle plein à bords droits.
  // « Garder » (vert) pour une séance en sursis, corbeille (rouge) pour la supprimer ; même geste que le constructeur de MIX.
  const renderLeftActions = () => (
    <View style={styles.keepAction}>
      <IconButton
        icon={
          <Svg width={20} height={20} viewBox="0 0 18 18" fill="none">
            <Path
              d="M6 3.5 3 6.5l3 3M3.5 6.5h7a4 4 0 0 1 0 8H7"
              stroke="#0A0A0A"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        }
        size={ROUND_SIZE.nav + 4}
        variant="accent"
        color="#1FC777"
        onPress={() => {
          swipeRef.current?.close();
          onKeep?.();
        }}
        accessibilityLabel="Garder le chrono"
      />
      <Text style={styles.keepLabel}>Garder</Text>
    </View>
  );

  const renderRightActions = () => (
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
          onDelete?.();
        }}
        accessibilityLabel="Supprimer le chrono"
      />
    </View>
  );

  return (
    <Swipeable
      ref={swipeRef}
      renderRightActions={renderRightActions}
      renderLeftActions={pending ? renderLeftActions : undefined}
      overshootRight={false}
      overshootLeft={false}
      friction={2}
      rightThreshold={40}
      leftThreshold={40}
      containerStyle={styles.swipeContainer}
    >
      <Animated.View>
      <PressTap onPress={onPress} style={[styles.row, narrow && styles.rowNarrow, pending && styles.rowPending]}>
        {/* Verre doux teinté de la couleur du mode (plus de rond coloré à bord net dans le coin, plus de contour). */}
        <SoftFill color={color} level={1} />
        <View style={[styles.rowBadge, narrow && styles.rowBadgeNarrow, { backgroundColor: tint(color, 0.2) }]}>
          {isHomeSession(session) ? (
            <AppIcon name="home" size={20} color={color} />
          ) : (
            <Text style={[styles.rowBadgeText, { color }]}>{session.name.slice(0, 4)}</Text>
          )}
        </View>

        <View style={styles.rowInfo}>
          <Text style={styles.rowName}>{session.name}</Text>
          <View style={[styles.rowMeta, narrow && styles.rowMetaNarrow]}>
            <Text style={[styles.rowMetaText, styles.rowMetaFix]} numberOfLines={1}>{formatSessionTime(session.date)}</Text>
            <Dot />
            {hasComposition ? (
              <MixCompositionBar session={session} width={44} height={5} />
            ) : (
              <Text style={[styles.rowMetaText, styles.rowMetaFix]} numberOfLines={1}>{roundsLabel}</Text>
            )}
            <Dot />
            <Text style={[styles.rowMetaText, styles.rowMetaTag]} numberOfLines={1}>
              {tag}
            </Text>
          </View>
        </View>

        <View style={styles.rowDuration}>
          <Text style={styles.rowDurationValue}>
            {formatClock(session.durationSeconds || 0)}
          </Text>
          {/* Au-delà d'une heure le chiffre porte déjà son « h » : jamais « 1h07 min ». */}
          <Text style={styles.rowDurationLabel}>{Math.round(session.durationSeconds || 0) >= 3600 ? 'durée' : 'min'}</Text>
        </View>

        <Svg width={8} height={12} viewBox="0 0 8 12" fill="none">
          <Path
            d="M2 2l4 4-4 4"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </PressTap>
      </Animated.View>
    </Swipeable>
  );
}

function Dot() {
  return <View style={styles.metaDot} />;
}

const findColor = (name) => {
  if (name === GAME_HISTORY_NAME) return GAME_HISTORY_COLOR;
  if (name === HOME_HISTORY_NAME) return HOME_HISTORY_COLOR;
  const t = TIMERS.find((x) => x.name === name);
  return t ? t.color : '#FFFFFF';
};

const styles = StyleSheet.create({
  // Pas de `flex: 1` : dans une FlatList horizontale le conteneur est en
  // flexDirection row, donc flex:1 écraserait la largeur (flexBasis 0) et
  // laisserait la hauteur se faire dicter par le contenu. Largeur et hauteur
  // sont passées explicitement par le pager.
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
    paddingBottom: 8,
  },
  // En-tête qui se replie : le titre au-dessus de la liste, sa ligne d'explication en tête de liste (mêmes marges que
  // l'ancien titre fixe : au repos, rien ne bouge).
  titleRow: {
    paddingHorizontal: 24,
  },
  subtitleLine: {
    paddingHorizontal: 24,
    paddingBottom: 10,
  },

  heroRow: {
    flexDirection: 'row',
    paddingHorizontal: 24,
    gap: SPACE.md,
    // Espacement d'origine : breakdownRow n'a plus de hauteur figée, donc
    // rien à lui laisser ici en permanence — seulement pendant qu'il affiche
    // quelque chose (voir breakdownInner.paddingVertical plus bas).
    marginBottom: SPACE.xl,
  },
  // flex sur le Pressable, pas sur la carte : sans ce relais la carte
  // enveloppée se réduirait à la largeur de son contenu.
  heroPressable: {
    flex: 1,
  },
  heroCard: {
    // `flexGrow`, surtout PAS `flex: 1` : ce raccourci pose flexBasis 0, donc
    // une hauteur de base nulle. Dans le Pressable (axe vertical), plus rien
    // ne donne alors sa hauteur à la rangée — les trois cartes s'écrasent au
    // seul padding et `overflow: hidden` coupe le texte. Tant qu'une carte
    // échappait au Pressable elle servait de gabarit et masquait le problème.
    // Ici flexBasis reste `auto` : le contenu fixe la hauteur, et grow ne sert
    // qu'à égaliser les trois cartes sur la plus haute.
    flexGrow: 1,
    paddingVertical: SPACE.xl,
    paddingHorizontal: SPACE.sm,
    // Verre doux (piste D) : plus de bordure dure, le dégradé teinté est posé dans la carte.
    borderRadius: 26,
    boxShadow: SURFACE_HIGHLIGHT,
    alignItems: 'center',
    overflow: 'hidden',
  },
  heroBlob: {
    ...StyleSheet.absoluteFill,
  },
  heroLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
    letterSpacing: 2.2,
    color: 'rgba(255,255,255,0.62)',
    textTransform: 'uppercase',
    marginBottom: SPACE.sm,
  },
  heroValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  // Taille et hauteur de ligne posées par HeroStat (`valueStyle` : taille qui tient dans la carte, ligne ×1,18).
  heroValue: {
    fontFamily: fonts.display,
    fontSize: HERO_VALUE_MAX,
    letterSpacing: -1,
    lineHeight: Math.ceil(HERO_VALUE_MAX * 1.18),
    includeFontPadding: false,
  },
  heroUnit: {
    fontFamily: fonts.sansSemibold,
    fontSize: 16,
    color: 'rgba(255,255,255,0.5)',
    marginLeft: 2,
  },
  heroCaption: {
    fontFamily: fonts.monoRegular,
    fontSize: 9.5,
    letterSpacing: 0.9,
    color: 'rgba(255,255,255,0.52)',
    marginTop: SPACE.xs,
  },
  heroShine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: -35,
    width: 70,
  },
  heroHold: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 2,
  },

  breakdownRow: {
    // Pas de hauteur figée : la place n'existe QUE pendant que la
    // répartition est affichée, pas en permanence. `layout` sur ce View
    // (posé côté JSX, voir plus bas) anime son passage de 0 à sa hauteur
    // réelle — et inversement à la fin du carrousel, où tout redevient
    // pile comme avant (cartes → filtres directement, sans blanc résiduel).
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breakdownInner: {
    // Pleine largeur pour que la barre s'étire d'un bord à l'autre — l'ancien
    // contenu (chips texte) se contentait de sa largeur de contenu, ce qui
    // laissait `breakdownRow` le recentrer, mais un rectangle plein a besoin
    // de la largeur explicitement pour ne pas se réduire à rien.
    width: '100%',
    alignItems: 'center',
    // La "respiration" demandée ne vaut que pendant l'affichage : elle vit
    // ici, sur le contenu qui apparaît/disparaît, pas sur breakdownRow qui
    // resterait sinon en permanence plus haut qu'avant.
    paddingVertical: SPACE.md,
  },
  breakdownBarTrack: {
    flexDirection: 'row',
    width: '100%',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  breakdownEmpty: {
    fontFamily: fonts.sansMedium,
    fontSize: 10.5,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.50)',
    textAlign: 'center',
  },

  filtersRow: {
    flexGrow: 0,
    marginBottom: SPACE.xl,
  },
  filtersContent: {
    paddingHorizontal: 24,
    gap: SPACE.md,
  },

  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 24,
  },
  // Les séances ont leurs marges (les cartes de tête, la répartition et les filtres ont déjà les leurs).
  sessions: {
    paddingHorizontal: 24,
  },

  bottom: {
    paddingTop: SPACE.md,
    paddingBottom: SPACE.sm,
  },


  // Entre deux jours : 32 (grande section) ; le titre du jour est à 16 de ses séances.
  group: {
    marginBottom: SPACE.xxl,
  },

  moreWrap: {
    alignItems: 'center',
    gap: SPACE.md,
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.md,
  },
  moreHint: {
    fontFamily: fonts.monoRegular,
    fontSize: 10,
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.50)',
  },
  groupLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    textTransform: 'uppercase',
    marginBottom: SPACE.lg,
    paddingHorizontal: SPACE.xs,
  },

  swipeContainer: {
    marginBottom: SPACE.lg,
    borderRadius: 24,
    overflow: 'hidden',
  },
  // Carte d'une séance : verre doux teinté (SoftFill posé dedans), sans contour, rayon 24, 16 entre deux cartes.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    borderRadius: 24,
    padding: SPACE.lg,
    minHeight: 84,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  // Zones qui se découvrent au glissé : seulement la pastille ronde, à sa place (plus de rectangle plein).
  deleteAction: {
    width: 88,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  keepAction: {
    width: 104,
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: SPACE.xs,
  },
  keepLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: 'uppercase',
    paddingLeft: SPACE.sm,
  },
  // Téléphone étroit : la ligne se serre avant de couper son texte.
  rowNarrow: { gap: SPACE.sm, padding: SPACE.md },
  rowBadgeNarrow: { width: 46, height: 46 },
  rowMetaNarrow: { gap: SPACE.xs },
  // Carte en sursis : estompée tant qu'on ne l'a pas gardée.
  rowPending: {
    opacity: 0.55,
  },
  rowBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBadgeText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 1.3,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
  },
  rowName: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginTop: SPACE.xs,
  },
  rowMetaText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.50)',
  },
  // Le dernier mot de la ligne (mode, ou exercices d'une partie) rétrécit au lieu de déborder.
  rowMetaTag: { flexShrink: 1 },
  // L'heure et les tours ne se coupent jamais en deux lignes.
  rowMetaFix: { flexShrink: 0 },
  metaDot: {
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.30)',
  },
  rowDuration: {
    alignItems: 'flex-end',
  },
  rowDurationValue: {
    fontFamily: fonts.monoExtraBold,
    fontSize: 16,
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  rowDurationLabel: {
    fontFamily: fonts.sansSemibold,
    fontSize: 9,
    letterSpacing: 1.8,
    color: 'rgba(255,255,255,0.40)',
    textTransform: 'uppercase',
    marginTop: 2,
  },
});

export default memo(HistoryPage);
