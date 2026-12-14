import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkeletonGroup, SkeletonBlock } from '../common/Skeleton';
import { SoftFill } from '../common/SoftSurface';
import { BOTTOM_GAP, BUTTON_HEIGHT, ROUND_SIZE } from '../../lib/buttonTokens';
import { SPACE } from '../../lib/spacing';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { TIMERS } from '../../lib/timers-config';

// Couleur du mode MIX : les cartes du squelette prennent la même teinte « verre doux » que les
// vrais blocs du constructeur (lib/softSurface.js), pas un blanc translucide neutre.
const MIX_COLOR = TIMERS.find((t) => t.id === 'mix')?.color || '#9575FF';

// Largeurs des libellés d'un bloc : varient d'une ligne à l'autre, comme de vrais noms.
const ROWS = [
  { badge: 54, label: 116, role: 58, sub: 96 },
  { badge: 62, label: 84, role: 66, sub: 78 },
  { badge: 50, label: 132, role: 52, sub: 104 },
  { badge: 58, label: 100, role: 62, sub: 88 },
  { badge: 54, label: 120, role: 58, sub: 92 },
];

/**
 * Squelette du constructeur MIX : il a la FORME de l'écran réel, bloc dans bloc (12/2026, retour
 * « le squelette n'est pas imbriqué dans les blocs »). Chaque bloc de séance est une vraie carte
 * teintée du violet du MIX, qui contient ses petites pièces (numéro, étiquette du type, nom, rôle,
 * poignée) ; la barre du bas reprend ses trois boutons (Ajouter un bloc, Enregistrer, Lancer).
 *
 * Mesures relevées dans `app/mix-builder.js` (jetons `SPACE`, lib/spacing.js) : barre du haut (boutons
 * ronds 44, marges 24), en-tête (pastille 20, nom 32, durée 45), frise 8, titre de section + « Tout
 * vider » (36), bloc de séance (minHeight 84 + 16 d'interligne), boutons du bas (56 + 16 + 56, marge
 * basse BOTTOM_GAP). Il n'y a PAS de ligne « BUILDER MIX » : un seul titre, « Constructeur ».
 * Si une de ces mises en page change, la mettre à jour ici aussi.
 */
export default function MixBuilderSkeleton() {
  // Marges de sécurité lues UNE fois dans le contexte, pas par un SafeAreaView natif : celui-ci
  // recalcule ses marges pendant l'arrivée de l'écran et pouvait tomber à 0 en route (retour du
  // 14/12 : le squelette « se surélevait » d'un coup, sous l'horloge). Même méthode que HomeSkeleton.
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <SkeletonGroup style={styles.flex}>
        {/* ── Barre du haut : fermer, titre « Constructeur » (20), partager + Mes mix ── */}
        <View style={styles.topBar}>
          <SkeletonBlock width={ROUND_SIZE.nav} height={ROUND_SIZE.nav} radius={ROUND_SIZE.nav / 2} />
          <SkeletonBlock width={124} height={16} radius={8} />
          <View style={styles.topBarRight}>
            <SkeletonBlock width={ROUND_SIZE.nav} height={ROUND_SIZE.nav} radius={ROUND_SIZE.nav / 2} />
            <SkeletonBlock width={66} height={BUTTON_HEIGHT.nav} radius={BUTTON_HEIGHT.nav / 2} />
          </View>
        </View>

        <View style={styles.body}>
          {/* ── En-tête : « Ton MIX », nom, résumé / durée ── */}
          <View style={styles.hero}>
            <View style={styles.heroLeft}>
              <View style={styles.kickerRow}>
                <SkeletonBlock width={58} height={10} radius={5} />
                <SkeletonBlock width={20} height={20} radius={10} />
              </View>
              <Line height={32} width="72%" blockHeight={26} radius={9} />
              <Line height={14} width={96} blockHeight={11} style={styles.meta} />
            </View>
            <View style={styles.heroRight}>
              <Line height={13} width={64} blockHeight={10} style={styles.durLabel} />
              <Line height={45} width={100} blockHeight={32} radius={9} />
            </View>
          </View>

          {/* ── Frise : un segment par bloc ── */}
          <View style={styles.timeline}>
            <SkeletonBlock width={undefined} height={8} radius={2} style={{ flex: 3 }} />
            <SkeletonBlock width={undefined} height={8} radius={2} style={{ flex: 2 }} />
            <SkeletonBlock width={undefined} height={8} radius={2} style={{ flex: 4 }} />
            <SkeletonBlock width={undefined} height={8} radius={2} style={{ flex: 2 }} />
          </View>

          {/* ── Titre de la liste + « Tout vider » ── */}
          <View style={styles.sectionHead}>
            <View style={styles.sectionHeadText}>
              <Line height={13} width={130} blockHeight={10} />
              <Line height={13} width={190} blockHeight={9} />
            </View>
            <SkeletonBlock width={112} height={BUTTON_HEIGHT.sm} radius={BUTTON_HEIGHT.sm / 2} />
          </View>

          {/* ── Blocs de la séance : chacun est une carte teintée avec ses pièces dedans ── */}
          {ROWS.map((r, i) => (
            <View key={i} style={styles.rowGap}>
              <View style={styles.row}>
                <SoftFill color={MIX_COLOR} level={2} />
                <SkeletonBlock width={40} height={40} radius={14} />
                <View style={styles.rowInfo}>
                  <View style={styles.rowInfoTop}>
                    <SkeletonBlock width={r.badge} height={21} radius={8} />
                    <SkeletonBlock width={r.label} height={14} radius={7} />
                  </View>
                  <View style={styles.rowMeta}>
                    <SkeletonBlock width={r.role} height={18} radius={8} />
                    <SkeletonBlock width={r.sub} height={10} radius={5} />
                  </View>
                </View>
                <View style={styles.dragHandle}>
                  <SkeletonBlock width={16} height={20} radius={6} />
                </View>
              </View>
            </View>
          ))}
        </View>

        {/* ── Barre du bas : Ajouter un bloc, puis Enregistrer + Lancer ── */}
        <View style={styles.bottom}>
          <GhostButton label={108} />
          <View style={styles.bottomActions}>
            <GhostButton label={84} style={styles.saveSlot} />
            <GhostButton label={52} color={MIX_COLOR} level={3} style={styles.launchSlot} />
          </View>
        </View>
      </SkeletonGroup>
    </View>
  );
}

