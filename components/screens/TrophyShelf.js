import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import PressTap from '../common/PressTap';
import AppIcon from '../common/AppIcon';
import TrophyBadge, { METAL_COLORS } from '../common/TrophyBadge';
import { BigCard, Counter } from './AnalysisKit';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { buildTickPaths, orEmpty, ringSegments } from '../../lib/medalGeometry';
import { formatGoal, getCategory, getTrophy } from '../../lib/trophyCatalog';

// Briques de la refonte des trophées (22/12/2026, maquette validée : « B en rond », 4 niveaux,
// catégories). Utilisées par le menu (app/trophies.js) et l'écran d'une catégorie
// (app/trophy-category.js). Elles ne lisent rien : tout vient de l'évaluation (lib/trophies.js).
//
// Règle de la maquette : l'anneau de 60 graduations n'apparaît qu'UNE fois par écran (le grand
// compteur ou le platine d'une catégorie) ; chaque trophée est un rond sobre avec SON dessin.

const WHITE = '#FFFFFF';
export const METAL_ORDER = ['bronze', 'argent', 'or', 'platine'];
export const METAL_LABEL = { bronze: 'Bronze', argent: 'Argent', or: 'Or', platine: 'Platine' };
export const metalColor = (metal) => (METAL_COLORS[metal] || METAL_COLORS.or)[1];

/* ───────────────────────── Le grand anneau (une fois par écran) ───────────────────────── */

/**
 * L'anneau de 60 graduations, allumé par métal (bronze, argent, or, platine). Au centre : un
 * chiffre (menu) ou un enfant (le platine d'une catégorie).
 */
export const MetalRing = React.memo(function MetalRing({ size = 220, values, total, children }) {
  const bands = useMemo(() => ringSegments(values, Math.max(1, total)), [values, total]);
  const c = size / 2;
  const outer = size / 2 - size * 0.033;
  const ticks = useMemo(() => buildTickPaths({ c, outer, ring: size, bands }), [c, outer, size, bands]);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Path d={orEmpty(ticks.off.minor)} fill="none" stroke={WHITE} strokeOpacity={0.24} strokeWidth={size * 0.015} strokeLinecap="round" />
        <Path d={orEmpty(ticks.off.major)} fill="none" stroke={WHITE} strokeOpacity={0.45} strokeWidth={size * 0.025} strokeLinecap="round" />
        {ticks.lit.map((band, i) => (
          <React.Fragment key={i}>
            <Path d={orEmpty(band.minor)} fill="none" stroke={metalColor(METAL_ORDER[i])} strokeWidth={size * 0.015} strokeLinecap="round" />
            <Path d={orEmpty(band.major)} fill="none" stroke={metalColor(METAL_ORDER[i])} strokeWidth={size * 0.025} strokeLinecap="round" />
          </React.Fragment>
        ))}
      </Svg>
      <View style={styles.ringCenter} pointerEvents="none">
        {children}
      </View>
    </View>
  );
});

/** Le chiffre au centre du grand anneau du menu. */
export function RingCount({ value, caption, small = false }) {
  return (
    <>
      <Text style={small ? styles.ringValueSmall : styles.ringValue}>{value}</Text>
      {caption ? <Text style={styles.ringCaption}>{caption}</Text> : null}
    </>
  );
}

/** Bronze, Argent, Or, Platine : combien de chaque (simples repères, pas des boutons). */
export const MetalCounts = React.memo(function MetalCounts({ counts, compact = false }) {
  return (
    <View style={compact ? styles.countsCompact : styles.counts}>
      {METAL_ORDER.map((m) => (
        <View key={m} style={styles.count}>
          <View style={[styles.countDot, { backgroundColor: metalColor(m) }]} />
          <Text style={styles.countN}>{counts?.[m] ?? 0}</Text>
          {!compact ? <Text style={styles.countLabel}>{METAL_LABEL[m]}</Text> : null}
        </View>
      ))}
    </View>
  );
});

/* ───────────────────────── Un trophée ───────────────────────── */

