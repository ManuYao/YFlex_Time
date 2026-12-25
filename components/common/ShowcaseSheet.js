import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import PressTap from './PressTap';
import AppIcon from './AppIcon';
import { SHOWCASE_MAX } from '../../lib/publicProfileShape';
import { fonts } from '../../lib/fonts';
import { SURFACE_HIGHLIGHT, SURFACE_RADIUS, SURFACE_SELECTED } from '../../lib/softSurface';
import { haptic } from '../../hooks/useHaptic';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import SoftScrollView from './SoftScroll';

/**
 * Choisir jusqu'à 3 trophées à mettre en vitrine sur son profil public.
 * `choices` : [{ id, name }] (trophées déjà gagnés), `selected` : ids choisis.
 * `onSave(ids)` reçoit la nouvelle liste ; la feuille se ferme ensuite.
 */
export default function ShowcaseSheet({ screenH, choices, selected, onSave, onClose }) {
  const [picked, setPicked] = useState(() => selected.filter((id) => choices.some((c) => c.id === id)));

  const toggle = (id) => {
    haptic.light();
    setPicked((current) => {
      if (current.includes(id)) return current.filter((x) => x !== id);
      if (current.length >= SHOWCASE_MAX) return current;
      return [...current, id];
    });
  };

  return (
    <BottomSheet screenH={screenH} onClose={onClose}>
      {({ close }) => (
        <View>
          <Text style={styles.title}>Ta vitrine</Text>
          <Text style={styles.hint}>
            {choices.length > 0
              ? `Choisis jusqu'à ${SHOWCASE_MAX} trophées à montrer sur ton profil (${picked.length}/${SHOWCASE_MAX}).`
              : "Tu n'as pas encore de trophée à montrer. Ils arrivent avec tes chronos."}
          </Text>

          <SoftScrollView fadingEdgeLength={SOFT_EDGE_SHEET} style={styles.list} showsVerticalScrollIndicator={false}>
            {choices.map((choice) => {
              const on = picked.includes(choice.id);
              const full = !on && picked.length >= SHOWCASE_MAX;
              return (
                <PressTap
                  key={choice.id}
                  onPress={() => toggle(choice.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${choice.name}, ${on ? 'dans la vitrine' : 'pas dans la vitrine'}`}
                  style={[styles.row, on && styles.rowOn, full && styles.rowFull]}
                >
                  <Text style={styles.name} numberOfLines={1}>{choice.name}</Text>
                  {on && <AppIcon name="check" size={18} color="#FFFFFF" />}
                </PressTap>
              );
            })}
          </SoftScrollView>

          <Button
            variant="solid"
            label="Enregistrer"
            haptic={haptic.medium}
            fullWidth
            style={styles.save}
            onPress={() => {
              onSave(picked);
              close();
            }}
          />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.sansExtraBold, fontSize: 20, color: '#FFFFFF', marginBottom: 6 },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.65)',
    marginBottom: 14,
  },
  list: { maxHeight: 320 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: SURFACE_RADIUS.tile,
    backgroundColor: 'rgba(255,255,255,0.055)',
    marginBottom: 8,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  rowOn: { boxShadow: SURFACE_SELECTED, backgroundColor: 'rgba(255,255,255,0.10)' },
  rowFull: { opacity: 0.4 },
  name: { flex: 1, fontFamily: fonts.sansBold, fontSize: 15, color: '#FFFFFF' },
  save: { marginTop: 8 },
});
