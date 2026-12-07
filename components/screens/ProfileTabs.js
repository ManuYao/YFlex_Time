import { StyleSheet, Text, View } from 'react-native';

import PressTap from '../common/PressTap';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';

// Les trois rubriques du Profil (refonte du 08/12/2026) : une page courte par sujet au lieu
// d'une seule très longue.
//   moi        : niveau, trophées, bilan de saison
//   stats      : séances, temps, poids, graphiques
//   communaute : profil public, trouver des sportifs, mes mix partagés
export const PROFILE_TABS = [
  { id: 'me', label: 'Moi' },
  { id: 'stats', label: 'Stats' },
  { id: 'community', label: 'Communauté' },
];

export default function ProfileTabs({ value, onChange, badge = 0 }) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {PROFILE_TABS.map((tab) => {
        const active = tab.id === value;
        return (
          <PressTap
            key={tab.id}
            onPress={() => {
              if (!active) onChange(tab.id);
            }}
            onHapticIn={haptic.light}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            style={[styles.tab, active && styles.tabActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {tab.label}
            </Text>
            {tab.id === 'community' && badge > 0 && <View style={styles.dot} />}
          </PressTap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 6,
    padding: 4,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginBottom: 22,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 14,
  },
  tabActive: { backgroundColor: 'rgba(255,255,255,0.16)' },
  label: { fontFamily: fonts.sansBold, fontSize: 14, color: 'rgba(255,255,255,0.55)' },
  labelActive: { color: '#FFFFFF' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF4F64' },
});
