import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import PressTap from '../components/common/PressTap';
import AppIcon from '../components/common/AppIcon';
import Reveal from '../components/common/Reveal';
import TickRing from '../components/common/TickRing';
import AmbianceBackdrop from '../components/common/AmbianceBackdrop';
import { SkeletonGroup, SkeletonBlock } from '../components/common/Skeleton';
import '../components/common/MixPill';
import SpotlightTips from '../components/screens/SpotlightTips';
import { HUB_TIPS, loadHubTipsSeen, markHubTipsSeen, shouldShowHubTips } from '../lib/hubTips';
import { useTimers } from '../contexts/TimersContext';
import useAmbiance from '../hooks/useAmbiance';
import { haptic } from '../hooks/useHaptic';
import { SoftFill } from '../components/common/SoftSurface';
import { GAP_SIDE, GAP_STACK, SPACE } from '../lib/spacing';
import { SURFACE_HIGHLIGHT } from '../lib/softSurface';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import {
  loadHistory,
  computeTotals,
  computeScopedTotals,
  computeStreak,
  streakRemainingDays,
  historyReadStamp,
  isHistoryStampFresh,
} from '../lib/history';
import { loadPlanning, todayKey } from '../lib/planning';
import { getBlockType, getBlockDuration, getMixTotalDuration, hasEstimatedDuration } from '../lib/mix-blocks';
import { formatMixClock } from '../lib/formatters';
import { SOFT_EDGE } from '../lib/softEdge';
import { whenCalm } from '../lib/calmFrames';
import SoftScrollView from '../components/common/SoftScroll';

// Dégradé du MIX, repris tel quel de lib/timers-config.js (via le contexte) :
// la carte du hub est « un MIX » avant d'être un lien.
const FALLBACK_MIX_BG = ['#9575FF', '#4B2FC9', '#1A0D52'];
// Marge sous la dernière tuile (voir `listContent`).
const LIST_BOTTOM_PAD = 32;

/**
 * Hub — le menu global, ouvert par le bouton en haut à gauche de l'accueil
 * (v16.2.0). Il remplace l'accès direct à l'historique : trois portes, chacune
 * ouvre sa propre page avec un bouton Retour.
 *
 *   Mix et Partage  — la grande carte. Le MIX est le point névralgique de l'app
 *                      (≠ le chrono de base) : c'est ce qui porte le freemium,
 *                      le partage entre utilisateurs et coachs.
 *   Mon historique  — les séances faites.
 *   Mon planning    — la semaine à venir.
 */
