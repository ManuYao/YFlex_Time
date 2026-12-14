import { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import { fonts } from '../../lib/fonts';
import { SOFT_FIELD } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { haptic } from '../../hooks/useHaptic';
import { DANGER } from '../../lib/buttonTokens';
import { validateHandle, stripAt, HANDLE_COOLDOWN_DAYS, HANDLE_MAX } from '../../lib/handleShape';

/**
 * Feuille « Ton identifiant » : le @identifiant qui sert à te retrouver (« @Yming »). On peut le
 * changer tous les 16 jours (la base fait respecter ce délai). `daysLeft` > 0 : le champ est fermé et
 * la feuille dit dans combien de jours on pourra le changer. `onSubmit(valeur)` peut rendre
 * { ok: false, reason } (texte à afficher) : la feuille reste alors ouverte.
 */
export default function HandleSheet({ screenH, current = '', suggestion = '', daysLeft = 0, onClose, onSubmit }) {
  const [value, setValue] = useState(current || suggestion);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const locked = daysLeft > 0;

  const submit = async (close) => {
    if (busy || locked) return;
    const check = validateHandle(value);
    if (!check.ok) {
      haptic.warning();
      setError(check.reason);
      return;
    }
    if (current && check.value === current) {
      close();
      return;
    }
    setBusy(true);
    const res = await onSubmit(check.value);
    setBusy(false);
    if (res && res.ok === false) {
      haptic.error();
      setError(res.reason);
      return;
    }
    haptic.medium();
    close();
  };

  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={95} keyboardAware>
      {({ close }) => (
        <View>
          <Text style={styles.title}>Ton identifiant</Text>
          <Text style={styles.hint}>
            {locked
              ? `Tu pourras le changer dans ${daysLeft} jour${daysLeft > 1 ? 's' : ''}.`
              : current
                ? `C’est ce que les autres tapent pour te retrouver. Tu pourras le changer ensuite tous les ${HANDLE_COOLDOWN_DAYS} jours.`
                : `C’est ce que les autres tapent pour te retrouver, comme @Yming. Tu pourras ensuite le changer tous les ${HANDLE_COOLDOWN_DAYS} jours.`}
          </Text>

          <View style={[styles.field, locked && styles.fieldLocked]}>
            <Text style={styles.at}>@</Text>
            <TextInput
              value={value}
              onChangeText={(t) => {
                setValue(stripAt(t));
                setError(null);
              }}
              editable={!locked}
              placeholder="Yming"
              placeholderTextColor="rgba(255,255,255,0.30)"
              selectionColor="#FFFFFF"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={HANDLE_MAX}
              style={styles.input}
              returnKeyType="done"
              onSubmitEditing={() => submit(close)}
              accessibilityLabel="Ton identifiant"
            />
          </View>
          <Text style={styles.rule}>3 à 20 caractères : lettres sans accent, chiffres et _.</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}

          {!locked && (
            <Button
              variant="solid"
              fullWidth
              label={current ? 'Changer mon identifiant' : 'Choisir mon identifiant'}
              onPress={() => submit(close)}
              style={styles.cta}
            />
          )}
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
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.xs,
    marginBottom: SPACE.lg,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    ...SOFT_FIELD,
    paddingHorizontal: SPACE.lg,
  },
  fieldLocked: { opacity: 0.5 },
  at: { fontFamily: fonts.sansBold, fontSize: 15, color: 'rgba(255,255,255,0.55)', marginRight: 2 },
  input: { flex: 1, paddingVertical: SPACE.lg, fontFamily: fonts.sansSemibold, fontSize: 15, color: '#FFFFFF' },
  rule: { fontFamily: fonts.sansMedium, fontSize: 11.5, color: 'rgba(255,255,255,0.40)', marginTop: SPACE.sm },
  error: { fontFamily: fonts.sansSemibold, fontSize: 12.5, color: DANGER, marginTop: SPACE.sm },
  cta: { marginTop: SPACE.xl },
});
