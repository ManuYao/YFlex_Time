import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import AppIcon from '../common/AppIcon';
import PressTap from '../common/PressTap';
import { SoftFill } from '../common/SoftSurface';
import { haptic } from '../../hooks/useHaptic';
import { getCategory } from '../../lib/exercises';
import { fonts } from '../../lib/fonts';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';

const colorOf = (block) => (block?.accent ? getCategory(block.accent).text : '#FFFFFF');

/**
 * La carte « Match » sous les blocs du Planning (15/12/2026) : visible à partir de 2 blocs dans la semaine.
 * Elle annonce les deux blocs qui s'affronteront (ceux du jour d'abord) et ouvre la page « Match des blocs »
 * (app/block-match.js). Rien de calculé ici : deux noms, une phrase, un lien. Aucune animation à elle.
 */
function BlockMatchCard({ a, b, onPress }) {
  if (!a || !b) return null;
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.light}
      tapScale={0.98}
      accessibilityLabel={`Match des blocs : ${a.name} contre ${b.name}`}
      style={styles.card}
    >
      <SoftFill level={1} />
      <View style={styles.kickerRow}>
        <AppIcon name="chart" size={14} color="rgba(255,255,255,0.55)" />
        <Text style={styles.kicker}>MATCH DES BLOCS</Text>
      </View>
      <View style={styles.names}>
        <Text style={[styles.name, { color: colorOf(a) }]} numberOfLines={1}>
          {a.name}
        </Text>
        <Text style={styles.vs}>VS</Text>
        <Text style={[styles.name, styles.nameRight, { color: colorOf(b) }]} numberOfLines={1}>
          {b.name}
        </Text>
      </View>
      <View style={styles.footer}>
        <Text style={styles.caption}>Le corps, la progression, le volume</Text>
        <Text style={styles.open}>Voir ›</Text>
      </View>
    </PressTap>
  );
}

export default memo(BlockMatchCard);

const styles = StyleSheet.create({
  card: {
    marginTop: SPACE.lg,
    borderRadius: 24,
    padding: SPACE.xl,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.60)',
  },
  names: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    marginTop: SPACE.lg,
  },
  name: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.4,
  },
  nameRight: { textAlign: 'right' },
  vs: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    color: 'rgba(255,255,255,0.35)',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
    marginTop: SPACE.lg,
  },
  caption: {
    flex: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.50)',
  },
  open: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: 'rgba(255,255,255,0.60)',
  },
});
