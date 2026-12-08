import { StyleSheet, Text, View } from 'react-native';

import { useFeatureGate } from '../../hooks/useFeatureGate';
import { fonts } from '../../lib/fonts';

const CYAN = '#4FD1E8';

/**
 * Petite pastille « DEV » : repère d'une zone ouverte SEULEMENT grâce au mode
 * développeur (lib/featureSwitches.js, règle 4). Les testeurs ne la voient jamais :
 * pour eux la zone est verrouillée, pas marquée. Rien non plus quand « Voir comme un
 * testeur » est allumé.
 */
export default function DevTag({ id, style }) {
  const { devOnly } = useFeatureGate();
  if (!devOnly(id)) return null;
  return (
    <View style={[styles.pill, style]} pointerEvents="none">
      <Text style={styles.text}>DEV</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 9,
    backgroundColor: 'rgba(79,209,232,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(79,209,232,0.45)',
  },
  text: { fontFamily: fonts.sansBold, fontSize: 9, letterSpacing: 1.6, color: CYAN },
});