export default function Hub() {
  const router = useRouter();
  const { timers, currentMix, library } = useTimers();
  // Ambiance de saison : null quand le réglage est sur « Aucune » — tout le
  // menu est alors strictement celui d'avant. Elle ne trace plus de liseré : elle teinte
  // seulement le verre doux des tuiles (`SoftFill`), sans bord dur.
  const { ambiance } = useAmbiance();
  const tileTint = ambiance ? ambiance.accent : undefined;
  // `null` tant que rien n'est lu : les tuiles montrent un petit squelette au lieu
  // d'afficher « Aucune séance » / « Rien de prévu » une fraction de seconde.
  const [sessions, setSessions] = useState(null);
  const [planning, setPlanning] = useState(null);

  // L'historique n'est relu au retour sur le Menu que s'il a pu changer (lot 11, fluidité, 25/12/2026 ; lib/history.js).
  const historyStampRef = useRef(null);
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      if (!isHistoryStampFresh(historyStampRef.current)) {
        const stamp = historyReadStamp();
        loadHistory().then((list) => {
          if (cancelled) return;
          historyStampRef.current = stamp;
          setSessions(list.filter((s) => !s.pendingDelete));
        });
      }
      loadPlanning().then((p) => {
        if (!cancelled) setPlanning(p);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  // Petites bulles d'explication (lib/hubTips.js) : on mesure chaque entrée pour
  // l'éclairer. `scrollYRef` suit le défilement pour pouvoir ramener à l'écran
  // une entrée cachée (petit téléphone) avant de la mesurer.
  const scrollRef = useRef(null);
  const scrollYRef = useRef(0);
  // Hauteur visible et hauteur du contenu : si seule la marge du bas dépasse, rien à faire défiler.
  const [viewportH, setViewportH] = useState(0);
  const [contentH, setContentH] = useState(0);
  const menuFits = viewportH > 0 && contentH > 0 && contentH - LIST_BOTTOM_PAD <= viewportH + 1;
  const targets = useRef({
    mix: React.createRef(),
    history: React.createRef(),
    planning: React.createRef(),
    games: React.createRef(),
  }).current;
  const [tipsOn, setTipsOn] = useState(false);
  const dataReady = sessions !== null && planning !== null;

  // Elles démarrent une fois les tuiles remplies (leur hauteur ne bouge plus) et
  // les animations d'entrée finies, jamais pendant un retour depuis une sous-page
  // (le menu reste monté dessous : cet effet ne rejoue pas).
  useEffect(() => {
    if (!dataReady) return undefined;
    let cancelled = false;
    let timer = null;
    let stop = null;
    loadHubTipsSeen().then((seen) => {
      if (cancelled || !shouldShowHubTips({ seen })) return;
      // La cascade des tuiles (components/common/Reveal.js) part quand l'écran est calme, après le rideau : les bulles
      // attendent SON tour dans la file des effets (ordre 2, juste après la cascade) puis un court répit, sinon
      // elles mesureraient les tuiles en plein mouvement et l'éclairage tomberait à côté.
      stop = whenCalm(
        () => {
          timer = setTimeout(() => {
            if (!cancelled) setTipsOn(true);
          }, 400);
        },
        { order: 2, claim: 0 }
      );
    });
    return () => {
      cancelled = true;
      if (stop) stop();
      if (timer) clearTimeout(timer);
    };
  }, [dataReady]);

  const closeTips = useCallback(() => {
    setTipsOn(false);
    markHubTipsSeen();
  }, []);

  const measureTarget = useCallback(
    (id) =>
      new Promise((resolve) => {
        const target = targets[id]?.current;
        const list = scrollRef.current;
        if (!target?.measureInWindow || !list?.measureInWindow) {
          resolve(null);
          return;
        }
        const read = (onRect) =>
          list.measureInWindow((_lx, ly, _lw, lh) => {
            target.measureInWindow((x, y, width, height) => onRect({ x, y, width, height }, ly, lh));
          });
        read((r, ly, lh) => {
          const top = ly + 8;
          const bottom = ly + lh - 8;
          const delta = r.y < top ? r.y - top : r.y + r.height > bottom ? r.y + r.height - bottom : 0;
          if (!delta) {
            resolve(r.width > 0 && r.height > 0 ? r : null);
            return;
          }
          // Entrée cachée : on fait défiler, puis on mesure à sa nouvelle place.
          list.scrollTo?.({ y: Math.max(0, scrollYRef.current + delta), animated: false });
          setTimeout(() => {
            read((r2) => resolve(r2.width > 0 && r2.height > 0 ? r2 : null));
          }, 90);
        });
      }),
    [targets]
  );

  const mixTimer = timers.find((t) => t.id === 'mix');
  const mixBg = mixTimer?.bgColors ?? FALLBACK_MIX_BG;

  const historySummary = useMemo(() => {
    if (sessions === null) return null;
    if (sessions.length === 0) return 'Aucun chrono pour l\'instant';
    // Du jour quand une séance a été faite aujourd'hui, sinon le cumul de toujours.
    const today = computeScopedTotals(sessions, 'day');
    const { count, timeLabel } = today.count > 0 ? today : computeTotals(sessions);
    const streak = computeStreak(sessions);
    const base = `${count} chrono${count > 1 ? 's' : ''}${today.count > 0 ? " aujourd'hui" : ''} · ${timeLabel}`;
    if (streak < 2) return base;
    const left = streakRemainingDays(sessions);
    // Une idée par ligne : les phrases ne se coupent plus au milieu d'une expression.
    return `${base}\n${streak} jours de suite\nil te reste ${left} j`;
  }, [sessions]);

  // Le planning est libre pour tous (seul le lancement depuis lui est Premium).
  const planningSummary = useMemo(() => {
    if (planning === null) return null;
    const blocks = planning?.[todayKey()]?.blocks ?? [];
    if (blocks.length === 0) return 'Rien de prévu aujourd\'hui';
    return `Aujourd'hui · ${blocks.length} bloc${blocks.length > 1 ? 's' : ''}`;
  }, [planning]);

  const blocks = currentMix?.blocks ?? [];
  const hasMix = blocks.length > 0;
  const totalSec = hasMix ? getMixTotalDuration(blocks) : 0;

  // La vibration vient du toucher de la tuile elle-même (`onHapticIn` + `quietRepeat` : une seule
  // fois de suite sur le même élément), plus d'ici.
  const go = (route) => {
    router.push(route);
  };

  return (
    <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
      {/* Décor de saison : derrière tout (lueur, motifs qui flottent, passage rare). */}
      <AmbianceBackdrop tone="light" />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton
            icon="back"
            halo="left"
            haptic={haptic.light}
            onPress={() => goBackSafe(router)}
            accessibilityLabel="Retour"
          />
          <Text style={styles.topTitle}>Menu</Text>
          <IconButton
            icon="gear"
            halo="right"
            haptic={haptic.light}
            onPress={() => router.push('/settings')}
            accessibilityLabel="Réglages"
          />
        </View>

        <SoftScrollView
          fadingEdgeLength={SOFT_EDGE}
          ref={scrollRef}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          // Le menu tient sur un écran : il reste RIGIDE (plus de défilement par accident). Il ne
          // défile que sur un très petit écran où il ne tient vraiment pas.
          scrollEnabled={!tipsOn && !menuFits}
          bounces={false}
          overScrollMode="never"
          onLayout={(e) => setViewportH(e.nativeEvent.layout.height)}
          onContentSizeChange={(_w, h) => setContentH(h)}
          scrollEventThrottle={32}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
        >
          {/* ── Mix et Partage : la grande carte ── */}
          <Reveal index={0}>
            <View ref={targets.mix} collapsable={false}>
            <PressTap
              onPress={() => go('/mix-hub')}
              onHapticIn={haptic.light}
              quietRepeat
              tapScale={0.98}
              accessibilityLabel="Ouvrir Mix et Partage"
              style={styles.mixCard}
            >
              <LinearGradient
                colors={mixBg}
                locations={[0, 0.5, 1]}
                start={{ x: 0.2, y: 0 }}
                end={{ x: 0.8, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              {/* L'anneau à graduations, signature de l'app, en filigrane. */}
              <View style={styles.mixRing} pointerEvents="none">
                <TickRing
                  progress={0.75}
                  size={240}
                  colorActive="rgba(255,255,255,0.30)"
                  colorInactive="rgba(255,255,255,0.10)"
                />
              </View>

              <View style={styles.mixTop}>
                <View style={styles.mixBadge}>
                  <AppIcon name="mix" size={22} color="#FFFFFF" />
                </View>
                <Text style={styles.mixTag}>LE CŒUR DE L'APP</Text>
              </View>

              <Text style={styles.mixTitle}>MIX ET{'\n'}PARTAGE</Text>
              <Text style={styles.mixText}>
                Compose tes séances, partage-les avec tes amis, retrouve celles de ton coach.
              </Text>

              {hasMix ? (
                <View style={styles.mixCurrent}>
                  <View style={styles.timeline}>
                    {blocks.map((b) => {
                      const type = getBlockType(b.type);
                      return (
                        <View
                          key={b.id}
                          style={[
                            styles.timelineSeg,
                            {
                              flex: Math.max(0.001, getBlockDuration(b)) / Math.max(1, totalSec),
                              backgroundColor: type?.color || '#FFFFFF',
                            },
                          ]}
                        />
                      );
                    })}
                  </View>
                  <Text style={styles.mixCurrentText} numberOfLines={1}>
                    {currentMix?.name || 'Mon mix'} · {blocks.length} bloc{blocks.length > 1 ? 's' : ''} ·{' '}
                    {hasEstimatedDuration(blocks) ? '~' : ''}
                    {formatMixClock(totalSec)}
                  </Text>
                </View>
              ) : (
                <Text style={styles.mixCurrentText}>Aucun mix pour l'instant — crée le premier.</Text>
              )}

              <View style={styles.mixFoot}>
                <Text style={styles.mixFootText}>
                  {library.length} enregistré{library.length > 1 ? 's' : ''}
                </Text>
                <View style={styles.mixGo}>
                  <AppIcon name="play" size={14} color="#0A0A0A" />
                </View>
              </View>
            </PressTap>
            </View>
          </Reveal>

          {/* ── Historique et Planning : deux tuiles ── */}
          <View style={styles.tiles}>
            <Reveal index={1} style={styles.tileWrap}>
              <View ref={targets.history} collapsable={false} style={styles.tileMeasure}>
                <HubTile
                  icon="history"
                  title="Mon historique"
                  summary={historySummary}
                  tint={tileTint}
                  onPress={() => go('/history')}
                />
              </View>
            </Reveal>
            <Reveal index={2} style={styles.tileWrap}>
              <View ref={targets.planning} collapsable={false} style={styles.tileMeasure}>
                <HubTile
                  icon="calendar"
                  title="Mon planning"
                  summary={planningSummary}
                  tint={tileTint}
                  onPress={() => go({ pathname: '/history', params: { page: 'planning' } })}
                />
              </View>
            </Reveal>
            <Reveal index={3} style={styles.tileWrap}>
              <View ref={targets.games} collapsable={false} style={styles.tileMeasure}>
                <HubTile
                  icon="puzzle"
                  title="Jeux"
                  summary="Fais du sport en t’amusant"
                  tint={tileTint}
                  compact
                  onPress={() => go('/games')}
                />
              </View>
            </Reveal>
            <Reveal index={4} style={styles.tileWrap}>
              <View style={styles.tileMeasure}>
                <HubTile
                  icon="home"
                  title="Maison"
                  summary="Sans matériel"
                  tag="NOUVEAU"
                  tint={tileTint}
                  compact
                  onPress={() => go('/maison')}
                />
              </View>
            </Reveal>
          </View>
        </SoftScrollView>
      </SafeAreaView>

      {/* Bulles d'explication : au-dessus de tout le menu, montées seulement quand il faut. */}
      {tipsOn ? <SpotlightTips steps={HUB_TIPS} measureTarget={measureTarget} onDone={closeTips} /> : null}
    </GradientBackground>
  );
}

// Tuile du menu en verre doux : un dégradé translucide (teinté par l'ambiance de saison quand il y en
// a une) et un reflet d'un pixel, jamais de liseré dur. La flèche est en haut à droite, sur la ligne de
// l'icône : elle ne peut plus recouvrir le résumé.
function HubTile({ icon, title, summary, onPress, tint, compact = false, tag }) {
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.light}
      quietRepeat
      tapScale={0.97}
      accessibilityLabel={title}
      containerStyle={styles.tileContainer}
      style={[styles.tile, compact ? styles.tileCompact : null]}
    >
      <SoftFill color={tint} level={2} />
      <View style={styles.tileHead}>
        <View style={styles.tileIcon}>
          <AppIcon name={icon} size={26} color="#FFFFFF" />
        </View>
        <View style={styles.tileEnd}>
          {tag ? <Text style={styles.tileTag}>{tag}</Text> : null}
          <Text style={styles.tileChevron}>›</Text>
        </View>
      </View>
      <Text style={styles.tileTitle} numberOfLines={2}>
        {title}
      </Text>
      {summary == null ? (
        <SkeletonGroup style={styles.tileSkeleton}>
          <SkeletonBlock width="92%" height={11} radius={6} />
          <SkeletonBlock width="64%" height={11} radius={6} />
        </SkeletonGroup>
      ) : (
        <Text style={styles.tileSummary} numberOfLines={4}>
          {summary}
        </Text>
      )}
    </PressTap>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  tileSkeleton: {
    gap: SPACE.sm,
    paddingTop: SPACE.xs,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.lg,
    paddingBottom: SPACE.lg,
  },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  list: { flex: 1 },
  // Mêmes marges latérales que la barre du haut (24) : le bord des cartes tombe sous celui des boutons.
  listContent: {
    paddingHorizontal: SPACE.xl,
    paddingBottom: LIST_BOTTOM_PAD,
    gap: GAP_STACK,
  },

  // Carte MIX — overflow hidden pour que le filigrane de l'anneau soit découpé aux coins arrondis.
  // Plus de liseré : la forme est tenue par le dégradé du mode et le reflet d'un pixel en haut.
  mixCard: {
    borderRadius: 28,
    overflow: 'hidden',
    padding: SPACE.xl,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  mixRing: {
    position: 'absolute',
    top: -60,
    right: -70,
    opacity: 0.9,
  },
  mixTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    marginBottom: SPACE.lg,
  },
  mixBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  mixTag: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.6,
    color: 'rgba(255,255,255,0.78)',
  },
  // Police des chiffres/titres : lineHeight à ×1,18 de la taille, jamais égal (piège n°15).
  mixTitle: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 52,
    letterSpacing: 0.5,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  mixText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.82)',
    marginTop: SPACE.md,
    maxWidth: 270,
  },
  mixCurrent: {
    marginTop: SPACE.lg,
  },
  timeline: {
    flexDirection: 'row',
    height: 5,
    gap: 2,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: SPACE.sm,
  },
  timelineSeg: {
    height: 5,
    borderRadius: 2,
  },
  mixCurrentText: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.88)',
    marginTop: SPACE.xs,
  },
  mixFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACE.lg,
  },
  mixFootText: {
    fontFamily: fonts.sansSemibold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.70)',
  },
  mixGo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Tuiles : deux colonnes (écart de côté 12), qui passent l'une sous l'autre si la fenêtre est
  // étroite (minWidth) plutôt que de s'écraser ; écart vertical entre rangées = blocs empilés (24).
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: GAP_SIDE,
    rowGap: GAP_STACK,
  },
  tileWrap: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 150,
  },
  tileCompact: {
    minHeight: 0,
  },
  // Repère de mesure des bulles d'explication : une vue simple autour de la
  // tuile, qui garde la hauteur de la rangée (flexGrow, jamais flex: 1).
  tileMeasure: {
    flexGrow: 1,
  },
  // Les deux tuiles d'une rangée ont la même hauteur, même si l'une des deux
  // résume sur plus de lignes que l'autre.
  tileContainer: {
    flex: 1,
  },
  // Verre doux : pas de fond plein ni de contour, `SoftFill` est posé en premier enfant.
  tile: {
    flex: 1,
    minHeight: 170,
    padding: SPACE.lg,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  tileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.lg,
  },
  tileIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  tileTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 17,
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  tileSummary: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.68)',
    marginTop: SPACE.sm,
  },
  tileEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  tileTag: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 10,
    letterSpacing: 2,
    color: '#8AC4FF',
  },
  tileChevron: {
    fontFamily: fonts.sansBold,
    fontSize: 22,
    color: 'rgba(255,255,255,0.45)',
  },
});
