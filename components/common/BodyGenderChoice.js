import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import AppIcon from './AppIcon';
import BodyMap, { BODY_RATIO } from './BodyMap';
import PressTap from './PressTap';
import { haptic } from '../../hooks/useHaptic';
import { BODY_GROUP_IDS } from '../../lib/bodyMap';
import { BODY_GENDERS, BODY_GENDER_LABEL } from '../../lib/bodyGenderShape';
import { getCategory } from '../../lib/exercises';
import { fonts } from '../../lib/fonts';

// Le corps choisi s'allume dans les couleurs des groupes musculaires.
const LIT = Object.fromEntries(BODY_GROUP_IDS.map((id) => [id, getCategory(id).color]));

// Au repos, un peu plus clair que le corps des feuilles : ici c'est lui qu'on regarde.
const IDLE = '#4A4A5A';
const NEUTRAL = '#30303B';
const EDGE = '#565666';

// La place prise sous chaque corps par son nom (marge + pastille).
export const BODY_CHOICE_LABEL_H = 54;

/** Hauteur d'un corps pour que les deux tiennent côte à côte dans `width`. */
export const bodyChoiceHeight = (width, gap, max) =>
  Math.round(Math.min(max, ((width - gap) / 2) * BODY_RATIO));

/**
 * « Femme ou homme » : les deux corps côte à côte, on touche le sien. `value` = le choix en cours
 * (null = rien), `stroke` = la couleur du fond posé derrière (le trait entre les muscles).
 */
function BodyGenderChoice({ value, onPick, height, gap = 8, stroke }) {
  return (
    <View style={[styles.row, { gap }]}>
      {BODY_GENDERS.map((who) => {
        const on = value === who;
        return (
          <PressTap
            key={who}
            onPress={() => onPick(who)}
            onHapticIn={haptic.selection}
            selected={on}
            tapScale={0.98}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={BODY_GENDER_LABEL[who]}
            style={styles.item}
          >
            <Glow on={on} width={height / BODY_RATIO} height={height} />
            <Dim dimmed={!!value && !on}>
              <BodyMap
                gender={who}
                side="front"
                height={height}
                fills={on ? LIT : undefined}
                idle={IDLE}
                neutral={NEUTRAL}
                edge={EDGE}
                stroke={stroke}
              />
            </Dim>
            <View style={[styles.pill, on && styles.pillOn]}>
              <Text style={[styles.label, on && styles.labelOn]}>{BODY_GENDER_LABEL[who]}</Text>
              {on ? <AppIcon name="check" size={17} color="#0A0A0A" /> : null}
            </View>
          </PressTap>
        );
      })}
    </View>
  );
}

// L'autre corps s'efface en douceur quand on en choisit un.
function Dim({ dimmed, children }) {
  const opacity = useSharedValue(dimmed ? 0.42 : 1);
  useEffect(() => {
    opacity.value = withTiming(dimmed ? 0.42 : 1, { duration: 320 });
  }, [dimmed]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

// Lueur derrière le corps choisi : une ellipse qui finit à zéro avant les bords de sa boîte.
function Glow({ on, width, height }) {
  const opacity = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    opacity.value = withTiming(on ? 1 : 0, { duration: 320 });
  }, [on]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View pointerEvents="none" style={[styles.glow, { width, height }, style]}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="bodyGlow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={width / 2} cy={height / 2} rx={width / 2} ry={height / 2} fill="url(#bodyGlow)" />
      </Svg>
    </Animated.View>
  );
}

export default memo(BodyGenderChoice);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start' },
  item: { alignItems: 'center' },
  glow: { position: 'absolute', top: 0 },
  pill: {
    marginTop: 14,
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  pillOn: { backgroundColor: '#FFFFFF' },
  label: { fontFamily: fonts.sansExtraBold, fontSize: 17, color: '#FFFFFF' },
  labelOn: { color: '#0A0A0A' },
});
