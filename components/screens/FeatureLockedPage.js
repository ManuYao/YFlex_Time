import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import AppIcon from '../common/AppIcon';
import IconButton from '../common/IconButton';
import { haptic } from '../../hooks/useHaptic';
import { goBackSafe } from '../../lib/navigation';
import { fonts } from '../../lib/fonts';

/**
 * Page « En préparation » : prend la place d'une page verrouillée (lib/featureSwitches.js)
 * quand elle vit dans un pager avec d'autres pages ouvertes (Historique / Planning, app/history.js).
 * La personne peut toujours glisser vers l'autre page. Rien n'est supprimé : les données
 * de la page restent sur le téléphone, seule la page est fermée.
 */
export default function FeatureLockedPage({ width, height, title, hint }) {
  const router = useRouter();
  return (
    <View style={[styles.page, { width, height }]}>
      <View style={styles.topBar}>
        <IconButton
          icon="back"
          halo="left"
          haptic={haptic.light}
          onPress={() => goBackSafe(router)}
          accessibilityLabel="Retour"
        />
        <Text style={styles.topTitle}>{title}</Text>
        <View style={styles.topSpacer} />
      </View>
      <View style={styles.body}>
        <View style={styles.badge}>
          <AppIcon name="lock" size={26} color="#FFFFFF" />
        </View>
        <Text style={styles.title}>En préparation</Text>
        {!!hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 17,
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  topSpacer: { width: 44 },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingBottom: 80,
  },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.55)',
    marginTop: 8,
  },
});
