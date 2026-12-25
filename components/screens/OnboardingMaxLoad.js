import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import PressTap from '../common/PressTap';
import { haptic } from '../../hooks/useHaptic';
import { useHoldRepeat } from '../../hooks/useHoldRepeat';
import { fonts } from '../../lib/fonts';
import { HOLD_PROFILES } from '../../lib/holdRepeatShape';
import { formatMaxLoad } from '../../lib/maxLoadShape';
import { scaled, useUiScale } from '../../lib/responsive';
import { SOFT_EDGE } from '../../lib/softEdge';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import SoftScrollView from '../common/SoftScroll';

const VALUE_SIZE = 128;

/**
 * Étape « Ta charge maximale » de l'onboarding (maquette du 22/12/2026) : UN chiffre, sans exercice ni
 * répétitions. Facultative : « PASSER » ou « Suivant » sans rien toucher = rien n'est noté.
 * Le chiffre est seul sur sa ligne et « kg » dessous : tout reste pile au centre, quel que soit le nombre.
 *
 * - kg : charge en cours, ou `null` (0 en gris)
 * - onStep(dir) : un cran ; rend `false` à la butée (le maintien du doigt s'arrête)
 * - onType() : toucher le chiffre pour l'écrire au clavier
 */
export default function OnboardingMaxLoad({ width, kg, onStep, onType }) {
  const ui = useUiScale();
  const less = useCallback(() => onStep(-1), [onStep]);
  const more = useCallback(() => onStep(1), [onStep]);
  const minus = useHoldRepeat(less, HOLD_PROFILES.weight);
  const plus = useHoldRepeat(more, HOLD_PROFILES.weight);
  const size = scaled(VALUE_SIZE, ui);
  const empty = kg == null;

  return (
    <View style={{ width }}>
      <SoftScrollView
        fadingEdgeLength={SOFT_EDGE}
        style={styles.scroll}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <Text style={styles.title}>Ta charge maximale</Text>
        <Text style={styles.lead}>Le plus lourd que tu as déjà soulevé.</Text>

        <View style={styles.center}>
          <PressTap
            tapScale={0.97}
            onHapticIn={haptic.selection}
            onPress={onType}
            accessibilityLabel={empty ? 'Écrire ta charge maximale' : `${formatMaxLoad(kg)} kilos, toucher pour écrire`}
            style={styles.valueTap}
          >
            <Text
              style={[styles.value, { fontSize: size, lineHeight: Math.round(size * 1.2) }, empty && styles.valueEmpty]}
              numberOfLines={1}
            >
              {empty ? '0' : formatMaxLoad(kg)}
            </Text>
            <Text style={[styles.unit, { marginTop: -Math.round(size * 0.08) }]}>kg</Text>
          </PressTap>

          <View style={styles.steps}>
            <PressTap
              quietRepeat={false}
              tapScale={0.92}
              onHapticIn={haptic.selection}
              onPressStart={minus.start}
              onPressEnd={minus.stop}
              accessibilityLabel="Un kilo de moins"
              style={styles.step}
            >
              <Text style={styles.stepGlyph}>−</Text>
            </PressTap>
            <PressTap
              quietRepeat={false}
              tapScale={0.92}
              onHapticIn={haptic.selection}
              onPressStart={plus.start}
              onPressEnd={plus.stop}
              accessibilityLabel="Un kilo de plus"
              style={styles.step}
            >
              <Text style={styles.stepGlyph}>+</Text>
            </PressTap>
          </View>
        </View>
      </SoftScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 30,
    letterSpacing: -0.8,
    color: '#FFFFFF',
    textAlign: 'center',
    marginTop: 8,
  },
  lead: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.70)',
    textAlign: 'center',
    marginTop: 6,
  },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  valueTap: { alignItems: 'center', paddingHorizontal: 24 },
  value: { fontFamily: fonts.display, color: '#FFFFFF', includeFontPadding: false, textAlign: 'center' },
  valueEmpty: { color: 'rgba(255,255,255,0.45)' },
  unit: { fontFamily: fonts.sansBold, fontSize: 20, color: 'rgba(255,255,255,0.70)', textAlign: 'center' },
  steps: { flexDirection: 'row', gap: 20, marginTop: 28 },
  step: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  stepGlyph: { fontFamily: fonts.sansBold, fontSize: 26, lineHeight: 32, color: '#FFFFFF', includeFontPadding: false },
});
