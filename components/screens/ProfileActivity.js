import { memo, useEffect, useMemo, useRef, useState } from 'react';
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
import { fonts } from '../../lib/fonts';
import { easeImpact } from '../../lib/animations';
import { withAlpha } from '../../lib/phase-colors';
import { haptic } from '../../hooks/useHaptic';
import { useProfileStill } from './profileMotion';
import { durationWords } from '../../lib/profileInsights';
import { buildActivityViews, nextViewId, resolveSlots } from '../../lib/activityViews';
import { loadActivityMode, saveActivityMode } from '../../lib/activityMode';
import { setActivityFloat } from '../../lib/activityFloat';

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
      height={140}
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
function ActivityCard({ view, onNext = null, count = 1, position = 0 }) {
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
  // Moitié gauche de la carte = en arrière, moitié droite = en avant (se tromper ne force plus à tout refaire).
  const box = useRef(null);
  const next = (e) => {
    const px = e?.nativeEvent?.pageX;
    if (px == null || !box.current) {
      go(1);
      return;
    }
    box.current.measureInWindow((x, _y, w) => go(px < x + w / 2 ? -1 : 1));
  };
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: (1 - fade.value) * 10 }],
  }));

  const tone = TONE_MARK[view.tone] || TONE_MARK.plus;
  const content = (
    <View ref={box} collapsable={false}>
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
          <Text style={styles.arrow} accessibilityElementsHidden importantForAccessibility="no">‹</Text>
          {Array.from({ length: count }).map((_, i) => (
            <View key={i} style={[styles.pip, i === position && styles.pipActive]} />
          ))}
          <Text style={styles.arrow} accessibilityElementsHidden importantForAccessibility="no">›</Text>
        </View>
      )}
    </View>
  );

  if (!dynamic) return <View style={styles.card}>{content}</View>;
  return (
    <PressTap
      onPress={next}
      onHapticIn={haptic.light}
      tapScale={0.98}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`${view.title}. Toucher à droite pour la vue suivante, à gauche pour la précédente`}
    >
      {content}
    </PressTap>
  );
}

export function ModeToggle({ mode, onChange, floating = false }) {
  const item = (value, label) => (
    <PressTap
      onPress={() => {
        if (mode !== value) {
          haptic.selection();
          onChange(value);
        }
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

function ProfileActivity({ stats, isPremium }) {
  // null tant que le réglage n'est pas lu : l'espace est réservé, rien ne saute.
  const [mode, setMode] = useState(null);
  const [more, setMore] = useState(false);
  const [slotA, setSlotA] = useState(null);
  const [slotB, setSlotB] = useState(null);

  useEffect(() => {
    let alive = true;
    loadActivityMode().then((m) => alive && setMode(m));
    return () => {
      alive = false;
    };
  }, []);

  // Toutes les vues affichées : le sélecteur reste accessible en bas de l'écran pendant le défilement.
  useEffect(() => {
    if (mode !== 'all') return undefined;
    setActivityFloat({ mode, onChange: changeMode });
    return () => setActivityFloat(null);
  }, [mode]);

  const views = useMemo(() => buildActivityViews(stats, new Date(), { isPremium }), [stats, isPremium]);
  const { first, second } = resolveSlots(views, slotA, slotB);

  const changeMode = (m) => {
    setMode(m);
    saveActivityMode(m);
  };

  const indexOf = (view) => views.findIndex((v) => v.id === view?.id);

  // Change la vue d'une case ; false = aucune autre vue possible (l'autre carte montre déjà la suivante).
  const advanceSlot = (current, other, setSlot, step = 1) => {
    const id = nextViewId(views, current.id, other?.id ?? null, step);
    if (!id || id === current.id) return false;
    setSlot(id);
    return true;
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Activité</Text>
        {mode !== null && views.length > 1 && <ModeToggle mode={mode} onChange={changeMode} />}
      </View>

      {mode === null ? (
        <View style={styles.placeholder} />
      ) : !first ? (
        <View style={styles.card}>
          <Text style={styles.title}>Ton activité</Text>
          <Text style={styles.emptyNote}>Dès ta première séance, ton volume, ton calendrier et tes habitudes se dessinent ici.</Text>
        </View>
      ) : mode === 'all' ? (
        <View style={styles.stack}>
          {views.map((v) => (
            <ActivityCard key={v.id} view={v} />
          ))}
        </View>
      ) : (
        <View style={styles.stack}>
          <ActivityCard
            view={first}
            count={views.length}
            position={indexOf(first)}
            onNext={(step) => advanceSlot(first, more ? second : null, setSlotA, step)}
          />
          {more && second && (
            <Animated.View entering={FadeIn.duration(260)}>
              <ActivityCard
                view={second}
                count={views.length}
                position={indexOf(second)}
                onNext={(step) => advanceSlot(second, first, setSlotB, step)}
              />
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
  section: { marginBottom: 24 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 4,
    minHeight: 34,
  },
  sectionTitle: { fontFamily: fonts.sansExtraBold, fontSize: 17, color: '#FFFFFF' },
  placeholder: { height: 260 },
  emptyNote: { marginTop: 6, fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.6)' },
  stack: { gap: 10 },

  segWrap: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  segFloating: {
    backgroundColor: '#1B1B1D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    boxShadow: '0 6px 20px rgba(0,0,0,0.55)',
  },
  seg: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  segOn: { backgroundColor: '#FFFFFF' },
  segText: { fontFamily: fonts.sansBold, fontSize: 12, color: 'rgba(255,255,255,0.7)' },
  segTextOn: { color: '#0B0B0C' },

  card: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 24, padding: 20 },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  headText: { flexGrow: 1, flexShrink: 1 },
  title: { fontFamily: fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
  subtitle: { marginTop: 2, fontFamily: fonts.sansMedium, fontSize: 11.5, color: 'rgba(255,255,255,0.55)' },
  headRight: { alignItems: 'flex-end', marginLeft: 12, flexShrink: 0 },
  rightLabel: { fontFamily: fonts.monoRegular, fontSize: 9, letterSpacing: 1, color: 'rgba(255,255,255,0.5)' },
  rightValue: { marginTop: 2, fontFamily: fonts.monoBold, fontSize: 12, color: '#FFFFFF' },

  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  toneChip: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  toneGlyph: { fontFamily: fonts.monoBold, fontSize: 13, includeFontPadding: false },
  reason: {
    flex: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.78)',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 14 },
  arrow: { fontFamily: fonts.sansBold, fontSize: 16, lineHeight: 18, color: 'rgba(255,255,255,0.4)', marginHorizontal: 6 },
  pip: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)' },
  pipActive: { width: 14, backgroundColor: '#FFFFFF' },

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
