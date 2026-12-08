import { StyleSheet, Text, View } from 'react-native';

import Button from '../common/Button';
import PressTap from '../common/PressTap';
import { SHARE_VIOLET } from './ShareBlock';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';

/**
 * Bandeau du mode partage (le crayon du Profil) : explique le principe, permet de changer son nom,
 * de tout cacher et de terminer. `status` vient de usePublicProfile (signedOut | loading | off | on |
 * unavailable).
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
    <View style={styles.card}>
      <Text style={styles.tag}>— CE QUE LES AUTRES VOIENT —</Text>
      {status === 'signedOut' ? (
        <>
          <Text style={styles.text}>Connecte-toi pour partager ton profil avec les autres sportifs.</Text>
          <Button variant="solid" size="sm" label="Se connecter" haptic={haptic.medium} onPress={onLogin} />
        </>
      ) : status === 'unavailable' ? (
        <Text style={styles.text}>Le profil public n’est pas encore disponible. Il arrive bientôt.</Text>
      ) : (
        <Text style={styles.text}>
          Touche un bloc : en violet, les autres le voient ; sinon il reste pour toi. Toi, tu vois toujours
          tout. Sans bloc violet, seul ton pseudo se voit.
        </Text>
      )}
      {!!error && error !== 'unavailable' && (
        <Text style={styles.error}>Impossible d’enregistrer pour le moment. Vérifie ta connexion.</Text>
      )}
      <View style={styles.row}>
        <Button variant="glass" size="sm" label="Changer mon nom" haptic={haptic.light} onPress={onChangeName} />
        {anyOn && <Button variant="ghost" size="sm" label="Tout cacher" haptic={haptic.light} onPress={onHideAll} />}
        <PressTap onPress={() => { haptic.medium(); onDone?.(); }} containerStyle={styles.done} style={styles.doneFill} accessibilityRole="button" accessibilityLabel="Terminé">
          <Text style={styles.doneText}>Terminé</Text>
        </PressTap>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 16,
    marginBottom: 16,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'transparent',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
  },
  tag: { fontFamily: fonts.monoBold, fontSize: 10, letterSpacing: 3, color: '#B7A3FF' },
  text: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.75)' },
  error: { fontFamily: fonts.sansMedium, fontSize: 12, color: '#FF7A7A' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  done: { marginLeft: 'auto' },
  // Aplat violet plein, coins presque carrés (demande du 08/12).
  doneFill: { height: 36, paddingHorizontal: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: SHARE_VIOLET },
  doneText: { fontFamily: fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
});
