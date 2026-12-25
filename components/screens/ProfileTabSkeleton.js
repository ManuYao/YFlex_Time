import { StyleSheet, View } from 'react-native';

import { SkeletonBlock, SkeletonGroup } from '../common/Skeleton';
import { GAP_SIDE, GAP_STACK } from '../../lib/spacing';

const TILE = 28;

/**
 * Squelette d'une rubrique du Profil pendant un changement de rubrique (hooks/useTabSwap.js) : il a la
 * FORME de la rubrique qui arrive pour que la page ne saute pas quand le vrai contenu prend sa place, et que ses
 * formes tombent sous les vrais blocs pendant le fondu (retour du 09/12/2026 : « la position des éléments ne
 * correspond pas, ça surplombe largement »). Hauteurs relevées sur les captures de son téléphone (09/12/2026) :
 * elles dépendent un peu des données (nombre de lignes du classement, texte qui passe à la ligne), donc à quelques
 * pixels près. Écarts du lot 1 (lib/spacing.js). Si la mise en page d'une rubrique change beaucoup, mettre sa forme à
 * jour ici.
 */
function Me() {
  return (
    <>
      <View style={styles.levelRow}>
        <SkeletonBlock width={52} height={84} radius={14} style={styles.levelNumber} />
        <View style={styles.levelSide}>
          <SkeletonBlock width={56} height={11} radius={6} />
          <SkeletonBlock height={30} radius={10} style={styles.levelBar} />
          <SkeletonBlock height={15} radius={7} style={styles.levelLine1} />
          <SkeletonBlock width="58%" height={15} radius={7} style={styles.levelLine2} />
          <SkeletonBlock width={88} height={9} radius={5} style={styles.levelXp} />
        </View>
      </View>
      <SkeletonBlock height={196} radius={TILE} style={styles.stack} />
      <View style={styles.pair}>
        <SkeletonBlock height={125} radius={TILE} style={styles.half} />
        <SkeletonBlock height={125} radius={TILE} style={styles.half} />
      </View>
      <SkeletonBlock height={175} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={181} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={170} radius={TILE} style={styles.stack} />
    </>
  );
}

// « Stats » : titre « Régularité », trois tuiles côte à côte (streak, séances, temps), puis « Activité » (titre + deux
// pastilles à droite) et ses cartes.
function Stats() {
  return (
    <>
      <SkeletonBlock width={120} height={18} radius={6} style={styles.sectionTitle} />
      <View style={styles.trio}>
        <SkeletonBlock height={123} radius={TILE} style={styles.third} />
        <SkeletonBlock height={123} radius={TILE} style={styles.third} />
        <SkeletonBlock height={123} radius={TILE} style={styles.third} />
      </View>
      <View style={styles.sectionHead}>
        <SkeletonBlock width={92} height={18} radius={6} />
        <View style={styles.pills}>
          <SkeletonBlock width={68} height={28} radius={14} />
          <SkeletonBlock width={96} height={28} radius={14} />
        </View>
      </View>
      <SkeletonBlock height={200} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={150} radius={TILE} style={styles.stack} />
    </>
  );
}

// « Communauté » : la grande tuile « Trouver des sportifs » (le titre passe à la ligne sur son téléphone : ~154),
// « Classement des niveaux » (titre + carte), puis « Profil public » et les mix partagés.
function Community() {
  return (
    <>
      <SkeletonBlock height={154} radius={TILE} style={styles.stack} />
      <View style={styles.sectionHead}>
        <SkeletonBlock width={170} height={18} radius={6} />
      </View>
      <SkeletonBlock height={87} radius={24} style={styles.afterLeaderboard} />
      <SkeletonBlock height={250} radius={TILE} style={styles.stack} />
      <SkeletonBlock height={140} radius={TILE} style={styles.stack} />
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
  levelNumber: { marginHorizontal: 2 },
  levelSide: { flex: 1, justifyContent: 'center' },
  levelBar: { marginTop: 14 },
  levelLine1: { marginTop: 13 },
  levelLine2: { marginTop: 6 },
  levelXp: { marginTop: 8 },
  stack: { marginBottom: GAP_STACK },
  pair: { flexDirection: 'row', gap: GAP_SIDE, marginBottom: GAP_STACK },
  half: { flex: 1, width: undefined },
  trio: { flexDirection: 'row', gap: GAP_SIDE, marginBottom: GAP_STACK + 6 },
  third: { flex: 1, width: undefined },
  // Titre de section posé au-dessus de la première tuile (« Régularité »).
  sectionTitle: { marginTop: 4, marginBottom: 25 },
  // Ligne de titre d'une section (titre à gauche, pastilles à droite).
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 34,
    marginBottom: 12,
  },
  pills: { flexDirection: 'row', gap: 8 },
  afterLeaderboard: { marginBottom: GAP_STACK + 6 },
});
