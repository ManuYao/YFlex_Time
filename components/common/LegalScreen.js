import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import GradientBackground from './GradientBackground';
import IconButton from './IconButton';
import { goBackSafe } from '../../lib/navigation';
import { fonts } from '../../lib/fonts';
import { ROUND_SIZE } from '../../lib/buttonTokens';
import { haptic } from '../../hooks/useHaptic';
import { SOFT_EDGE } from '../../lib/softEdge';
import SoftScrollView from './SoftScroll';

export default function LegalScreen({ title, updatedAt, sections }) {
  const router = useRouter();

  return (
    <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton
            icon="back"
            haptic={haptic.light}
            onPress={() => goBackSafe(router)}
            accessibilityLabel="Retour"
          />
          <Text style={styles.topTitle}>{title}</Text>
          {/* Fantôme de la taille du bouton retour : garde le titre centré. */}
          <View style={styles.iconBtnGhost} />
        </View>

        <SoftScrollView
          fadingEdgeLength={SOFT_EDGE}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {!!updatedAt && <Text style={styles.updatedAt}>Dernière mise à jour · {updatedAt}</Text>}

          {sections.map((section, i) => (
            <View key={i} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.heading}</Text>
              {section.paragraphs.map((p, j) => (
                <Text key={j} style={styles.paragraph}>{p}</Text>
              ))}
            </View>
          ))}
        </SoftScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
  },
  iconBtnGhost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 18,
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },

  list: { flex: 1 },
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 40,
  },

  updatedAt: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.40)',
    marginBottom: 20,
  },

  section: {
    marginBottom: 22,
  },
  sectionTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    letterSpacing: -0.2,
    color: '#FFFFFF',
    marginBottom: 8,
  },
  paragraph: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.65)',
    marginBottom: 8,
  },
});
