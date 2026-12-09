import { StyleSheet, View } from 'react-native';

import { SkeletonBlock, SkeletonGroup } from '../common/Skeleton';
import { GAP_SIDE, GAP_STACK } from '../../lib/spacing';

const TILE = 28;

/**
 * Squelette d'une rubrique du Profil pendant un changement de rubrique (hooks/useTabSwap.js) : il a la
 * FORME de la rubrique qui arrive (hauteurs relevées sur les vraies cartes, à quelques pixels près)
 * pour que la page ne saute pas quand le vrai contenu prend sa place. Écarts du lot 1 (lib/spacing.js).
 * Si la mise en page d'une rubrique change beaucoup, mettre sa forme à jour ici.
 */
function Me() {
  return (
    <>
      <View style={styles.levelRow}>
        <SkeletonBlock width={64} height={110} radius={16} />
        <View style={styles.levelSide}>
          <SkeletonBlock width={60} height={11} radius={6} />
          <SkeletonBlock height={26} radius={8} />
          <SkeletonBlock width="85%" height={15} radius={7} />
        </View>
      </View>
      <SkeletonBlock height={188} radius={TILE} style={styles.stack} />
      <View style={styles.pair}>
        <SkeletonBlock height={125} radius={TILE} style={styles.half} />
        <SkeletonBlock height={125} radius={TILE} style={styles.half} />
      </View>
      <SkeletonBlock height={181} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={170} radius={TILE} style={styles.stack} />
    </>
  );
}

function Stats() {
  return (
    <>
      <View style={styles.pair}>
        <SkeletonBlock height={110} radius={TILE} style={styles.half} />
        <SkeletonBlock height={110} radius={TILE} style={styles.half} />
      </View>
      <SkeletonBlock height={210} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={190} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={160} radius={TILE} style={styles.stack} />
    </>
  );
}

function Community() {
  return (
    <>
      <SkeletonBlock height={84} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={240} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={150} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={120} radius={TILE} style={styles.stack} />
    </>
  );
}

const SHAPES = { me: Me, stats: Stats, community: Community };

export default function ProfileTabSkeleton({ tab = 'me' }) {
  const Shape = SHAPES[tab] || Me;
  return (
    <SkeletonGroup>
      <Shape />
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    height: 137,
    marginBottom: GAP_STACK,
  },
  levelSide: { flex: 1, gap: 10 },
  stack: { marginBottom: GAP_STACK },
  pair: { flexDirection: 'row', gap: GAP_SIDE, marginBottom: GAP_STACK },
  half: { flex: 1, width: undefined },
});
