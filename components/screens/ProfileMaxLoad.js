import { StyleSheet, Text, View } from 'react-native';

import Button from '../common/Button';
import { SoftFill } from '../common/SoftSurface';
import { haptic } from '../../hooks/useHaptic';
import { formatWeightDate } from '../../lib/bodyWeightShape';
import { fonts } from '../../lib/fonts';
import { formatMaxLoad } from '../../lib/maxLoadShape';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';

/**
 * Section « Charge maximale » du Profil (rubrique Stats) : un seul chiffre, à noter ou à changer. C'est
 * ici que la trouvent ceux qui avaient déjà l'app (aucune fenêtre ne s'ouvre toute seule). Locale, jamais
 * partagée. `entry` : { kg, at } ou `null` (lib/maxLoad.js).
 */
export default function ProfileMaxLoad({ entry, onEdit }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Charge maximale</Text>
      <View style={styles.card}>
        <SoftFill level={2} />
        {entry ? (
          <>
            <View style={styles.valueRow}>
              <Text style={styles.value} numberOfLines={1}>{formatMaxLoad(entry.kg)}</Text>
              <Text style={styles.unit}>kg</Text>
            </View>
            <Text style={styles.sub}>{`Notée : ${formatWeightDate(entry.at).toLowerCase()}`}</Text>
          </>
        ) : (
          <Text style={styles.empty}>Le plus lourd que tu as déjà soulevé</Text>
        )}
        <Button
          variant="glass"
          size="md"
          fullWidth
          label={entry ? 'Changer' : 'Noter ma charge'}
          haptic={haptic.light}
          onPress={onEdit}
          style={styles.cta}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 24 },
  sectionTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 17,
    color: '#FFFFFF',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  card: { borderRadius: 24, padding: 20, overflow: 'hidden', boxShadow: SURFACE_HIGHLIGHT },
  valueRow: { flexDirection: 'row', alignItems: 'baseline' },
  value: { fontFamily: fonts.display, fontSize: 72, lineHeight: 86, color: '#FFFFFF', includeFontPadding: false },
  unit: { marginLeft: 5, fontFamily: fonts.sansBold, fontSize: 16, color: 'rgba(255,255,255,0.60)' },
  sub: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.65)' },
  empty: { fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 21, color: '#FFFFFF' },
  cta: { marginTop: 16 },
});
