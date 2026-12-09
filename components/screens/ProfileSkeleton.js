import { View, StyleSheet } from 'react-native';

import { SkeletonGroup, SkeletonBlock } from '../common/Skeleton';
import { GAP_SIDE, GAP_STACK } from '../../lib/spacing';

const AVATAR = 72;
const TILE_RADIUS = 28;
// Écarts du lot 1 (lib/spacing.js) : 12 côte à côte, 24 entre blocs empilés (comme ProfileLevel, ProfileWeek...).
const GAP = GAP_SIDE;

/**
 * Squelette du Profil, style « Ta couleur » (08/12/2026) : il a la FORME de la rubrique « Moi »
 * (celle qui s'ouvre toujours) pour que la page ne saute pas quand le vrai contenu le remplace.
 * Hauteurs relevées dans ProfileHeader (avatar 72, bulle de description 43 + 16), ProfileAccount
 * (carte « Se connecter » 91 + 14), ProfileTabs (40 + 20), ProfileLevel (chiffre 137 + 14),
 * ProfileWeek (semaine 188, série et séances 125, constat 175) et ProfileSeasonRow (181).
 * Si une de ces mises en page change, la mettre à jour ici aussi.
 *
 * `showAccount` : la carte « Se connecter » n'existe que quand personne n'est connecté.
 * `weightCount` : gardé pour compatibilité (le poids est dans la rubrique « Stats »).
 */
export default function ProfileSkeleton({ showAccount = true }) {
  return (
    <SkeletonGroup style={styles.root}>
      {/* ── Identité : avatar cerclé, pseudo, disciplines, ancienneté ── */}
      <View style={styles.identityRow}>
        <SkeletonBlock width={AVATAR} height={AVATAR} radius={AVATAR / 2} />
        <View style={styles.identityText}>
          <SkeletonBlock width={150} height={28} radius={9} />
          <SkeletonBlock width={120} height={14} radius={7} />
          <SkeletonBlock width={110} height={11} radius={6} />
        </View>
      </View>

      {/* ── Description en bulle ── */}
      <SkeletonBlock height={43} radius={18} style={styles.bio} />

      {/* ── Carte « Se connecter » (sans compte seulement) ── */}
      {showAccount && <SkeletonBlock height={91} radius={24} style={styles.account} />}

      {/* ── Rubriques ── */}
      <View style={styles.tabs}>
        <SkeletonBlock width={64} height={40} radius={20} />
        <SkeletonBlock width={72} height={40} radius={20} />
        <SkeletonBlock width={124} height={40} radius={20} />
      </View>

      {/* ── Niveau : grand chiffre + réglette ── */}
      <View style={styles.levelRow}>
        <SkeletonBlock width={64} height={110} radius={16} />
        <View style={styles.levelSide}>
          <SkeletonBlock width={60} height={11} radius={6} />
          <SkeletonBlock height={26} radius={8} />
          <SkeletonBlock width="85%" height={15} radius={7} />
          <SkeletonBlock width={150} height={10} radius={5} />
        </View>
      </View>

      {/* ── Ta semaine ── */}
      <SkeletonBlock height={188} radius={TILE_RADIUS} style={styles.tile} />

      {/* ── Série + séances ── */}
      <View style={styles.pair}>
        <SkeletonBlock height={125} radius={TILE_RADIUS} style={styles.half} />
        <SkeletonBlock height={125} radius={TILE_RADIUS} style={styles.half} />
      </View>

      {/* ── Ce que je remarque ── */}
      <SkeletonBlock height={175} radius={TILE_RADIUS} style={styles.tile} />

      {/* ── Bilan de saison ── */}
      <SkeletonBlock height={181} radius={TILE_RADIUS} style={styles.tile} />
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: 20,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    height: AVATAR,
  },
  identityText: {
    flex: 1,
    minWidth: 0,
    gap: 7,
  },
  bio: {
    marginTop: 16,
    marginBottom: 18,
  },
  account: {
    marginTop: -4,
    marginBottom: 18,
  },
  tabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    height: 137,
    marginBottom: GAP_STACK,
  },
  levelSide: {
    flex: 1,
    gap: 10,
  },
  tile: {
    marginBottom: GAP_STACK,
  },
  pair: {
    flexDirection: 'row',
    gap: GAP,
    marginBottom: GAP_STACK,
  },
  half: {
    flex: 1,
    width: undefined,
  },
});
