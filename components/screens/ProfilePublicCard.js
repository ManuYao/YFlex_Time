import { StyleSheet, Text, View } from 'react-native';

import Button from '../common/Button';
import { SoftFill } from '../common/SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { anyBlockOn } from '../../lib/publicProfileShape';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';

/**
 * Carte « Profil public » de l'onglet Communauté. Les réglages se font maintenant DANS le Profil
 * (le crayon à côté du nom : un appui sur un bloc le montre aux autres en violet). Cette carte
 * dit où on en est, ouvre ce mode, montre l'aperçu et permet de ne plus être trouvable.
 * `profile` = valeur de usePublicProfile.
 */
export default function ProfilePublicCard({ profile, onLogin, onStartEdit, onAskRemove, onPreview }) {
  const { status, settings } = profile;
  if (status === 'loading') return null;
  const shared = status === 'on' && anyBlockOn(settings);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Profil public</Text>
      <View style={styles.card}>
        <SoftFill level={2} />
        {status === 'signedOut' && (
          <>
            <Text style={styles.text}>
              Connecte-toi pour avoir un profil que les autres sportifs peuvent retrouver.
            </Text>
            <Button variant="glass" size="md" label="Se connecter" haptic={haptic.light} onPress={onLogin} />
          </>
        )}

        {status === 'unavailable' && (
          <Text style={styles.text}>Le profil public n’est pas encore disponible. Il arrive bientôt.</Text>
        )}

        {status === 'off' && (
          <>
            <Text style={styles.text}>
              Les autres sportifs peuvent te retrouver par ton pseudo. Tu choisis les blocs de ton Profil qu’ils
              voient : touche le crayon à côté de ton nom.
            </Text>
            <Button variant="solid" size="md" label="Choisir ce que je montre" haptic={haptic.medium} onPress={onStartEdit} />
          </>
        )}

        {status === 'on' && (
          <>
            <Text style={styles.text}>
              {shared
                ? 'Les autres voient les blocs violets de ton Profil. Touche le crayon à côté de ton nom pour changer.'
                : 'On peut te retrouver, mais seul ton pseudo se voit. Touche le crayon à côté de ton nom pour montrer des blocs.'}
            </Text>
            <Button variant="glass" size="md" label="Voir mon profil comme les autres" haptic={haptic.light} onPress={onPreview} />
            <Button variant="glass" size="md" label="Choisir ce que je montre" haptic={haptic.light} onPress={onStartEdit} />
            <Button
              variant="ghost"
              size="sm"
              label="Ne plus être trouvable"
              haptic={haptic.light}
              onPress={onAskRemove}
              style={styles.remove}
            />
          </>
        )}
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
  card: {
    gap: 12,
    padding: 20,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  text: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.75)' },
  remove: { alignSelf: 'flex-start' },
});
