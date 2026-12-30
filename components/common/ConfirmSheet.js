import { View, Text, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import { fonts } from '../../lib/fonts';
import { PAIR_GAP } from '../../lib/buttonTokens';
import { haptic } from '../../hooks/useHaptic';
import { SPACE } from '../../lib/spacing';

/**
 * Confirmation destructive, dans la charte de l'app — remplace `Alert.alert`
 * (popup système, hors design system : police par défaut, fond clair,
 * boutons génériques, rien à voir avec le reste de l'app). Même coquille
 * que les autres feuilles (`BottomSheet`), zIndex au-dessus de toutes les
 * autres pour pouvoir s'ouvrir par-dessus une feuille déjà affichée
 * (ex : suppression d'un exercice depuis la bibliothèque).
 */
export default function ConfirmSheet({
  screenH,
  title,
  body,
  confirmLabel = 'Supprimer',
  cancelLabel = 'Annuler',
  destructive = true,
  onConfirm,
  onClose,
  // Facultatif : ouverte depuis une autre feuille, le retour (et « Annuler ») y ramène.
  onReturn,
}) {
  return (
    <BottomSheet
      screenH={screenH}
      onClose={onClose}
      onBack={
        onReturn
          ? () => {
              onReturn();
              return false;
            }
          : undefined
      }
      zIndex={130}
    >
      {({ close }) => (
        <View>
          <Text style={styles.title}>{title}</Text>
          {!!body && <Text style={styles.body}>{body}</Text>}

          {/* Système de boutons (lib/buttonTokens.js) : « Annuler » en verre à
              la largeur de son texte, la confirmation prend le reste. */}
          <View style={styles.actions}>
            <Button
              variant="glass"
              label={cancelLabel}
              haptic={haptic.light}
              onPress={() => {
                onReturn?.();
                close();
              }}
            />
            <Button
              variant={destructive ? 'danger' : 'solid'}
              label={confirmLabel}
              // Une seule vibration, au toucher (règle onHapticIn). L'alerte est réservée aux actions
              // destructives : « Autoriser » ou « Cramer et lancer » ne vibrent pas comme une suppression.
              haptic={destructive ? haptic.warning : haptic.medium}
              onPress={() => {
                onConfirm();
                close();
              }}
              style={styles.confirm}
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
    color: 'rgba(255,255,255,0.55)',
    marginTop: SPACE.md,
  },

  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PAIR_GAP,
    marginTop: SPACE.xl,
  },
  confirm: {
    flex: 1,
  },
});
