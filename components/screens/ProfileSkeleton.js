import { View, StyleSheet } from 'react-native';

import { SkeletonGroup, SkeletonBlock } from '../common/Skeleton';
import { GAP_SIDE, GAP_STACK } from '../../lib/spacing';

const AVATAR = 72;
const TILE_RADIUS = 28;
// Écarts du lot 1 (lib/spacing.js) : 12 côte à côte, 24 entre blocs empilés (comme ProfileLevel, ProfileWeek...).
const GAP = GAP_SIDE;
// Hauteur de la ligne d'identité du vrai en-tête (ProfileHeader) : pseudo 28 pt, @identifiant, disciplines, « Membre
// depuis » = ~107 dp avec l'identifiant, ~83 sans (relevé sur capture, 09/12/2026 : le squelette en faisait 72, tout le
// reste était décalé de ~35 dp vers le haut et ses formes passaient sur le texte du vrai contenu).
const ROW_WITH_HANDLE = 107;
const ROW_NO_HANDLE = 83;

/**
 * Squelette du Profil, style « Ta couleur » (08/12/2026) : il a la FORME de la rubrique « Moi »
 * (celle qui s'ouvre toujours) pour que la page ne saute pas quand le vrai contenu le remplace.
 * Hauteurs relevées dans ProfileHeader (avatar 72, ligne d'identité 107 / 83, bulle de description 43 + 16),
 * ProfileAccount (carte « Se connecter » 91 + 14), ProfileTabs (40 + 20), ProfileLevel (chiffre 137 + 24),
 * ProfileWeek (semaine 196, série et séances 125, constat 175) et ProfileSeasonRow (181).
 * Si une de ces mises en page change, la mettre à jour ici aussi.
 *
 * `showAccount` : la carte « Se connecter » n'existe que quand personne n'est connecté.
 * `showHandle` : la ligne « @identifiant » n'existe que pour un compte connecté.
 * `weightCount` : gardé pour compatibilité (le poids est dans la rubrique « Stats »).
 */
export default function ProfileSkeleton({ showAccount = true, showHandle = false }) {
  return (
    <SkeletonGroup style={styles.root}>
      {/* ── Identité : avatar cerclé, pseudo, @identifiant, disciplines, ancienneté ── */}
      <View style={[styles.identityRow, { height: showHandle ? ROW_WITH_HANDLE : ROW_NO_HANDLE }]}>
        <SkeletonBlock width={AVATAR} height={AVATAR} radius={AVATAR / 2} />
        <View style={styles.identityText}>
          <SkeletonBlock width={150} height={26} radius={9} style={{ marginTop: 4 }} />
          {showHandle && <SkeletonBlock width={96} height={12} radius={6} style={{ marginTop: 12 }} />}
          <SkeletonBlock width={168} height={14} radius={7} style={{ marginTop: showHandle ? 11 : 12 }} />
          <SkeletonBlock width={118} height={10} radius={5} style={{ marginTop: 12 }} />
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
        <SkeletonBlock width={128} height={40} radius={20} />
      </View>

      {/* ── Niveau : grand chiffre + réglette (même disposition que ProfileLevel) ── */}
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

      {/* ── Ta semaine ── */}
      <SkeletonBlock height={196} radius={TILE_RADIUS} style={styles.tile} />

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
  // L'avatar est centré dans la ligne, le texte part du haut (comme le vrai en-tête).
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  identityText: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'flex-start',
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
  // Le chiffre occupe 56 dp de large (minWidth du vrai) ; son bloc reste centré dedans.
  levelNumber: { marginHorizontal: 2 },
  levelSide: {
    flex: 1,
    justifyContent: 'center',
  },
  levelBar: { marginTop: 14 },
  levelLine1: { marginTop: 13 },
  levelLine2: { marginTop: 6 },
  levelXp: { marginTop: 8 },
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
