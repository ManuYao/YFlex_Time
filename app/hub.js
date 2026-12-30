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
import useFitLevel from '../hooks/useFitLevel';
import { haptic } from '../hooks/useHaptic';
import { SoftFill } from '../components/common/SoftSurface';
import { GAP_STACK, SPACE } from '../lib/spacing';
import { SURFACE_HIGHLIGHT } from '../lib/softSurface';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import { loadPlanning, todayKey, DAYS } from '../lib/planning';
import {
  loadHistory,
  computeTotals,
  computeStreak,
  historyReadStamp,
  isHistoryStampFresh,
} from '../lib/history';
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
// Le Menu tient ENTIER sur l'écran, noms des ronds compris : hauteur utile demandée par chaque palier
// (0 = la maquette ; 1 = marges et titres resserrés ; 2 = titre du mix sur une ligne ; 3 = l'essentiel).
const FIT_NEEDS = [800, 700, 650, 0];

/**
 * Hub — le menu global, ouvert par le bouton en haut à gauche de l'accueil
 * (v16.2.0). Il remplace l'accès direct à l'historique : trois portes, chacune
 * ouvre sa propre page avec un bouton Retour.
 *
 *   Mon planning    — en haut, sur toute la largeur, avec la semaine à venir.
 *   Mix et Partage  — la grande carte. Le MIX est le point névralgique de l'app
 *                      (≠ le chrono de base) : c'est ce qui porte le freemium,
 *                      le partage entre utilisateurs et coachs.
 *   Mon historique  — les séances faites.
 */
