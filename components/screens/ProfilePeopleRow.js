import { StyleSheet, Text, View } from 'react-native';

import AppIcon from '../common/AppIcon';
import PressTap from '../common/PressTap';
import { SoftFill } from '../common/SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';

// Rangée du Profil qui ouvre la recherche de sportifs (app/people.js).
export default function ProfilePeopleRow({ onOpen, badge = 0 }) {
  return (
    <View style={styles.section}>
      <PressTap
        onPress={onOpen}
        onHapticIn={haptic.light}
        accessibilityRole="button"
        accessibilityLabel="Trouver des sportifs"
      >
        <View style={styles.card}>
          <SoftFill level={3} />
          <View style={styles.iconWrap}>
            <AppIcon name="user" size={22} color="#FFFFFF" />
          </View>
          <View style={styles.text}>
            <Text style={styles.title}>Trouver des sportifs</Text>
            <Text style={[styles.sub, badge > 0 && styles.subAlert]}>
              {badge > 0 ? `${badge} demande${badge > 1 ? 's' : ''} en attente` : 'Cherche un pseudo'}
            </Text>
          </View>
          <AppIcon name="arrow" size={18} color="rgba(255,255,255,0.6)" />
        </View>
      </PressTap>
    </View>
  );
}

// Style « Ta couleur » du Profil (08/12/2026) : tuile pleine largeur sans bordure, textes en
// casse normale.
const styles = StyleSheet.create({
  section: { marginBottom: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 28,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  text: { flex: 1 },
  title: { fontFamily: fonts.sansExtraBold, fontSize: 17, color: '#FFFFFF' },
  sub: { fontFamily: fonts.sansMedium, fontSize: 13, color: 'rgba(255,255,255,0.6)', marginTop: 2 },
  subAlert: { fontFamily: fonts.sansBold, color: '#FFFFFF' },
});
