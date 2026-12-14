import { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import { fonts } from '../../lib/fonts';
import { SOFT_FIELD } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { haptic } from '../../hooks/useHaptic';
import { DANGER } from '../../lib/buttonTokens';
import { charCount } from '../../lib/text';
import { validateBio, BIO_MAX } from '../../lib/profile';

/**
 * Feuille « Ta description » du Profil (demande du 08/12/2026) : une phrase libre sur soi,
 * 140 caractères au plus. Vider le champ retire la description.
 */
export default function BioSheet({ screenH, initialValue = '', onClose, onSubmit }) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState(null);
  const count = charCount(value.replace(/\s+/g, ' ').trim());

  const submit = async (close) => {
    const check = validateBio(value);
    if (!check.ok) {
      haptic.warning();
      setError(check.reason);
      return;
    }
    await onSubmit(check.value);
    haptic.medium();
    close();
  };

  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={95} keyboardAware>
      {({ close }) => (
        <View>
          <Text style={styles.title}>Ta description</Text>
          <Text style={styles.hint}>
            Une phrase sur toi : ton sport, ton rythme, ton objectif. Elle s’affiche sous ton nom.
          </Text>

          <TextInput
            value={value}
            onChangeText={(t) => {
              setValue(t);
              setError(null);
            }}
            placeholder="Ex. : Street workout le matin, course le dimanche."
            placeholderTextColor="rgba(255,255,255,0.30)"
            selectionColor="#FFFFFF"
            autoCapitalize="sentences"
            multiline
            blurOnSubmit
            returnKeyType="done"
            // Marge pour les emojis (2 unités UTF-16 chacun) : la vraie limite de 140
            // CARACTÈRES est vérifiée par validateBio.
            maxLength={BIO_MAX * 2}
            style={styles.input}
            onSubmitEditing={() => submit(close)}
          />
          <View style={styles.metaRow}>
            {error ? <Text style={styles.error}>{error}</Text> : <View />}
            <Text style={[styles.counter, count > BIO_MAX && styles.counterOver]}>{`${count} / ${BIO_MAX}`}</Text>
          </View>

          <Button variant="solid" fullWidth label="Enregistrer" onPress={() => submit(close)} style={styles.cta} />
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
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.xs,
    marginBottom: SPACE.lg,
  },
  input: {
    minHeight: 92,
    textAlignVertical: 'top',
    ...SOFT_FIELD,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
    fontFamily: fonts.sansSemibold,
    fontSize: 15,
    lineHeight: 21,
    color: '#FFFFFF',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACE.sm,
    gap: SPACE.md,
  },
  error: {
    flex: 1,
    fontFamily: fonts.sansSemibold,
    fontSize: 12.5,
    color: DANGER,
  },
  counter: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    color: 'rgba(255,255,255,0.5)',
  },
  counterOver: { color: DANGER },
  cta: {
    marginTop: SPACE.xl,
  },
});
