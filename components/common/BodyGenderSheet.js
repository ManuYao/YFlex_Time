import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import BodyGenderChoice, { bodyChoiceHeight } from './BodyGenderChoice';
import { haptic } from '../../hooks/useHaptic';
import { chooseBodyGender } from '../../lib/bodyGender';
import {
  BODY_GENDER_CHANGE_HINT,
  BODY_GENDER_EXPLAIN,
  BODY_GENDER_LATER_HINT,
  BODY_GENDER_QUESTION,
} from '../../lib/bodyGenderShape';
import { PAIR_GAP } from '../../lib/buttonTokens';
import { fonts } from '../../lib/fonts';
import { SPACE } from '../../lib/spacing';

const GAP = 20;
const BODY_MAX = 292;

/**
 * La question « Femme ou homme ? » posée à l'ouverture (file de démarrage de app/home.js) aux
 * personnes qui n'ont pas encore choisi, au plus une fois par mois. `onClose` couvre tout chemin de
 * fermeture (voile, retour Android, boutons) : c'est là qu'on note que la question a été posée.
 */
export default function BodyGenderSheet({ screenH, onClose }) {
  const { width } = useWindowDimensions();
  const [pick, setPick] = useState(null);
  // Plafonné à la hauteur de l'écran : la feuille doit toujours tenir avec ses boutons.
  const height = bodyChoiceHeight(width - 40, GAP, Math.min(BODY_MAX, screenH * 0.36));

  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={130}>
      {({ close }) => (
        <View>
          <Text style={styles.title}>{BODY_GENDER_QUESTION}</Text>
          <Text style={styles.body}>{BODY_GENDER_EXPLAIN}</Text>
          <BodyGenderChoice value={pick} onPick={setPick} height={height} gap={GAP} stroke="#0A0A0A" />
          <Text style={styles.hint}>{pick ? BODY_GENDER_CHANGE_HINT : BODY_GENDER_LATER_HINT}</Text>
          <View style={styles.actions}>
            <Button variant="glass" label="Plus tard" haptic={haptic.light} onPress={close} />
            <Button
              variant="solid"
              label="Valider"
              disabled={!pick}
              haptic={haptic.medium}
              onPress={() => {
                chooseBodyGender(pick);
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
    fontFamily: fonts.sansExtraBold,
    fontSize: 26,
    letterSpacing: -0.6,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  body: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.70)',
    textAlign: 'center',
    marginTop: SPACE.sm,
    marginBottom: SPACE.xl,
  },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    // Deux lignes réservées : rien ne bouge quand la phrase change.
    minHeight: 36,
    color: 'rgba(255,255,255,0.62)',
    textAlign: 'center',
    marginTop: SPACE.lg,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: PAIR_GAP, marginTop: SPACE.lg },
  confirm: { flex: 1 },
});
