import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import GradientBackground from './GradientBackground';
import IconButton from './IconButton';
import AppIcon from './AppIcon';
import PressTap from './PressTap';
import { goBackSafe } from '../../lib/navigation';
import { PLURAL_SECTIONS, SECTION_LABELS } from '../../lib/maintenanceLock';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';
import { ROUND_SIZE } from '../../lib/buttonTokens';

/**
 * Écran GRISÉ d'une section en travaux pendant une maintenance (règle du 08/12/2026). Aucun
 * contenu n'est monté dessous. Le retour fonctionne ; la carte reçoit les appuis : au 10ᵉ de
 * suite la section se débloque (hooks/useMaintenanceLock.js). Rien n'indique qu'il faut taper :
 * c'est un Easter egg.
 */
export default function MaintenanceLockedScreen({ section, onTap, embedded = false, width, height }) {
  const router = useRouter();
  const label = SECTION_LABELS[section] || 'Cette partie';
  const verb = PLURAL_SECTIONS.includes(section) ? 'sont' : 'est';
  const content = (
    <>
      <View style={styles.topBar}>
        <IconButton
          icon="back"
          haptic={haptic.light}
          onPress={() => goBackSafe(router)}
          accessibilityLabel="Retour"
        />
        <View style={styles.ghost} />
      </View>
      <View style={styles.center}>
        <PressTap onPress={onTap} tapScale={1} accessibilityRole="text" style={styles.card}>
          <View style={styles.iconWrap}>
            <AppIcon name="lock" size={26} color="rgba(255,255,255,0.45)" />
          </View>
          <Text style={styles.title}>{`${label} ${verb} en travaux`}</Text>
          <Text style={styles.body}>On améliore cette partie. Elle revient très bientôt.</Text>
        </PressTap>
      </View>
    </>
  );
  // Page d'un pager (Historique / Planning) : le fond et la zone sûre sont ceux de l'écran parent.
  if (embedded) return <View style={{ width, height }}>{content}</View>;
  return (
    <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} grain>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {content}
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
  },
  ghost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  center: { flex: 1, paddingHorizontal: 28, justifyContent: 'center' },
  card: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 36,
    paddingHorizontal: 24,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    opacity: 0.85,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  title: { fontFamily: fonts.sansExtraBold, fontSize: 20, color: 'rgba(255,255,255,0.55)', textAlign: 'center' },
  body: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.40)',
    textAlign: 'center',
  },
});
