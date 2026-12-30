import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import BodyGenderChoice, { BODY_CHOICE_LABEL_H, bodyChoiceHeight } from '../common/BodyGenderChoice';
import {
  BODY_GENDER_CHANGE_HINT,
  BODY_GENDER_EXPLAIN,
  BODY_GENDER_QUESTION,
} from '../../lib/bodyGenderShape';
import { fonts } from '../../lib/fonts';

const GAP = 8;
const BODY_MAX = 376;

/**
 * Page « Femme ou homme ? » de l'onboarding. La taille des corps suit la place laissée par le titre
 * et la phrase du bas (petits téléphones, fenêtres réduites).
 */
export default function OnboardingGender({ width, value, onPick }) {
  const [area, setArea] = useState(0);
  const height = bodyChoiceHeight(width - 32, GAP, Math.min(BODY_MAX, area - BODY_CHOICE_LABEL_H - 16));

  return (
    <View style={[styles.slide, { width }]}>
      <Text style={styles.title}>{BODY_GENDER_QUESTION}</Text>
      <Text style={styles.lead}>{BODY_GENDER_EXPLAIN}</Text>
      <View style={styles.area} onLayout={(e) => setArea(e.nativeEvent.layout.height)}>
        {height > 0 ? (
          <BodyGenderChoice value={value} onPick={onPick} height={height} gap={GAP} stroke="#16161C" />
        ) : null}
      </View>
      <Text style={styles.hint}>{BODY_GENDER_CHANGE_HINT}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  slide: { paddingTop: 8 },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 30,
    letterSpacing: -0.8,
    color: '#FFFFFF',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  lead: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
    paddingHorizontal: 24,
    marginTop: 8,
  },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.62)',
    textAlign: 'center',
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
});
