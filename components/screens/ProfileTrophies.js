import { View, Text, StyleSheet } from 'react-native';

import Button from '../common/Button';
import { SoftFill } from '../common/SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { NextTrophy, RecentTrophies } from './TrophyParts';
import { MetalRing, MetalCounts, RingCount } from './TrophyShelf';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { tileTitleStyle, TILE_RADIUS, TILE_GAP } from './profileTheme';

/**
 * Section « Trophées » du Profil : un résumé (anneau, décompte, « le prochain », « derniers
 * gagnés ») et le bouton qui ouvre la page de tous les trophées. Le détail de chaque trophée
 * vit sur cette page (app/trophies.js) : le Profil reste léger.
 *
 * `evaluation` vient de lib/trophyLoader.js ; null tant qu'elle n'est pas lue.
 */
export default function ProfileTrophies({ evaluation, onOpenAll, onOpenTrophy }) {
  if (!evaluation) return null;
  // Le même compte que la page Trophées (refonte du 22/12/2026) : tous les trophées, platines compris.
  const { grandTotal: total, grandUnlocked: unlockedCount, metalCounts, next } = evaluation;
  const ringValues = [metalCounts.bronze, metalCounts.argent, metalCounts.or, metalCounts.platine];
  const now = Date.now();

  return (
    <View style={styles.section}>
      <View style={styles.card}>
        <SoftFill level={1} />
        <Text style={[tileTitleStyle, styles.title]}>Trophées</Text>
        <View style={styles.head}>
          <MetalRing size={84} values={ringValues} total={total}>
            <RingCount value={unlockedCount} small />
          </MetalRing>
          <View style={styles.headText}>
            <Text style={styles.headTitle}>
              {unlockedCount} sur {total}
            </Text>
            <Text style={styles.headSub}>trophées gagnés</Text>
            <View style={styles.chipsWrap}>
              <MetalCounts counts={metalCounts} compact />
            </View>
          </View>
        </View>

        {next ? <NextTrophy state={next} compact onPress={onOpenTrophy} /> : null}

        {evaluation.recent.length > 0 ? (
          <View style={styles.recent}>
            <Text style={styles.recentLabel}>DERNIERS GAGNÉS</Text>
            <RecentTrophies evaluation={evaluation} count={4} onPress={onOpenTrophy} now={now} />
          </View>
        ) : null}

        <View style={styles.cta}>
          <Button
            variant="glass"
            size="md"
            fullWidth
            icon="arrow"
            iconPosition="right"
            label={`Voir les ${total} trophées`}
            haptic={haptic.light}
            onPress={onOpenAll}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Style « Ta couleur » (08/12/2026) : tuile sans bordure, titre dans la tuile.
  section: { marginBottom: TILE_GAP },
  card: {
    borderRadius: TILE_RADIUS,
    overflow: 'hidden',
    paddingTop: 20,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  title: { paddingHorizontal: 20 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headText: { flex: 1, minWidth: 0 },
  headTitle: { fontFamily: fonts.sansExtraBold, fontSize: 15, lineHeight: 19, color: '#FFFFFF' },
  headSub: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.55)',
    marginTop: 1,
  },
  chipsWrap: { marginTop: 8 },
  recent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.04)',
  },
  recentLabel: {
    fontFamily: fonts.monoBold,
    fontSize: 9,
    letterSpacing: 1.6,
    color: 'rgba(255,255,255,0.45)',
    marginBottom: 10,
  },
  cta: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 20,
  },
});
