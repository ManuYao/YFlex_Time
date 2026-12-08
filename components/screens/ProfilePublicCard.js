import { StyleSheet, Text, View } from 'react-native';

import Button from '../common/Button';
import Toggle from '../common/Toggle';
import PressTap from '../common/PressTap';
import { PROFILE_WIDGETS } from '../../lib/publicProfileShape';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';

/**
 * Carte « Profil public » du Profil : activer / régler / retirer son profil visible par les
 * autres sportifs. Toute la logique est dans hooks/usePublicProfile.js ; les règles dans
 * lib/publicProfileShape.js. Rien n'est publié tant que la personne n'a pas appuyé sur
 * « Activer ».
 *
 * `profile` = valeur de usePublicProfile ; `choices` = trophées gagnés [{ id, name }].
 */
export default function ProfilePublicCard({
  profile,
  choices,
  onLogin,
  onPickShowcase,
  onAskRemove,
  onPreview,
}) {
  const { status, settings, busy, error, activate, update } = profile;
  if (status === 'loading') return null;

  const showcaseNames = settings.showcase
    .map((id) => choices.find((c) => c.id === id)?.name)
    .filter(Boolean);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Profil public</Text>
      <View style={styles.card}>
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
              Les autres sportifs pourront te retrouver par ton pseudo et voir ton niveau et ta vitrine de
              trophées. Tu choisis ce qui se voit, et tu peux le retirer quand tu veux.
            </Text>
            <Button
              variant="solid"
              size="md"
              label="Activer mon profil public"
              haptic={haptic.medium}
              loading={busy}
              onPress={() => activate()}
            />
            {!!error && (
              <Text style={styles.error}>
                {error === 'unavailable'
                  ? 'Le profil public n’est pas encore disponible.'
                  : 'Impossible d’activer pour le moment. Vérifie ta connexion et réessaie.'}
              </Text>
            )}
          </>
        )}

        {status === 'on' && (
          <>
            <Button
              variant="glass"
              size="md"
              label="Voir mon profil comme les autres"
              haptic={haptic.light}
              onPress={onPreview}
            />

            <Row
              title="Profil privé"
              hint="Seul ton pseudo se voit, pour qu’on puisse te retrouver."
              control={
                <Toggle value={settings.isPrivate} onChange={(v) => update({ isPrivate: v })} />
              }
            />

            <View style={settings.isPrivate ? styles.dimmed : null} pointerEvents={settings.isPrivate ? 'none' : 'auto'}>
              <PressTap
                onPress={onPickShowcase}
                onHapticIn={haptic.light}
                accessibilityRole="button"
                accessibilityLabel="Choisir les trophées de la vitrine"
                style={styles.showcaseRow}
              >
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>Ma vitrine</Text>
                  <Text style={styles.rowHint} numberOfLines={2}>
                    {showcaseNames.length > 0
                      ? showcaseNames.join(' · ')
                      : 'Choisis jusqu’à 3 trophées à montrer'}
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </PressTap>

              <Text style={styles.subTitle}>Ce que les autres peuvent voir en plus</Text>
              {PROFILE_WIDGETS.map((w) => (
                <Row
                  key={w.key}
                  title={w.label}
                  hint={w.hint}
                  control={
                    <Toggle
                      value={!!settings.widgets[w.key]}
                      onChange={(v) => update({ widgets: { [w.key]: v } })}
                    />
                  }
                />
              ))}
            </View>

            {!!error && (
              <Text style={styles.error}>
                {error === 'unavailable'
                  ? 'Le profil public n’est pas encore disponible.'
                  : 'Impossible d’enregistrer pour le moment. Vérifie ta connexion.'}
              </Text>
            )}

            <Button
              variant="ghost"
              size="sm"
              label="Retirer mon profil public"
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

function Row({ title, hint, control }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {!!hint && <Text style={styles.rowHint}>{hint}</Text>}
      </View>
      {control}
    </View>
  );
}

const styles = StyleSheet.create({
  // Style « Ta couleur » du Profil (08/12/2026) : titre en casse normale, tuile sans bordure.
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
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  text: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.75)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  rowText: { flex: 1 },
  rowTitle: { fontFamily: fonts.sansBold, fontSize: 15, color: '#FFFFFF' },
  rowHint: { fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 17, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  showcaseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    marginVertical: 4,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  chevron: { fontFamily: fonts.sansBold, fontSize: 22, color: 'rgba(255,255,255,0.5)' },
  subTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.45)',
    textTransform: 'uppercase',
    marginTop: 10,
    marginBottom: 2,
  },
  dimmed: { opacity: 0.4 },
  error: { fontFamily: fonts.sansMedium, fontSize: 12, color: '#FF7A7A' },
  remove: { alignSelf: 'flex-start' },
});
