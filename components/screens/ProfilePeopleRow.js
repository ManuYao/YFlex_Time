import { StyleSheet, Text, View } from 'react-native';

import AppIcon from '../common/AppIcon';
import PressTap from '../common/PressTap';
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
          <View style={styles.iconWrap}>
            <AppIcon name="user" size={22} color="#FFFFFF" />
          </View>
          <View style={styles.text}>
            <Text style={styles.title}>Trouver des sportifs</Text>
            <Text style={styles.sub}>
              {badge > 0 ? `${badge} DEMANDE${badge > 1 ? 'S' : ''} EN ATTENTE` : 'CHERCHE UN PSEUDO'}
            </Text>
          </View>
          <AppIcon name="arrow" size={18} color="rgba(255,255,255,0.6)" />
        </View>
      </PressTap>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 24 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  text: { flex: 1 },
  title: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: '#FFFFFF' },
  sub: { fontFamily: fonts.sansBold, fontSize: 10, letterSpacing: 2, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
});
