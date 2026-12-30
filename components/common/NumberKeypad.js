import { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';

import { fonts } from '../../lib/fonts';
import { SOFT_FIELD } from '../../lib/softSurface';

// 70 → « 1 min 10 s », 120 → « 2 min », 45 → « 45 s ».
const fmtSeconds = (n) => {
  const m = Math.floor(n / 60);
  const s = n % 60;
  if (m === 0) return `${s} s`;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
};

/**
 * Saisie d'un nombre entier au clavier numérique du système, à la place de la
 * roue : secondes (travail, repos, intervalle) ou nombre de tours. Même idée que
 * DurationKeypad (durée AMRAP), pour les réglages qui n'ont qu'une seule case.
 *
 * `onChange(value, valid)` est appelé à chaque frappe ; l'appelant ne retient que
 * les valeurs valides (une saisie en cours comme « 4 » avant « 45 » ne doit
 * jamais écraser le réglage). Le composant garde son propre texte : taper ne
 * refait pas la feuille qui le porte.
 */
export default function NumberKeypad({
  value = 0,
  min = 1,
  max = 99,
  unit = '',
  color = '#FFFFFF',
  compact = false,
  onChange,
  // Facultatif : la touche « OK » du clavier enregistre directement.
  onSubmit,
  autoFocus = true,
}) {
  const maxDigits = String(max).length;
  const [text, setText] = useState(String(value));
  const [valid, setValid] = useState(true);
  // Une durée se tape en secondes, dans une seule case ; la conversion s'écrit dessous.
  const isTime = unit === 's';
  const seconds = parseInt(text || '0', 10) || 0;

  const limitText = isTime ? `de ${fmtSeconds(min)} à ${fmtSeconds(max)}` : `Entre ${min} et ${max}`;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <TextInput
          value={text}
          onChangeText={(t) => {
            const v = t.replace(/\D/g, '').slice(0, maxDigits);
            setText(v);
            const n = parseInt(v || '0', 10) || 0;
            const ok = n >= min && n <= max;
            setValid(ok);
            onChange?.(n, ok);
          }}
          keyboardType="number-pad"
          maxLength={maxDigits}
          autoFocus={autoFocus}
          selectTextOnFocus
          selectionColor={color}
          style={[styles.input, compact && styles.inputCompact, !valid && styles.inputInvalid]}
          accessibilityLabel={isTime ? 'Secondes' : 'Nombre'}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (valid) onSubmit?.();
          }}
        />
        {isTime && <Text style={[styles.unit, compact && styles.unitCompact]}>s</Text>}
      </View>
      {isTime && (
        <Text style={[styles.equals, compact && styles.equalsCompact]}>
          {`${seconds} s = ${fmtSeconds(seconds)}`/* durée-ok : on montre exprès les secondes tapées */}
        </Text>
      )}
      <Text style={[styles.limit, compact && styles.limitCompact, !valid && styles.limitInvalid]}>
        {limitText}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 },
  input: {
    minWidth: 96,
    textAlign: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 16,
    // Verre doux (SOFT_FIELD) : plus de contour clair ; le bord reste en place, transparent, pour le rouge d'une saisie hors bornes.
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: SOFT_FIELD.backgroundColor,
    boxShadow: SOFT_FIELD.boxShadow,
    fontFamily: fonts.display,
    fontSize: 52,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  // Trois colonnes côte à côte dans le constructeur MIX (≈ 120 dp chacune) : la case doit tenir dans la colonne.
  inputCompact: { minWidth: 40, fontSize: 28, paddingHorizontal: 4, borderRadius: 12 },
  inputInvalid: { borderColor: '#FF5454' },
  equals: {
    marginTop: 12,
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: 'rgba(255,255,255,0.80)',
  },
  equalsCompact: { marginTop: 8, fontSize: 11, textAlign: 'center' },
  unit: { fontFamily: fonts.sansBold, fontSize: 15, color: 'rgba(255,255,255,0.60)', marginRight: 4 },
  unitCompact: { fontSize: 12, marginRight: 0 },
  limit: {
    marginTop: 8,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
  },
  limitCompact: { marginTop: 8, fontSize: 10, textAlign: 'center' },
  limitInvalid: { color: '#FF5454' },
});
