import { Fragment, memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import BarChart from '../common/BarChart';
import Button from '../common/Button';
import HeatmapGrid from '../common/HeatmapGrid';
import PressTap from '../common/PressTap';
import Reveal from '../common/Reveal';
import { SoftFill } from '../common/SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { fonts } from '../../lib/fonts';
import { easeImpact } from '../../lib/animations';
import { withAlpha } from '../../lib/phase-colors';
import { haptic } from '../../hooks/useHaptic';
import { useProfileStill } from './profileMotion';
import { durationWords } from '../../lib/profileInsights';
import { buildActivityViews, nextViewId, pickView, splitActivityViews } from '../../lib/activityViews';
import { loadActivityMode, saveActivityMode } from '../../lib/activityMode';
import { setActivityFloat } from '../../lib/activityFloat';
import { setActivityFocus, tapZone } from '../../lib/activityFocus';
import {
  ACTIVITY_SHARE_MAX,
  SHARE_FILTERS,
  SHARE_PAGE_FIRST,
  activityBlockKey,
  filterShareViews,
  nextShareLimit,
  sanitizeActivityIds,
  shareMoreCount,
} from '../../lib/activityShareShape';

// « Activité » du Profil › Stats, version dynamique (demande du 08/12/2026) : la carte montre la vue la
// plus pertinente du moment, un appui passe à la suivante (comme « Ce que je remarque »), « Voir plus »
// ouvre une seconde carte qui fonctionne pareil. Un réglage permet de tout afficher d'un coup.
// Règles de choix des vues : lib/activityViews.js (aucune vue Premium visible pour un non-abonné).

// Même repère que « Ce que je remarque » : « + » (un plus) ou « → » (une invitation).
const TONE_MARK = {
  plus: { glyph: '+', color: '#4FD08A' },
  nudge: { glyph: '→', color: '#F0B35A' },
};

const CHART_COLOR = '#FFFFFF';

const formatBarValue = (view) =>
  view.chart?.valueFormat === 'duration' ? (v) => durationWords(v * 60) : (v) => String(v);

function ViewBody({ view, interactive }) {
  if (view.kind === 'heat') {
    return <HeatmapGrid weeks={view.heat.weeks} dayLabels={view.heat.dayLabels} />;
  }
  if (view.kind === 'rows') {
    const max = Math.max(1, ...view.rows.map((r) => r.count));
    return (
      <View style={styles.rows}>
        {view.rows.map((r) => (
          <View key={r.id}>
            <View style={styles.rowHead}>
              <View style={[styles.dot, { backgroundColor: r.color }]} />
              <Text style={styles.rowLabel} numberOfLines={1}>{r.label}</Text>
              <Text style={styles.rowCount}>{r.count}</Text>
              <Text style={styles.rowPct}>{`${r.pct} %`}</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.max(3, (r.count / max) * 100)}%`, backgroundColor: r.color }]} />
            </View>
          </View>
        ))}
      </View>
    );
  }
  return (
    <BarChart
      key={view.id}
      data={view.chart.data}
      labels={view.chart.labels}
      height={170}
      color={CHART_COLOR}
      dimOpacity={0.5}
      initialIndex={view.chart.highlight}
      formatValue={formatBarValue(view)}
      interactive={interactive}
    />
  );
}

/**
 * Une carte d'activité. `onNext` renseigné = carte dynamique (un appui change de vue, des points
 * montrent où l'on en est) ; absent = carte fixe du mode « tout afficher » (les barres se touchent).
 */
export function ActivityCard({ view, onNext = null, count = 1, position = 0 }) {
  const still = useProfileStill();
  const dynamic = !!onNext && count > 1;
  const fade = useSharedValue(1);
  const mounted = useRef(false);

  // Vue suivante : l'ancienne s'efface, le contenu change, la nouvelle monte en fondu.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (!still) fade.value = withTiming(1, { duration: 320, easing: easeImpact });
  }, [view.id]);
  // `onNext` rend false quand il n'y a pas d'autre vue à montrer : le contenu revient alors tout seul.
  // `step` : 1 = vue suivante (appui à droite), -1 = vue précédente (appui à gauche).
  const advance = (step) => {
    if (onNext(step) === false) fade.value = withTiming(1, { duration: 200 });
  };
  const go = (step) => {
    if (!dynamic) return;
    if (still) {
      advance(step);
      return;
    }
    fade.value = withTiming(0, { duration: 130 }, (finished) => {
      if (finished) runOnJS(advance)(step);
    });
  };
  // Trois zones (lib/activityFocus.js, `tapZone`) : le bord gauche = en arrière, le bord droit = en avant (se tromper
  // ne force plus à tout refaire), le CENTRE agrandit la carte sur un fond flouté (10/12/2026, components/screens/ActivityFocus.js).
  const box = useRef(null);
  const cardRef = useRef(null);
  const openFocus = () => {
    const node = cardRef.current;
    if (!node?.measureInWindow) return;
    node.measureInWindow((x, y, w, h) => {
      if (w > 0 && h > 0) setActivityFocus({ rect: { x, y, w, h }, view });
    });
  };
  // Le rebond d'appui n'a lieu que sur les bords (vue précédente / suivante) : au centre, qui agrandit, la carte ne bouge pas.
  const edgeRect = useRef(null);
  const trackEdges = () => {
    box.current?.measureInWindow?.((x, _y, w) => {
      if (w > 0) edgeRect.current = { x, w };
    });
  };
  const edgeScale = (e) => {
    const px = e?.nativeEvent?.pageX;
    const r = edgeRect.current;
    trackEdges(); // remesure à chaque toucher (la page peut avoir glissé) : sert au toucher suivant
    if (px == null || !r) return 1; // position inconnue : pas de rebond (jamais de rebond « par défaut »)
    return tapZone((px - r.x) / r.w) === 'focus' ? 1 : 0.98;
  };
  const next = (e) => {
    const px = e?.nativeEvent?.pageX;
    if (px == null || !box.current) {
      go(1);
      return;
    }
    box.current.measureInWindow((x, _y, w) => {
      const zone = tapZone(w > 0 ? (px - x) / w : NaN);
      if (zone === 'focus') openFocus();
      else go(zone === 'prev' ? -1 : 1);
    });
  };
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: (1 - fade.value) * 10 }],
  }));

  const tone = TONE_MARK[view.tone] || TONE_MARK.plus;
  const content = (
    <View ref={box} collapsable={false} onLayout={trackEdges}>
      <Animated.View style={bodyStyle}>
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title} numberOfLines={1}>{view.title}</Text>
            <Text style={styles.subtitle} numberOfLines={2}>{view.subtitle}</Text>
          </View>
          <View style={styles.headRight}>
            <Text style={styles.rightLabel}>{view.rightLabel}</Text>
            <Text style={styles.rightValue}>{view.rightValue}</Text>
          </View>
        </View>
        <ViewBody view={view} interactive={!dynamic} />
        <View style={styles.foot}>
          <View style={[styles.toneChip, { backgroundColor: withAlpha(tone.color, 0.18) }]}>
            <Text style={[styles.toneGlyph, { color: tone.color }]}>{tone.glyph}</Text>
          </View>
          <Text style={styles.reason}>{view.reason}</Text>
        </View>
      </Animated.View>
      {dynamic && (
        <View style={styles.dots}>
          {Array.from({ length: count }).map((_, i) => (
            <View key={i} style={[styles.pip, i === position && styles.pipActive]} />
          ))}
        </View>
      )}
    </View>
  );

  if (!dynamic) {
    return (
      <View style={styles.card}>
        <SoftFill level={1} />
        {content}
      </View>
    );
  }
  return (
    <View ref={cardRef} collapsable={false}>
      <PressTap
        onPress={next}
        onHapticIn={haptic.light}
        tapScale={edgeScale}
        style={styles.card}
        accessibilityRole="button"
        accessibilityLabel={`${view.title}. Toucher à droite pour la vue suivante, à gauche pour la précédente, au centre pour agrandir`}
      >
        <SoftFill level={1} />
        {content}
      </PressTap>
    </View>
  );
}

export function ModeToggle({ mode, onChange, floating = false }) {
  const item = (value, label) => (
    <PressTap
      selected={mode === value}
      onHapticIn={haptic.selection}
      onPress={() => {
        if (mode !== value) onChange(value);
      }}
      tapScale={0.96}
      style={[styles.seg, mode === value && styles.segOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: mode === value }}
      accessibilityLabel={label}
    >
      <Text style={[styles.segText, mode === value && styles.segTextOn]}>{label}</Text>
    </PressTap>
  );
  return (
    <View style={[styles.segWrap, floating && styles.segFloating]}>
      {item('dynamic', 'Une vue')}
      {item('all', 'Tout afficher')}
    </View>
  );
}

const SHARE_FILTER_LABELS = { all: 'Tout', on: 'Montrées', off: 'Cachées' };
const SHARE_EMPTY_NOTES = {
  on: 'Aucune carte montrée pour l’instant. Touche une carte dans « Cachées » pour la montrer.',
  off: 'Toutes les cartes sont montrées.',
  all: 'Rien à choisir pour l’instant.',
};

/** Filtre rapide de l'éditeur de visibilité (même petite pastille que « Une vue / Tout afficher »). */
function ShareFilter({ value, onChange }) {
  return (
    <View style={[styles.segWrap, styles.segCompactWrap]}>
      {SHARE_FILTERS.map((f) => (
        <PressTap
          key={f}
          selected={value === f}
          onHapticIn={haptic.selection}
          onPress={() => {
            if (value !== f) onChange(f);
          }}
          tapScale={0.96}
          style={[styles.seg, styles.segCompact, value === f && styles.segOn]}
          accessibilityRole="button"
          accessibilityState={{ selected: value === f }}
          accessibilityLabel={`Voir : ${SHARE_FILTER_LABELS[f]}`}
        >
          <Text style={[styles.segText, styles.segTextCompact, value === f && styles.segTextOn]}>{SHARE_FILTER_LABELS[f]}</Text>
        </PressTap>
      ))}
    </View>
  );
}

/**
 * `shareWrap(clé, nœud, style, rayon)` = enveloppe du mode partage (app/profile.js) : une carte d'activité
 * peut être montrée aux autres (violet), jusqu'à ACTIVITY_SHARE_MAX cartes. `shareEdit` = le mode partage
 * est ouvert : un filtre rapide (Tout / Montrées / Cachées) et 3 cartes d'abord, « Plus » en ajoute 2 à la fois
 * (jamais toutes d'un coup, 10/12/2026). `shareIds` = les cartes déjà montrées (`shareCount` = leur nombre).
 */
function ProfileActivity({ stats, isPremium, shareWrap = null, shareEdit = false, shareCount = 0, shareIds = null }) {
  const wrap = (id, node) => (shareWrap ? shareWrap(activityBlockKey(id), node, undefined, 28) : node);
  // null tant que le réglage n'est pas lu : l'espace est réservé, rien ne saute.
  const [mode, setMode] = useState(null);
  const [more, setMore] = useState(false);
  const [slotA, setSlotA] = useState(null);
  const [slotB, setSlotB] = useState(null);
  // Éditeur de visibilité : filtre, cartes montrées au moment du choix du filtre, nombre de cartes listées,
  // et rang de départ de la dernière fournée (pour que seules les nouvelles cartes jouent leur arrivée).
  const [filter, setFilter] = useState('all');
  const [frozen, setFrozen] = useState([]);
  const [limit, setLimit] = useState(SHARE_PAGE_FIRST);
  const [from, setFrom] = useState(0);
  const idsRef = useRef([]);
  const onIds = useMemo(() => sanitizeActivityIds(shareIds), [shareIds]);
  idsRef.current = onIds;
  const onCount = Array.isArray(shareIds) ? onIds.length : shareCount;

  // Le mode partage se ferme : la prochaine ouverture repart de « Tout », avec 3 cartes.
  useEffect(() => {
    if (shareEdit) return;
    setFilter('all');
    setFrozen([]);
    setLimit(SHARE_PAGE_FIRST);
    setFrom(0);
  }, [shareEdit]);

  const pickFilter = (f) => {
    setFrozen(idsRef.current.slice());
    setFilter(f);
    setLimit(SHARE_PAGE_FIRST);
    setFrom(0);
  };

  useEffect(() => {
    let alive = true;
    loadActivityMode().then((m) => alive && setMode(m));
    return () => {
      alive = false;
    };
  }, []);

  // Toutes les vues affichées : le sélecteur reste accessible en bas de l'écran pendant le défilement.
  useEffect(() => {
    // Pas de sélecteur flottant pendant le mode partage : la barre du mode partage occupe le bas de l'écran.
    if (mode !== 'all' || shareEdit) return undefined;
    setActivityFloat({ mode, onChange: changeMode });
    return () => setActivityFloat(null);
  }, [mode, shareEdit]);

  const views = useMemo(() => buildActivityViews(stats, new Date(), { isPremium }), [stats, isPremium]);
  // Comme « Ce que je remarque » : jamais tout d'un coup. Un groupe pour la carte du haut, un autre pour « Voir plus ».
  const { main, more: extra } = useMemo(() => splitActivityViews(views), [views]);
  const first = pickView(main, slotA);
  const second = pickView(extra, slotB);
  const shown = useMemo(() => filterShareViews(views, filter, frozen), [views, filter, frozen]);
  const moreCount = shareMoreCount(limit, shown.length);

  const changeMode = (m) => {
    setMode(m);
    saveActivityMode(m);
  };

  const indexIn = (list, view) => list.findIndex((v) => v.id === view?.id);

  // Change la vue d'une carte dans son groupe ; false = aucune autre vue possible.
  const advanceSlot = (list, current, setSlot, step = 1) => {
    const id = nextViewId(list, current.id, null, step);
    if (!id || id === current.id) return false;
    setSlot(id);
    return true;
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Activité</Text>
        {shareEdit ? (
          <View style={styles.shareTools}>
            {first && <ShareFilter value={filter} onChange={pickFilter} />}
            <View style={styles.shareCount}>
              <Text style={styles.shareCountText}>{`${onCount}/${ACTIVITY_SHARE_MAX}`}</Text>
            </View>
          </View>
        ) : (
          mode !== null && views.length > 1 && <ModeToggle mode={mode} onChange={changeMode} />
        )}
      </View>
      {shareEdit && first && (
        <Text style={styles.shareHint}>
          {`Touche une carte pour la montrer aux autres. ${ACTIVITY_SHARE_MAX} au maximum, pour ne pas surcharger ton profil.`}
        </Text>
      )}

      {mode === null ? (
        <View style={styles.placeholder} />
      ) : !first ? (
        <View style={styles.card}>
          <SoftFill level={1} />
          <Text style={styles.title}>Ton activité</Text>
          <Text style={styles.emptyNote}>Dès ton premier chrono, ton volume, ton calendrier et tes habitudes se dessinent ici.</Text>
        </View>
      ) : shareEdit ? (
        <View style={styles.stack}>
          {shown.length === 0 ? (
            <Text style={styles.emptyNote}>{SHARE_EMPTY_NOTES[filter]}</Text>
          ) : (
            // Clé = filtre + carte : un changement de filtre rejoue l'arrivée (cascade courte) ; « Plus » ne
            // fait arriver que les nouvelles cartes (rang compté depuis le début de la fournée).
            shown.slice(0, Math.max(limit, SHARE_PAGE_FIRST)).map((v, i) => (
              <Reveal key={`${filter}-${v.id}`} index={Math.max(0, i - from)}>
                {wrap(v.id, <ActivityCard view={v} />)}
              </Reveal>
            ))
          )}
          {moreCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              icon="plus"
              label={`Plus (+${moreCount})`}
              haptic={haptic.light}
              onPress={() => {
                setFrom(Math.max(limit, SHARE_PAGE_FIRST));
                setLimit(nextShareLimit(limit, shown.length));
              }}
              style={styles.moreBtn}
            />
          )}
        </View>
      ) : mode === 'all' ? (
        <View style={styles.stack}>
          {views.map((v) => (
            <Fragment key={v.id}>{wrap(v.id, <ActivityCard view={v} />)}</Fragment>
          ))}
        </View>
      ) : (
        <View style={styles.stack}>
          {wrap(
            first.id,
            <ActivityCard
              view={first}
              count={main.length}
              position={indexIn(main, first)}
              onNext={(step) => advanceSlot(main, first, setSlotA, step)}
            />
          )}
          {more && second && (
            <Animated.View entering={FadeIn.duration(260)}>
              {wrap(
                second.id,
                <ActivityCard
                  view={second}
                  count={extra.length}
                  position={indexIn(extra, second)}
                  onNext={(step) => advanceSlot(extra, second, setSlotB, step)}
                />
              )}
            </Animated.View>
          )}
          {second && (
            <Button
              variant="ghost"
              size="sm"
              icon={more ? 'close' : 'plus'}
              label={more ? 'Voir moins' : 'Voir plus'}
              haptic={haptic.light}
              onPress={() => setMore((v) => !v)}
              style={styles.moreBtn}
            />
          )}
        </View>
      )}
    </View>
  );
}

export default memo(ProfileActivity);

const styles = StyleSheet.create({
  section: { marginBottom: 36 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    rowGap: 8,
    marginBottom: 14,
    paddingHorizontal: 4,
    minHeight: 34,
  },
  sectionTitle: { fontFamily: fonts.sansExtraBold, fontSize: 17, color: '#FFFFFF' },
  placeholder: { height: 260 },
  // Éditeur de visibilité : filtre rapide + compteur, sur la même ligne que le titre (passent dessous si trop étroit).
  shareTools: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  segCompactWrap: { flexShrink: 1 },
  segCompact: { paddingHorizontal: 9, paddingVertical: 6 },
  segTextCompact: { fontSize: 11.5 },
  shareCount: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(149,117,255,0.22)',
  },
  shareCountText: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.6, color: '#B7A3FF' },
  shareHint: {
    marginBottom: 14,
    paddingHorizontal: 4,
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.6)',
  },
  emptyNote: { marginTop: 6, fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.6)' },
  stack: { gap: 16 },

  segWrap: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.045)',
  },
  segFloating: {
    backgroundColor: '#1B1B1D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    boxShadow: '0 6px 20px rgba(0,0,0,0.55)',
  },
  seg: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  // Pastille translucide (même règle que les onglets du Profil) au lieu d'un aplat blanc.
  segOn: { backgroundColor: 'rgba(255,255,255,0.17)', boxShadow: SURFACE_HIGHLIGHT },
  segText: { fontFamily: fonts.sansBold, fontSize: 12, color: 'rgba(255,255,255,0.62)' },
  segTextOn: { color: '#FFFFFF' },

  // Surface douce : pas de fond plein, un <SoftFill> posé en premier enfant.
  card: { borderRadius: 28, padding: 24, overflow: 'hidden', boxShadow: SURFACE_HIGHLIGHT },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 22 },
  headText: { flexGrow: 1, flexShrink: 1 },
  title: { fontFamily: fonts.sansBold, fontSize: 16, color: '#FFFFFF' },
  subtitle: { marginTop: 4, fontFamily: fonts.sansMedium, fontSize: 12.5, color: 'rgba(255,255,255,0.55)' },
  headRight: { alignItems: 'flex-end', marginLeft: 12, flexShrink: 0 },
  rightLabel: { fontFamily: fonts.monoRegular, fontSize: 9, letterSpacing: 1, color: 'rgba(255,255,255,0.5)' },
  rightValue: { marginTop: 2, fontFamily: fonts.monoBold, fontSize: 12, color: '#FFFFFF' },

  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  toneChip: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  toneGlyph: { fontFamily: fonts.monoBold, fontSize: 13, includeFontPadding: false },
  reason: {
    flex: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.78)',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 20 },
  pip: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)' },
  pipActive: { width: 18, backgroundColor: '#FFFFFF' },

  rows: { gap: 10 },
  rowHead: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  rowLabel: { flexGrow: 1, flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 12, color: '#FFFFFF' },
  rowCount: { marginLeft: 8, fontFamily: fonts.monoBold, fontSize: 12, color: '#FFFFFF' },
  rowPct: {
    width: 40,
    textAlign: 'right',
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
  },
  track: {
    height: 6,
    borderRadius: 3,
    marginTop: 6,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  fill: { height: '100%', borderRadius: 3 },

  moreBtn: { alignSelf: 'center', marginTop: 2, marginBottom: -6 },
});