// Ce qu'un trophée (un palier ou un exploit) montre : son nom et ce qu'il demande.
export const medalTitle = (medal) => {
  const def = medal.state.def;
  if (medal.secret && !medal.unlocked) return 'Trophée secret';
  return def.name;
};
export const medalGoal = (medal) => {
  const def = medal.state.def;
  if (medal.secret && !medal.unlocked) {
    return `Indice : cherche du côté ${getCategory(def.category)?.title || 'des chronos'}.`;
  }
  if (def.kind === 'tier') {
    const g = formatGoal(def, medal.tierIndex);
    return g ? g.charAt(0).toUpperCase() + g.slice(1) : '';
  }
  return def.desc || '';
};

/** Le rond d'un trophée (un palier ou un exploit). */
export function MedalBadge({ medal, size }) {
  const metal = medal.secret && !medal.unlocked ? 'secret' : medal.metal;
  return <TrophyBadge art={medal.art} metal={metal} num={medal.num} locked={!medal.unlocked} size={size} />;
}

/** Une case de la grille « Gagnés » : le rond, puis le nom en dessous. */
export const MedalTile = React.memo(function MedalTile({ medal, onPress, size = 84 }) {
  return (
    <PressTap
      tapScale={0.95}
      onHapticIn={haptic.light}
      onPress={() => onPress?.(medal)}
      accessibilityLabel={`${medalTitle(medal)}, ${METAL_LABEL[medal.metal] || ''}`}
      style={styles.tile}
    >
      <MedalBadge medal={medal} size={size} />
      <Text style={styles.tileName} numberOfLines={2}>
        {medalTitle(medal)}
      </Text>
    </PressTap>
  );
});

/** Une ligne « À venir » : le rond, le nom, ce qu'il demande, et la barre d'avancée. */
export const MedalRow = React.memo(function MedalRow({ medal, onPress, divider = false }) {
  const pct = Math.round(Math.max(0, Math.min(1, medal.progress || 0)) * 100);
  const color = metalColor(medal.metal);
  const secret = medal.secret && !medal.unlocked;
  return (
    <PressTap
      tapScale={0.98}
      onHapticIn={haptic.light}
      onPress={() => onPress?.(medal)}
      accessibilityLabel={`${medalTitle(medal)} : ${medalGoal(medal)}`}
      style={[styles.row, divider && styles.rowDivider]}
    >
      <MedalBadge medal={medal} size={52} />
      <View style={styles.rowText}>
        <View style={styles.rowTop}>
          <Text style={styles.rowName} numberOfLines={1}>
            {medalTitle(medal)}
          </Text>
          {!secret ? <Text style={[styles.rowMetal, { color }]}>{METAL_LABEL[medal.metal]}</Text> : null}
        </View>
        <Text style={styles.rowGoal} numberOfLines={2}>
          {medalGoal(medal)}
        </Text>
        {!secret && pct > 0 ? (
          <View style={styles.rowBarWrap}>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
            </View>
            <Text style={styles.rowPct}>{pct} %</Text>
          </View>
        ) : null}
      </View>
    </PressTap>
  );
});

/* ───────────────────────── Menu ───────────────────────── */

/** « Le plus proche » : la carte du trophée le plus avancé, pas encore gagné. */
export function ClosestCard({ medal, onPress }) {
  if (!medal) return null;
  return (
    <BigCard style={styles.closeCard}>
      <Text style={styles.kicker}>LE PLUS PROCHE</Text>
      <MedalRow medal={medal} onPress={onPress} />
    </BigCard>
  );
}

/** Les derniers trophées gagnés (3 au plus), platines compris. */
export function RecentRow({ items, onPress }) {
  if (!items?.length) return null;
  return (
    <View style={styles.recentRow}>
      {items.map((m) => (
        <MedalTile key={m.key} medal={m} onPress={onPress} size={76} />
      ))}
      {items.length < 3
        ? Array.from({ length: 3 - items.length }).map((_, i) => <View key={`gap${i}`} style={styles.tile} />)
        : null}
    </View>
  );
}

