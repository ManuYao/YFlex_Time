import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import { DANGER } from '../../lib/buttonTokens';
import { fonts } from '../../lib/fonts';
import { MAX_MAX_KG, MIN_MAX_KG, formatMaxLoad, parseMaxLoad } from '../../lib/maxLoadShape';
import { SOFT_FIELD } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { haptic } from '../../hooks/useHaptic';

/**
 * Feuille « Ta charge maximale » : un seul champ, en kilos. Ouverte depuis le Profil et depuis la
 * première ouverture (en touchant le grand chiffre).
 *
 * - initial : charge actuelle, ou `null`
 * - onSubmit(kg) : `null` = effacer
 */
export default function MaxLoadSheet({ screenH, initial = null, onSubmit, onClose }) {
  const [value, setValue] = useState(initial == null ? '' : formatMaxLoad(initial));
  const [error, setError] = useState(false);

  const submit = (close) => {
    const kg = parseMaxLoad(value);
    if (kg == null) {
      haptic.warning();
      setError(true);
      return;
    }
    onSubmit(kg);
    haptic.success();
    close();
  };

  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={95} keyboardAware>
      {({ close }) => (
        <View>
          <Text style={styles.title}>Ta charge maximale</Text>
          <Text style={styles.hint}>Le plus lourd que tu as déjà soulevé.</Text>

          <View style={styles.inputRow}>
            <TextInput
              value={value}
              onChangeText={(t) => {
                setValue(t);
                setError(false);
              }}
              placeholder="0"
              placeholderTextColor="rgba(255,255,255,0.25)"
              selectionColor="#FFFFFF"
              keyboardType="decimal-pad"
              maxLength={5}
              autoFocus
              selectTextOnFocus
              style={styles.input}
              returnKeyType="done"
              onSubmitEditing={() => submit(close)}
              accessibilityLabel="Charge maximale en kilos"
            />
            <Text style={styles.unit}>kg</Text>
          </View>

          {error ? (
            <Text style={styles.error}>{`Entre une charge entre ${MIN_MAX_KG} et ${MAX_MAX_KG} kg.`}</Text>
          ) : null}

          <Button variant="solid" fullWidth label="Enregistrer" onPress={() => submit(close)} style={styles.cta} />
          {initial != null ? (
            <Button
              variant="ghost"
              size="md"
              tone="light"
              fullWidth
              label="Effacer"
              onPress={() => {
                onSubmit(null);
                close();
              }}
              style={styles.erase}
            />
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.sansBold, fontSize: 17, color: '#FFFFFF' },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.60)',
    marginTop: SPACE.xs,
    marginBottom: SPACE.lg,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', ...SOFT_FIELD, paddingHorizontal: SPACE.lg },
  input: {
    flex: 1,
    paddingVertical: SPACE.md,
    fontFamily: fonts.display,
    fontSize: 38,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  unit: { marginLeft: SPACE.sm, fontFamily: fonts.sansBold, fontSize: 16, color: 'rgba(255,255,255,0.55)' },
  error: { fontFamily: fonts.sansSemibold, fontSize: 12.5, color: DANGER, marginTop: SPACE.sm },
  cta: { marginTop: SPACE.xl },
  erase: { marginTop: SPACE.xs },
});
