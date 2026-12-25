import { StyleSheet, Text, View } from 'react-native';

import AppIcon from '../common/AppIcon';
import PressTap from '../common/PressTap';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { COMMUNITY, CommunityTile, SECTION_GAP, withAlpha } from './communityTheme';

const TINT = COMMUNITY.find;

// Grande tuile d'entrée de la Communauté : elle ouvre la recherche de sportifs (app/people.js).
// C'est la plus grande et la plus colorée de la rubrique : le reste respire autour d'elle.
export default function ProfilePeopleRow({ onOpen, badge = 0 }) {
  return (
    <View style={styles.section}>
      <PressTap
        onPress={onOpen}
        onHapticIn={haptic.light}
        accessibilityRole="button"
        accessibilityLabel="Trouver des sportifs"
      >
        <CommunityTile tint={TINT} strength={0.3} radius={32}>
          <View style={styles.card}>
            <View style={styles.iconWrap}>
              <AppIcon name="user" size={28} color={TINT} />
            </View>
            <View style={styles.text}>
              <Text style={styles.title}>Trouver des sportifs</Text>
              {badge > 0 ? (
                <View style={styles.alert}>
                  <View style={styles.alertDot} />
                  <Text style={styles.alertText}>{`${badge} demande${badge > 1 ? 's' : ''} en attente`}</Text>
                </View>
              ) : (
                <Text style={styles.sub}>Cherche un pseudo ou un @identifiant</Text>
              )}
            </View>
            <View style={styles.go}>
              <AppIcon name="arrow" size={18} color="#0B0B0E" />
            </View>
          </View>
        </CommunityTile>
      </PressTap>
    </View>
  );
}

const styles = StyleSheet.create({
  // Le hero est collé à ce qui suit un peu moins que les autres sections : il ouvre la page.
  section: { marginBottom: SECTION_GAP - 4 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 22,
    paddingVertical: 26,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(TINT, 0.2),
  },
  text: { flex: 1 },
  title: { fontFamily: fonts.sansExtraBold, fontSize: 21, color: '#FFFFFF' },
  sub: { fontFamily: fonts.sansMedium, fontSize: 13.5, color: 'rgba(255,255,255,0.65)', marginTop: 4 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6 },
  alertDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF4F64' },
  alertText: { fontFamily: fonts.sansBold, fontSize: 13.5, color: '#FFFFFF' },
  go: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TINT,
  },
});