/** Une ligne de catégorie : son platine (dessin de la catégorie), son nom, son avancée par métal. */
export const CategoryRow = React.memo(function CategoryRow({ summary, onPress, divider = false }) {
  const { cat, got, total, byMetal, platine } = summary;
  const def = getTrophy(platine.id);
  return (
    <PressTap
      tapScale={0.98}
      onHapticIn={haptic.light}
      onPress={() => onPress?.(summary)}
      accessibilityLabel={`${cat.title} : ${got} sur ${total}`}
      style={[styles.catRow, divider && styles.rowDivider]}
    >
      <TrophyBadge art={def?.art} metal="platine" locked={!platine.unlocked} size={56} />
      <View style={styles.rowText}>
        <View style={styles.rowTop}>
          <Text style={styles.catName} numberOfLines={1}>
            {cat.title}
          </Text>
          <Text style={styles.catCount}>
            {got}/{total}
          </Text>
        </View>
        <Text style={styles.rowGoal} numberOfLines={1}>
          {cat.hint}
        </Text>
        <View style={styles.catBar}>
          {['bronze', 'argent', 'or'].map((m) =>
            byMetal[m] > 0 ? (
              <View key={m} style={{ flexGrow: byMetal[m], flexBasis: 0, height: 4, borderRadius: 2, backgroundColor: metalColor(m) }} />
            ) : null
          )}
          {total - got > 0 ? (
            <View style={{ flexGrow: total - got, flexBasis: 0, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)' }} />
          ) : null}
        </View>
      </View>
      <AppIcon name="arrow" size={16} color="rgba(255,255,255,0.45)" />
    </PressTap>
  );
});

/** La carte des secrets : trouvés (avec leur dessin) et à trouver (« ? »), avec un indice vague. */
export function SecretsCard({ secrets, onPress }) {
  if (!secrets?.length) return null;
  const found = secrets.filter((m) => m.unlocked).length;
  const firstHidden = secrets.find((m) => !m.unlocked);
  const hintCat = firstHidden ? getCategory(firstHidden.category)?.title : null;
  return (
    <BigCard>
      <View style={styles.secretHead}>
        <View style={styles.rowText}>
          <Text style={styles.kicker}>SECRETS</Text>
          <Text style={styles.secretLine}>
            {hintCat ? `Un secret t’attend du côté ${hintCat}.` : 'Tous les secrets sont à toi.'}
          </Text>
        </View>
        <Counter label="TROUVÉS" value={`${found}/${secrets.length}`} />
      </View>
      <View style={styles.secretRow}>
        {secrets.map((m) => (
          <PressTap
            key={m.key}
            tapScale={0.94}
            onHapticIn={haptic.light}
            onPress={() => onPress?.(m)}
            accessibilityLabel={m.unlocked ? m.state.def.name : 'Trophée secret'}
          >
            <MedalBadge medal={m} size={56} />
          </PressTap>
        ))}
      </View>
    </BigCard>
  );
}

const styles = StyleSheet.create({
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  ringValue: { fontFamily: fonts.display, fontSize: 64, lineHeight: 76, color: WHITE },
  ringValueSmall: { fontFamily: fonts.display, fontSize: 26, lineHeight: 31, color: WHITE },
  ringCaption: { fontFamily: fonts.monoBold, fontSize: 10, lineHeight: 13, letterSpacing: 1.6, color: 'rgba(255,255,255,0.55)' },

  counts: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 18, marginTop: 18 },
  countsCompact: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  countDot: { width: 8, height: 8, borderRadius: 4 },
  countN: { fontFamily: fonts.monoBold, fontSize: 14, lineHeight: 18, color: WHITE },
  countLabel: { fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.55)' },

  kicker: { fontFamily: fonts.monoBold, fontSize: 10, lineHeight: 13, letterSpacing: 2, color: 'rgba(255,255,255,0.55)' },

  tile: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 6 },
  tileName: {
    fontFamily: fonts.sansSemibold,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    paddingHorizontal: 2,
  },

  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.08)' },
  rowText: { flex: 1, minWidth: 0 },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  rowName: { flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 20, color: WHITE },
  rowMetal: { fontFamily: fonts.monoBold, fontSize: 10, lineHeight: 13, letterSpacing: 1 },
  rowGoal: { marginTop: 2, fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.55)' },
  rowBarWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  rowPct: { fontFamily: fonts.monoBold, fontSize: 10, lineHeight: 13, color: 'rgba(255,255,255,0.55)' },

  closeCard: { paddingBottom: 8 },

  recentRow: { flexDirection: 'row', gap: 8 },

  catRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  catName: { flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 17, lineHeight: 22, color: WHITE },
  catCount: { fontFamily: fonts.monoBold, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.7)' },
  catBar: { flexDirection: 'row', gap: 3, marginTop: 9 },

  secretHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  secretLine: { marginTop: 6, fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.88)' },
  secretRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 },
});