export default function Hub() {
  const router = useRouter();
  const { timers, currentMix, library } = useTimers();
  // Ambiance de saison : null quand le réglage est sur « Aucune » — tout le
  // menu est alors strictement celui d'avant. Elle ne trace plus de liseré : elle teinte
  // seulement le verre doux des tuiles (`SoftFill`), sans bord dur.
  const { ambiance } = useAmbiance();
  const tileTint = ambiance ? ambiance.accent : undefined;
  // `null` tant que rien n'est lu : la carte Planning montre un petit squelette au lieu
  // d'afficher « Rien de prévu » une fraction de seconde.
  const [planning, setPlanning] = useState(null);

  const [sessions, setSessions] = useState(null);
  // L'historique n'est relu au retour sur le Menu que s'il a pu changer (lib/history.js).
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
  const { level, ...fit } = useFitLevel(FIT_NEEDS, { spare: LIST_BOTTOM_PAD - SPACE.sm });
  const tight = level > 0;
  const oneLine = level > 1;
  const bare = level > 2;
  const menuFits = viewportH > 0 && contentH > 0 && contentH - (tight ? 0 : LIST_BOTTOM_PAD) <= viewportH + 1;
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

  // Le planning est libre pour tous (seul le lancement depuis lui est Premium).
  const today = todayKey();
  const todayCount = planning?.[today]?.blocks?.length ?? 0;
  const planningSummary =
    planning === null
      ? null
      : todayCount === 0
        ? 'Rien aujourd\'hui'
        : `${todayCount} bloc${todayCount > 1 ? 's' : ''} aujourd'hui`;

  // La petite ligne sous « Historique » : la série en cours, sinon le nombre de chronos.
  const historyNote = useMemo(() => {
    if (sessions === null) return ' ';
    if (sessions.length === 0) return 'Aucun chrono';
    const streak = computeStreak(sessions);
    if (streak >= 2) return `${streak} jours de suite`;
    const { count } = computeTotals(sessions);
    return `${count} chrono${count > 1 ? 's' : ''}`;
  }, [sessions]);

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
          contentContainerStyle={[styles.listContent, tight && styles.listContentTight, bare && styles.listContentBare]}
          showsVerticalScrollIndicator={false}
          // Le menu tient sur un écran : il reste RIGIDE (plus de défilement par accident). Il ne
          // défile que sur un très petit écran où il ne tient vraiment pas.
          scrollEnabled={!tipsOn && !menuFits}
          bounces={false}
          overScrollMode="never"
          onLayout={(e) => {
            setViewportH(e.nativeEvent.layout.height);
            fit.onLayout(e);
          }}
          onContentSizeChange={(w, h) => {
            setContentH(h);
            fit.onContentSizeChange(w, h);
          }}
          scrollEventThrottle={32}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
        >
          {/* ── Planning : toute la largeur, avec la semaine ── */}
          <Reveal index={0}>
            <View ref={targets.planning} collapsable={false}>
              <HubPlanning
                summary={planningSummary}
                tight={tight}
                bare={bare}
                planning={planning}
                today={today}
                tint={tileTint}
                onPress={() => go({ pathname: '/history', params: { page: 'planning' } })}
              />
            </View>
          </Reveal>

          {/* ── Mix et Partage : la grande carte ── */}
          <Reveal index={1}>
            <View ref={targets.mix} collapsable={false}>
            <PressTap
              onPress={() => go('/mix-hub')}
              onHapticIn={haptic.light}
              quietRepeat
              tapScale={0.98}
              accessibilityLabel="Ouvrir Mix et Partage"
              style={[styles.mixCard, tight && styles.mixCardTight, bare && styles.mixCardBare]}
            >
              <LinearGradient
                colors={mixBg}
                locations={[0, 0.5, 1]}
                start={{ x: 0.2, y: 0 }}
                end={{ x: 0.8, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              {/* L'anneau à graduations, signature de l'app, en filigrane. */}
              <View style={[styles.mixRing, tight && styles.mixRingTight, bare && styles.mixRingBare]} pointerEvents="none">
                <TickRing
                  progress={0.75}
                  size={240}
                  colorActive="rgba(255,255,255,0.30)"
                  colorInactive="rgba(255,255,255,0.10)"
                />
              </View>

              <View style={[styles.mixTop, tight && styles.mixTopTight]}>
                <View style={styles.mixBadge}>
                  <AppIcon name="mix" size={22} color="#FFFFFF" />
                </View>
                <Text style={styles.mixTag}>LE CŒUR DE L'APP</Text>
              </View>

              <Text
                style={[styles.mixTitle, tight && styles.mixTitleTight, bare && styles.mixTitleBare]}
                numberOfLines={oneLine ? 1 : 2}
              >
                MIX ET{oneLine ? ' ' : '\n'}PARTAGE
              </Text>
              {bare ? null : (
                <Text style={[styles.mixText, tight && styles.mixTextTight]}>
                  Compose tes séances, partage-les avec tes amis, retrouve celles de ton coach.
                </Text>
              )}

              {hasMix ? (
                <View style={[styles.mixCurrent, tight && styles.mixCurrentTight]}>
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

              <View style={[styles.mixFoot, tight && styles.mixFootTight]}>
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

          {/* ── Historique, Jeux, Maison : trois ronds, centrés dans la place qui reste ── */}
          <View style={styles.roundsArea}>
            <View style={styles.rounds}>
              <Reveal index={2} style={styles.roundWrap}>
                <View ref={targets.history} collapsable={false}>
                  <HubRound small={bare} icon="history" title="Historique" note={historyNote} tint={tileTint} onPress={() => go('/history')} />
                </View>
              </Reveal>
              <Reveal index={3} style={styles.roundWrap}>
                <View ref={targets.games} collapsable={false}>
                  <HubRound small={bare} icon="puzzle" title="Jeux" note="3 jeux" tint={tileTint} onPress={() => go('/games')} />
                </View>
              </Reveal>
              <Reveal index={4} style={styles.roundWrap}>
                <HubRound small={bare} icon="home" title="Maison" note="Sans matériel" tint={tileTint} onPress={() => go('/maison')} />
              </Reveal>
            </View>
          </View>
        </SoftScrollView>
      </SafeAreaView>

      {/* Bulles d'explication : au-dessus de tout le menu, montées seulement quand il faut. */}
      {tipsOn ? <SpotlightTips steps={HUB_TIPS} measureTarget={measureTarget} onDone={closeTips} /> : null}
    </GradientBackground>
  );
}

// Verre doux : un dégradé translucide (teinté par l'ambiance de saison quand il y en a une) et un
// reflet d'un pixel, jamais de liseré dur. La semaine reprend les codes du Planning : aujourd'hui en
// blanc avec un point rouge, un point blanc sur les jours qui ont un bloc.
function HubPlanning({ summary, planning, today, onPress, tint, tight, bare }) {
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.light}
      quietRepeat
      tapScale={0.98}
      accessibilityLabel="Mon planning"
      style={[styles.plan, tight && styles.planTight, bare && styles.planBare]}
    >
      <SoftFill color={tint} level={2} />
      <View style={styles.planHead}>
        <Text style={[styles.planTitle, tight && styles.planTitleTight]} numberOfLines={1}>
          MON PLANNING
        </Text>
        {summary == null ? (
          <SkeletonGroup style={styles.planSkeleton}>
            <SkeletonBlock width="100%" height={11} radius={6} />
          </SkeletonGroup>
        ) : (
          <Text style={styles.planSummary} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {summary} ›
          </Text>
        )}
      </View>
      <View style={styles.week}>
        {DAYS.map((d) => {
          const isToday = d.key === today;
          const full = (planning?.[d.key]?.blocks?.length ?? 0) > 0;
          return (
            <View key={d.key} style={[styles.day, bare && styles.dayBare, isToday ? styles.dayToday : null]}>
              <Text style={[styles.dayLetter, isToday ? styles.dayLetterToday : null]}>
                {d.short.charAt(0)}
              </Text>
              <View style={[styles.dayDot, full ? styles.dayDotFull : null, isToday ? styles.dayDotToday : null]} />
            </View>
          );
        })}
      </View>
    </PressTap>
  );
}

function HubRound({ icon, title, note, onPress, tint, small }) {
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.light}
      quietRepeat
      tapScale={0.95}
      accessibilityLabel={title}
      style={styles.roundItem}
    >
      <View style={[styles.round, small && styles.roundSmall]}>
        <SoftFill color={tint} level={2} />
        <AppIcon name={icon} size={28} color="#FFFFFF" />
      </View>
      <Text style={styles.roundTitle} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.roundNote} numberOfLines={1}>
        {note}
      </Text>
    </PressTap>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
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
    flexGrow: 1,
  },

  listContentTight: { gap: SPACE.lg, paddingBottom: SPACE.md },
  listContentBare: { gap: SPACE.md, paddingBottom: SPACE.sm },

  // Carte MIX — overflow hidden pour que le filigrane de l'anneau soit découpé aux coins arrondis.
  // Plus de liseré : la forme est tenue par le dégradé du mode et le reflet d'un pixel en haut.
  mixCard: {
    borderRadius: 28,
    overflow: 'hidden',
    padding: SPACE.xl,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  mixCardTight: { padding: SPACE.xl - 4 },
  mixCardBare: { padding: SPACE.lg },
  mixRing: {
    position: 'absolute',
    top: -60,
    right: -70,
    opacity: 0.9,
  },
  // Carte plus basse : l'anneau remonte, il ne passe jamais sur le texte.
  mixRingTight: { top: -88 },
  mixRingBare: { top: -120, right: -120 },
  mixTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    marginBottom: SPACE.lg,
  },
  mixTopTight: { marginBottom: SPACE.sm },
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
  mixTitleTight: { fontSize: 38, lineHeight: 45 },
  mixTitleBare: { fontSize: 32, lineHeight: 38 },
  mixText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.82)',
    marginTop: SPACE.md,
    maxWidth: 270,
  },
  mixTextTight: { marginTop: SPACE.xs },
  mixCurrentTight: { marginTop: SPACE.md },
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
  mixFootTight: { marginTop: SPACE.sm },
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

  // Bloc Planning : même écriture de titre que la carte Mix, la semaine dessous.
  plan: {
    borderRadius: 28,
    overflow: 'hidden',
    padding: SPACE.xl,
    gap: SPACE.lg,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  planTight: { padding: SPACE.xl - 4, gap: SPACE.md },
  planBare: { padding: SPACE.lg, gap: SPACE.sm },
  planHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
  },
  // Police des titres : lineHeight à ×1,18 de la taille au moins (piège n°15).
  planTitleTight: { fontSize: 26, lineHeight: 31 },
  planTitle: {
    flexShrink: 0,
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 0.5,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  planSummary: {
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: 'rgba(255,255,255,0.66)',
  },
  planSkeleton: {
    width: 96,
  },
  week: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  day: {
    width: 34,
    alignItems: 'center',
    gap: SPACE.sm,
    paddingVertical: SPACE.sm,
    borderRadius: 17,
  },
  dayBare: { width: 30, gap: SPACE.xs, paddingVertical: 6 },
  dayToday: {
    backgroundColor: '#FFFFFF',
  },
  dayLetter: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
  },
  dayLetterToday: {
    color: '#0A0A0A',
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  dayDotFull: {
    backgroundColor: '#FFFFFF',
  },
  dayDotToday: {
    backgroundColor: '#FF5454',
  },

  // Les trois ronds : trois parts égales, chacun centré dans la sienne.
  roundsArea: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingTop: SPACE.sm,
  },
  rounds: {
    flexDirection: 'row',
  },
  roundWrap: {
    flexGrow: 1,
    flexBasis: 0,
  },
  roundItem: {
    alignItems: 'center',
  },
  round: {
    width: 80,
    height: 80,
    borderRadius: 40,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  roundSmall: { width: 64, height: 64, borderRadius: 32 },
  roundTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 14,
    color: '#FFFFFF',
    marginTop: SPACE.sm,
  },
  roundNote: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
    marginTop: SPACE.xs,
  },
});
