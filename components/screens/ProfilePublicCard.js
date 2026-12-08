import { StyleSheet, Text, View } from 'react-native';

import Button from '../common/Button';
import { anyBlockOn } from '../../lib/publicProfileShape';
import { formatHandle, cooldownText } from '../../lib/handleShape';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { COMMUNITY, CommunityTile, SECTION_GAP, withAlpha } from './communityTheme';

const TINT = COMMUNITY.profile;

/**
 * Carte « Profil public » de l'onglet Communauté. Les réglages se font maintenant DANS le Profil
 * (le crayon à côté du nom : un appui sur un bloc le montre aux autres en violet). Cette carte
 * dit où on en est, ouvre ce mode, montre l'aperçu et permet de ne plus être trouvable.
 * `profile` = valeur de usePublicProfile.
 */
export default function ProfilePublicCard({ profile, handle, onEditHandle, onLogin, onStartEdit, onAskRemove, onPreview }) {
  const { status, settings } = profile;
  if (status === 'loading') return null;
  const shared = status === 'on' && anyBlockOn(settings);
  // Ligne « Ton identifiant » (@Yming) : visible dès qu'on a un compte et que les identifiants existent.
  const showHandle = (status === 'off' || status === 'on') && handle && handle.status === 'ready';
  const hasHandle = !!(handle && handle.handle);

  return (
    <View style={styles.section}>
      <CommunityTile tint={TINT} strength={0.26} style={styles.card}>
        {/* Le titre est DANS la tuile (grammaire du Profil) avec l'état en un coup d'œil. */}
        <View style={styles.head}>
          <Text style={styles.sectionTitle}>Profil public</Text>
          {status === 'on' && (
            <View style={[styles.chip, { backgroundColor: withAlpha('#1FC777', 0.2) }]}>
              <View style={[styles.chipDot, { backgroundColor: '#1FC777' }]} />
              <Text style={styles.chipText}>{shared ? 'Visible' : 'Pseudo seul'}</Text>
            </View>
          )}
          {status === 'off' && (
            <View style={styles.chip}>
              <Text style={styles.chipText}>Non public</Text>
            </View>
          )}
        </View>
        {showHandle && (
          <View style={styles.handleRow}>
            <View style={styles.handleText}>
              <Text style={styles.handleLabel}>Ton identifiant</Text>
              <Text style={styles.handleValue} numberOfLines={1}>
                {hasHandle ? formatHandle(handle.handle) : 'Pas encore choisi'}
              </Text>
              <Text style={styles.handleHint}>
                {hasHandle
                  ? handle.daysLeft > 0
                    ? `Modifiable ${cooldownText(handle.daysLeft)}`
                    : 'Modifiable maintenant'
                  : 'Les autres te cherchent avec @identifiant'}
              </Text>
            </View>
            <Button
              variant="glass"
              size="sm"
              label={hasHandle ? 'Changer' : 'Choisir'}
              haptic={haptic.light}
              onPress={onEditHandle}
            />
          </View>
        )}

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
      </CommunityTile>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: SECTION_GAP },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 19,
    color: '#FFFFFF',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  chipDot: { width: 7, height: 7, borderRadius: 3.5 },
  chipText: { fontFamily: fonts.sansBold, fontSize: 12, color: '#FFFFFF' },
  card: {
    gap: 16,
    padding: 22,
  },
  text: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.75)' },
  remove: { alignSelf: 'flex-start' },
  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  handleText: { flex: 1 },
  handleLabel: { fontFamily: fonts.sansBold, fontSize: 10, letterSpacing: 3, color: 'rgba(255,255,255,0.50)', textTransform: 'uppercase' },
  handleValue: { fontFamily: fonts.sansExtraBold, fontSize: 19, color: '#FFFFFF', marginTop: 2 },
  handleHint: { fontFamily: fonts.sansMedium, fontSize: 12, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
});
