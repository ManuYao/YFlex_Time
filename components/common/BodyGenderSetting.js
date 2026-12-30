import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import BodyMap, { BODY_RATIO } from './BodyMap';
import PressTap from './PressTap';
import useBodyGender from '../../hooks/useBodyGender';
import { haptic } from '../../hooks/useHaptic';
import { chooseBodyGender } from '../../lib/bodyGender';
import { BODY_GROUP_IDS } from '../../lib/bodyMap';
import { BODY_GENDERS, BODY_GENDER_LABEL } from '../../lib/bodyGenderShape';
import { getCategory } from '../../lib/exercises';
import { fonts } from '../../lib/fonts';

const LIT = Object.fromEntries(BODY_GROUP_IDS.map((id) => [id, getCategory(id).color]));
const GAP = 20;

/**
 * Le réglage « Femme ou homme » dans une carte (Paramètres et Profil) : le corps actuel, devant et
 * derrière, puis les deux pastilles. Le changement se voit tout de suite partout.
 */
export default function BodyGenderSetting({ maxHeight = 280, stroke }) {
  const gender = useBodyGender();
  const { width } = useWindowDimensions();
  // Les deux vues tiennent côte à côte dans la carte (environ 84 points de marges autour d'elle).
  const height = Math.round(Math.min(maxHeight, ((width - 84 - GAP) / 2) * BODY_RATIO));

  return (
    <View>
      <View style={styles.bodies}>
        {['front', 'back'].map((side) => (
          <BodyMap
            key={side}
            side={side}
            height={height}
            fills={LIT}
            neutral="#2A2A34"
            edge="#4C4C5A"
            stroke={stroke}
          />
        ))}
      </View>
      <View style={styles.pills} accessibilityRole="radiogroup">
        {BODY_GENDERS.map((who) => {
          const on = gender === who;
          return (
            <PressTap
              key={who}
              // Toucher la pastille déjà allumée enregistre aussi le choix (homme par défaut).
              onPress={() => chooseBodyGender(who)}
              onHapticIn={haptic.selection}
              selected={on}
              containerStyle={styles.pillWrap}
              style={[styles.pill, on && styles.pillOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={BODY_GENDER_LABEL[who]}
            >
              <Text style={[styles.label, on && styles.labelOn]}>{BODY_GENDER_LABEL[who]}</Text>
            </PressTap>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bodies: { flexDirection: 'row', justifyContent: 'center', gap: GAP },
  pills: { flexDirection: 'row', gap: 6, marginTop: 20 },
  pillWrap: { flex: 1 },
  pill: {
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  pillOn: { backgroundColor: '#FFFFFF' },
  label: { fontFamily: fonts.sansExtraBold, fontSize: 15, color: 'rgba(255,255,255,0.85)' },
  labelOn: { color: '#0A0A0A' },
});
