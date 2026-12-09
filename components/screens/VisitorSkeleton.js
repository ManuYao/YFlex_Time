import { StyleSheet, View } from 'react-native';

import { SkeletonBlock, SkeletonGroup } from '../common/Skeleton';
import { GAP_SIDE, GAP_STACK } from '../../lib/spacing';

const TILE = 28;
const AVATAR = 88;

/**
 * Squelettes de la fiche d'un autre sportif (app/user-profile.js, lot 7, 10/12/2026) : ils ont la FORME de ce qui arrive
 * (même règle que ProfileSkeleton et ProfileTabSkeleton : le contenu ne saute pas quand il remplace le squelette).
 * Hauteurs relevées dans le code de la fiche (VisitorBlocks.js) : chiffre du niveau ~137, « Sa semaine » ~190, tuiles de
 * chiffres ~110, cartes d'activité ~260 ; elles dépendent un peu des données, donc à quelques pixels près. Écarts de
 * lib/spacing.js (12 côte à côte, 24 empilés). Si la mise en page de la fiche change beaucoup, mettre les formes à jour ici.
 */
function Me() {
  return (
    <>
      <View style={styles.levelRow}>
        <SkeletonBlock width={52} height={84} radius={14} style={styles.levelNumber} />
        <View style={styles.levelSide}>
          <SkeletonBlock width={56} height={11} radius={6} />
          <SkeletonBlock height={30} radius={10} style={styles.levelBar} />
          <SkeletonBlock width="58%" height={15} radius={7} style={styles.levelLine} />
        </View>
      </View>
      <SkeletonBlock height={190} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={72} radius={TILE} style={styles.stack} />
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
      <SkeletonBlock height={260} radius={TILE} style={styles.stack} />
    </>
  );
}

function Community() {
  return (
    <>
      <SkeletonBlock width={170} height={18} radius={6} style={styles.title} />
      <SkeletonBlock height={190} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={120} radius={TILE} style={styles.stack} />
    </>
  );
}

/** Une rubrique pendant un changement de rubrique (hooks/useTabSwap.js). */
export function VisitorTabSkeleton({ tab }) {
  return <SkeletonGroup>{tab === 'stats' ? <Stats /> : tab === 'community' ? <Community /> : <Me />}</SkeletonGroup>;
}

/** Toute la fiche à l'ouverture : l'identité (avatar, pseudo, niveau), les rubriques, puis la rubrique « Moi ». */
export default function VisitorSkeleton() {
  return (
    <SkeletonGroup style={styles.root}>
      <View style={styles.head}>
        <SkeletonBlock width={AVATAR} height={AVATAR} radius={AVATAR / 2} />
        <SkeletonBlock width={160} height={24} radius={9} style={styles.pseudo} />
        <SkeletonBlock width={100} height={12} radius={6} style={styles.sub} />
      </View>
      <View style={styles.tabs}>
        <SkeletonBlock width={88} height={40} radius={20} />
        <SkeletonBlock width={72} height={40} radius={20} />
        <SkeletonBlock width={128} height={40} radius={20} />
      </View>
      <Me />
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: 20, paddingTop: 8 },
  // Même hauteur que l'en-tête réel : avatar 88, pseudo, ligne « NIVEAU », 18 dp d'air dessous.
  head: { alignItems: 'center', paddingBottom: 18 },
  pseudo: { marginTop: 14 },
  sub: { marginTop: 12 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 18, height: 137, marginBottom: GAP_STACK },
  levelNumber: { marginHorizontal: 2 },
  levelSide: { flex: 1, justifyContent: 'center' },
  levelBar: { marginTop: 14 },
  levelLine: { marginTop: 13 },
  stack: { marginBottom: GAP_STACK },
  title: { marginBottom: 12 },
  pair: { flexDirection: 'row', gap: GAP_SIDE, marginBottom: GAP_STACK },
  half: { flex: 1, width: undefined },
});
