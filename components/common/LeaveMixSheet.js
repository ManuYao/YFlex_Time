import { View, Text, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import { fonts } from '../../lib/fonts';
import { SPACE } from '../../lib/spacing';
import { haptic } from '../../hooks/useHaptic';

const DANGER = '#FF5454';

/**
 * Question posée par « Retour » pendant un MIX bien entamé (app/running.js). Le MIX n'a pas de
 * bouton « Quitter » : c'est ici qu'on peut partir en gardant ce qui a été fait.
 *
 * Trois issues, dans le même ordre que UnsavedChangesSheet :
 *  - `onKeep`    : quitter et garder la séance (bilan + historique) ;
 *  - `onDiscard` : quitter sans rien enregistrer ;
 *  - fermer la feuille (bouton « Continuer » ou retour Android) : la séance continue.
 *
 * Une seule vibration par appui : les deux actions ne vibrent pas elles-mêmes.
 */
export default function LeaveMixSheet({
  screenH,
  onKeep,
  onDiscard,
  onClose,
  // La séance Maison pose la même question avec sa propre phrase (app/maison-seance.js).
  message = 'Tu as fait au moins 30 % de ta séance : tu peux la garder dans ton historique.',
}) {
  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={130}>
      {({ close }) => (
        <View>
          <Text style={styles.title}>Quitter la séance ?</Text>
          <Text style={styles.body}>{message}</Text>

          <View style={styles.actions}>
            <Button
              variant="solid"
              label="Quitter et garder la séance"
              haptic={haptic.medium}
              onPress={() => {
                onKeep();
                close();
              }}
              fullWidth
            />
            <Button
              variant="ghost"
              size="md"
              label="Quitter sans garder"
              labelStyle={{ color: DANGER }}
              haptic={haptic.warning}
              onPress={() => {
                onDiscard();
                close();
              }}
              fullWidth
            />
            <Button
              variant="glass"
              size="md"
              label="Continuer la séance"
              haptic={haptic.light}
              onPress={close}
              fullWidth
            />
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    color: '#FFFFFF',
  },
  body: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.60)',
    marginTop: SPACE.md,
  },
  actions: {
    gap: SPACE.md,
    marginTop: SPACE.xl,
  },
});
