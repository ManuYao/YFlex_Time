import { StyleSheet, Text, View } from 'react-native';

import Button from '../common/Button';
import PressTap from '../common/PressTap';
import { SHARE_VIOLET } from './ShareBlock';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';

/**
 * Barre du mode partage (le crayon du Profil), collée en bas de l'écran : elle ne pousse JAMAIS le
 * contenu (le Profil reste à la même hauteur avec ou sans le mode partage). `status` vient de
 * usePublicProfile (signedOut | loading | off | on | unavailable).
 */
export default function ShareEditBar({
  status,
  error,
  anyOn,
  onLogin,
  onChangeName,
  onHideAll,
  onDone,
}) {
  return (
    <View style={styles.bar} pointerEvents="box-none">
      <View style={styles.card}>
        <Text style={styles.tag}>— CE QUE LES AUTRES VOIENT —</Text>
        {status === 'signedOut' ? (
          <Text style={styles.text}>Connecte-toi pour partager ton profil avec les autres sportifs.</Text>
        ) : status === 'unavailable' ? (
          <Text style={styles.text}>Le profil public n’est pas encore disponible. Il arrive bientôt.</Text>
        ) : (
          <Text style={styles.text}>Touche un bloc : violet, les autres le voient. Toi, tu vois tout.</Text>
        )}
        {!!error && error !== 'unavailable' && (
          <Text style={styles.error}>
            {error === 'pseudo_taken'
              ? 'Ce nom est déjà pris par un autre sportif. Change-le avec « Changer mon nom ».'
              : `Pas enregistré (${error}). Vérifie ta connexion puis touche un bloc pour réessayer.`}
          </Text>
        )}
        <View style={styles.row}>
          {status === 'signedOut' ? (
            <Button variant="glass" size="sm" label="Se connecter" haptic={haptic.medium} onPress={onLogin} />
          ) : (
            <Button variant="glass" size="sm" label="Changer mon nom" haptic={haptic.light} onPress={onChangeName} />
          )}
          {anyOn && <Button variant="ghost" size="sm" label="Tout cacher" haptic={haptic.light} onPress={onHideAll} />}
          <PressTap
            onPress={() => {
              haptic.medium();
              onDone?.();
            }}
            containerStyle={styles.done}
            style={styles.doneFill}
            accessibilityRole="button"
            accessibilityLabel="Terminé"
          >
            <Text style={styles.doneText}>Terminé</Text>
          </PressTap>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingBottom: 10 },
  card: {
    gap: 8,
    padding: 14,
    borderRadius: 22,
    backgroundColor: '#121214',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  tag: { fontFamily: fonts.monoBold, fontSize: 10, letterSpacing: 3, color: '#B7A3FF' },
  text: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.75)' },
  error: { fontFamily: fonts.sansMedium, fontSize: 12, color: '#FF7A7A' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  done: { marginLeft: 'auto' },
  // Aplat violet plein, coins presque carrés, sans aucun voile autour.
  doneFill: {
    height: 36,
    paddingHorizontal: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SHARE_VIOLET,
  },
  doneText: { fontFamily: fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
});
