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
 *
 * Discrète (10/12/2026 : « elle cache la visibilité ») : une seule rangée de boutons compacts. La phrase
 * d'explication ne s'affiche que tant que rien n'est montré (premier usage) ; les messages d'erreur ou de
 * connexion restent, car ils disent pourquoi rien ne se passe.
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
        {status === 'signedOut' ? (
          <Text style={styles.text}>Connecte-toi pour partager ton profil avec les autres sportifs.</Text>
        ) : status === 'unavailable' ? (
          <Text style={styles.text}>Le profil public n’est pas encore disponible. Il arrive bientôt.</Text>
        ) : (
          !anyOn && <Text style={styles.text}>Touche un bloc : violet, les autres le voient. Toi, tu vois tout.</Text>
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
            <Button variant="glass" size="sm" label="Mon nom" haptic={haptic.light} onPress={onChangeName} accessibilityLabel="Changer mon nom" />
          )}
          {anyOn && <Button variant="ghost" size="sm" label="Tout cacher" haptic={haptic.light} onPress={onHideAll} />}
          <PressTap
            onHapticIn={haptic.medium}
            onPress={() => {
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
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 22,
    // Barre posée PAR-DESSUS le contenu qui défile : elle reste opaque (une surface translucide
    // laisserait voir le contenu derrière).
    backgroundColor: '#121214',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  text: { paddingHorizontal: 4, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.7)' },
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
