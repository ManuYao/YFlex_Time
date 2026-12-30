import { StyleSheet, Text, View } from 'react-native';

import BodyGenderSetting from '../common/BodyGenderSetting';
import { SoftFill } from '../common/SoftSurface';
import { fonts } from '../../lib/fonts';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';

/**
 * Section « Mon corps » du Profil (rubrique Stats) : femme ou homme, le même réglage que dans les
 * Paramètres. Reste sur le téléphone, jamais partagé.
 */
export default function ProfileBody() {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Mon corps</Text>
      <View style={styles.card}>
        <SoftFill level={2} />
        <BodyGenderSetting maxHeight={270} stroke="#141417" />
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
});
