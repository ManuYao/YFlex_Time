import { StyleSheet, View } from 'react-native';

import { SkeletonBlock, SkeletonGroup } from '../common/Skeleton';
import { GAP_STACK } from '../../lib/spacing';

const TILE = 28;
const AVATAR = 88;

/**
 * Squelettes de la fiche d'un autre sportif (app/user-profile.js, lot 7).
 *
 * VERSION BASIQUE (décision du 10/12/2026 : « on va revoir les squelettes plus tard, mais un basic ») : des formes
 * simples qui ne cherchent pas à copier la mise en page exacte du contenu. Le mécanisme (le reflet, puis la fonte
 * droite → gauche, hooks/useScreenReady.js et hooks/useTabSwap.js) est celui des autres écrans et reste inchangé.
 * À reprendre avec tous les squelettes quand il les reverra (une forme par écran, hauteurs relevées sur téléphone).
 */

/** Une rubrique pendant un changement de rubrique (hooks/useTabSwap.js) : deux blocs. */
export function VisitorTabSkeleton() {
  return (
    <SkeletonGroup>
      <SkeletonBlock height={150} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={150} radius={TILE} style={styles.stack} />
    </SkeletonGroup>
  );
}

/** Toute la fiche à l'ouverture : un avatar, deux lignes, puis trois blocs. */
export default function VisitorSkeleton() {
  return (
    <SkeletonGroup style={styles.root}>
      <View style={styles.head}>
        <SkeletonBlock width={AVATAR} height={AVATAR} radius={AVATAR / 2} />
        <SkeletonBlock width={160} height={24} radius={9} style={styles.pseudo} />
        <SkeletonBlock width={100} height={12} radius={6} style={styles.sub} />
      </View>
      <SkeletonBlock height={150} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={150} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={110} radius={TILE} style={styles.stack} />
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  root: { paddingHorizontal: 20, paddingTop: 8 },
  head: { alignItems: 'center', paddingBottom: GAP_STACK },
  pseudo: { marginTop: 14 },
  sub: { marginTop: 12 },
  stack: { marginBottom: GAP_STACK },
});