/** Une ligne de texte : une boîte de la hauteur réelle de la ligne, avec le bloc gris centré dedans. */
function Line({ height, width, blockHeight, radius = 5, style }) {
  return (
    <View style={[{ height, justifyContent: 'center' }, style]}>
      <SkeletonBlock width={width} height={blockHeight} radius={radius} />
    </View>
  );
}

/** Un bouton du bas : capsule « verre doux » (teintée si `color`) avec sa petite icône et son libellé dedans. */
function GhostButton({ label, color, level = 3, style }) {
  return (
    <View style={[styles.ghost, style]}>
      <SoftFill color={color} level={level} />
      <SkeletonBlock width={16} height={16} radius={8} />
      <SkeletonBlock width={label} height={12} radius={6} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.sm,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  body: {
    flex: 1,
    paddingHorizontal: SPACE.xl,
    overflow: 'hidden',
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 4,
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.xl,
    gap: SPACE.md,
  },
  heroLeft: { flex: 1, minWidth: 0 },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    height: 20,
    marginBottom: SPACE.sm,
  },
  meta: { marginTop: 6 },
  heroRight: { alignItems: 'flex-end' },
  durLabel: { marginBottom: 4, alignItems: 'flex-end' },
  timeline: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    gap: 2,
    marginBottom: 24,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACE.md,
    marginBottom: SPACE.lg,
    paddingHorizontal: 4,
  },
  sectionHeadText: { flexShrink: 1, gap: 4 },
  // Mêmes mesures que `row` / `rowGap` du constructeur : carte arrondie à 24, 16 de marge, 84 au moins,
  // 16 d'interligne SOUS la carte.
  rowGap: { paddingBottom: SPACE.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 24,
    boxShadow: SURFACE_HIGHLIGHT,
    padding: SPACE.lg,
    overflow: 'hidden',
    minHeight: 84,
  },
  rowInfo: { flex: 1, minWidth: 0 },
  rowInfoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 3,
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dragHandle: {
    width: 28,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: {
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: BOTTOM_GAP,
  },
  bottomActions: {
    flexDirection: 'row',
    gap: SPACE.md,
    marginTop: SPACE.lg,
  },
  saveSlot: { flex: 1 },
  launchSlot: { flex: 1.35 },
  ghost: {
    height: BUTTON_HEIGHT.lg,
    borderRadius: BUTTON_HEIGHT.lg / 2,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    boxShadow: SURFACE_HIGHLIGHT,
  },
});
