import { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import AppIcon from './AppIcon';
import PressTap from './PressTap';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { TAP_SCALE } from '../../lib/buttonTokens';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { MAX_MIX_NOTE, MIX_COLORS, cleanMixColor, cleanMixNote } from '../../lib/mixMeta';

// Une pastille de couleur : un rond à l'appui doux de l'app. Celle qui est choisie porte une coche et une lueur
// douce de sa couleur (plus de trait blanc de 2 px) ; une pastille déjà choisie ne revibre pas (règle du 08/12).
function Swatch({ color, selected, none = false, label, onPress }) {
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.selection}
      selected={selected}
      tapScale={TAP_SCALE.nav}
      accessibilityLabel={label}
      style={[
        styles.swatch,
        none ? styles.swatchNone : { backgroundColor: color },
        selected && { boxShadow: `0 8px 18px -6px ${none ? 'rgba(255,255,255,0.55)' : color}` },
      ]}
    >
      {selected ? (
        <AppIcon name="check" size={16} color={none ? '#FFFFFF' : '#0A0A0A'} />
      ) : none ? (
        <AppIcon name="close" size={14} color="rgba(255,255,255,0.55)" />
      ) : null}
    </PressTap>
  );
}

/**
 * Feuille « Couleur et note » d'un MIX (Constructeur : maintien de 1,5 s sur
 * « Enregistrer », ou touche sur la pastille de couleur). Une teinte de la
 * palette (la petite barre des cartes de « Mes mix » et du partage) et une note
 * courte. Rien n'est écrit tant qu'on ne touche pas un des deux boutons du bas :
 * ils reçoivent `{ color, note }` et enregistrent comme leur nom l'indique.
 *
 * `primary` / `secondary` : { label, onPress(meta) } — l'action principale et
 * l'autre façon d'enregistrer (voir app/mix-builder.js).
 */
export default function MixMetaSheet({ screenH, color = null, note = '', primary, secondary, onClose }) {
  const [pickedColor, setPickedColor] = useState(cleanMixColor(color));
  const [text, setText] = useState(cleanMixNote(note));
  const [busy, setBusy] = useState(false);

  const run = async (action, close) => {
    if (busy || !action) return;
    setBusy(true);
    await action.onPress({ color: pickedColor || undefined, note: cleanMixNote(text) });
    setBusy(false);
    close();
  };

  return (
    <BottomSheet screenH={screenH} onClose={onClose} zIndex={95} keyboardAware>
      {({ close }) => (
        <View>
          <Text style={styles.title}>Couleur et note</Text>
          <Text style={styles.hint}>Pour retrouver ce mix d’un coup d’œil.</Text>

          <Text style={styles.label}>COULEUR</Text>
          <View style={styles.swatches}>
            <Swatch none label="Aucune couleur" selected={!pickedColor} onPress={() => setPickedColor(null)} />
            {MIX_COLORS.map((c) => (
              <Swatch
                key={c.color}
                color={c.color}
                label={c.label}
                selected={pickedColor === c.color}
                onPress={() => setPickedColor(c.color)}
              />
            ))}
          </View>

          <View style={styles.noteHead}>
            <Text style={styles.label}>NOTE</Text>
            <Text style={styles.counter}>{`${text.length}/${MAX_MIX_NOTE}`}</Text>
          </View>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Ex. Jambes · jeudi · version salle"
            placeholderTextColor="rgba(255,255,255,0.30)"
            selectionColor="#FFFFFF"
            maxLength={MAX_MIX_NOTE}
            multiline
            style={styles.input}
            accessibilityLabel="Note du mix"
          />

          {primary ? (
            <Button
              variant="solid"
              fullWidth
              label={primary.label}
              onPress={() => run(primary, close)}
              style={styles.cta}
            />
          ) : null}
          {secondary ? (
            <Button
              variant="ghost"
              size="md"
              label={secondary.label}
              haptic={haptic.light}
              onPress={() => run(secondary, close)}
              style={styles.second}
            />
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}

const SWATCH = 38;

const styles = StyleSheet.create({
  title: { fontFamily: fonts.sansBold, fontSize: 17, color: '#FFFFFF' },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.sm,
    marginBottom: SPACE.xl,
  },
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.4,
    color: 'rgba(255,255,255,0.55)',
  },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.lg, marginTop: SPACE.lg, marginBottom: SPACE.xxl },
  swatch: {
    width: SWATCH,
    height: SWATCH,
    borderRadius: SWATCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // « Aucune couleur » : un rond de verre, sans contour.
  swatchNone: {
    backgroundColor: 'rgba(255,255,255,0.10)',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  noteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { fontFamily: fonts.monoRegular, fontSize: 10, color: 'rgba(255,255,255,0.40)' },
  // Champ de note : fond doux sans contour (même champ que « Nouveau mix » et la note d'un bloc).
  input: {
    marginTop: SPACE.md,
    minHeight: 96,
    textAlignVertical: 'top',
    backgroundColor: 'rgba(255,255,255,0.07)',
    boxShadow: SURFACE_HIGHLIGHT,
    borderRadius: 16,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.lg,
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  cta: { marginTop: SPACE.xl },
  second: { marginTop: SPACE.sm },
});
