import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import AppIcon from './AppIcon';
import DotsLoader from './DotsLoader';
import PressTap from './PressTap';
import { SoftFill } from './SoftSurface';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';
import { MOTION } from '../../lib/motionRules';
import { BUTTON_HEIGHT, TAP_SCALE } from '../../lib/buttonTokens';
import { SURFACE_HIGHLIGHT, tint } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';

/**
 * Chip — LA puce de l'app (filtre, choix, étiquette à toucher), en « verre doux » (lot 3 du plan
 * composants/effets, 09/12/2026) : une capsule translucide sans bordure dure, un reflet d'un pixel
 * en haut ; choisie, elle prend la teinte (même pastille que `Segmented`) et son texte devient blanc.
 *
 * Les 5 états :
 *  - normal   : fond calme (niveau 2), texte à 72 %
 *  - appui    : enfoncement (PressTap, `TAP_SCALE.sm`)
 *  - choisi   : pastille teintée en fondu (260 ms, opacité seulement ; lib/motionRules.js), texte blanc ; une puce DÉJÀ
 *               choisie ne revibre pas (`selected` de PressTap : règle du 08/12)
 *  - désactivé: 40 % d'opacité, aucun appui
 *  - chargement: trois points à la place du texte (la taille de la puce ne bouge pas)
 *
 * Props : label, icon (nom AppIcon), selected, color (teinte ; blanc translucide sinon), onPress,
 * disabled, loading, haptic (défaut : tick de sélection ; `false` = aucune), size 'md' (36) | 'sm' (32),
 * accessibilityLabel, style (placement).
 *
 * Seul l'opacité s'anime (jamais de boucle) ; « Réduire les animations » = changement immédiat.
 * Ne remplace pas `ChipRow` (rangée qui défile) : on met des `Chip` DANS un `ChipRow`.
 */
const HEIGHT = { md: BUTTON_HEIGHT.sm, sm: 32 };
const FONT = { md: 13, sm: 12 };

function Chip({
  label,
  icon,
  selected = false,
  color,
  onPress,
  disabled = false,
  loading = false,
  haptic: hapticKind = 'selection',
  size = 'md',
  accessibilityLabel,
  style,
}) {
  const reduced = useReducedMotion();
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(selected ? 1 : 0, { duration: reduced ? 0 : MOTION.select.fade });
  }, [selected, reduced]);
  const selectedStyle = useAnimatedStyle(() => ({ opacity: on.value }));

  const h = HEIGHT[size] ?? HEIGHT.md;
  const textColor = selected ? '#FFFFFF' : 'rgba(255,255,255,0.72)';
  const buzz = hapticKind === false ? undefined : haptic[hapticKind] ?? haptic.selection;

  return (
    <PressTap
      onPress={disabled || loading ? undefined : onPress}
      disabled={disabled}
      selected={selected}
      onHapticIn={disabled || loading ? undefined : buzz}
      tapScale={TAP_SCALE.sm}
      hitSlop={6}
      accessibilityLabel={accessibilityLabel ?? label}
      containerStyle={style}
      style={[
        styles.chip,
        { height: h, borderRadius: h / 2, opacity: disabled ? 0.4 : 1, boxShadow: SURFACE_HIGHLIGHT },
      ]}
    >
      <SoftFill color={color} level={2} />
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: color ? tint(color, 0.22) : 'rgba(255,255,255,0.14)' },
          selectedStyle,
        ]}
      />
      {loading ? (
        <DotsLoader size={4} color="#FFFFFF" />
      ) : (
        <View style={styles.content}>
          {icon ? <AppIcon name={icon} size={size === 'sm' ? 13 : 14} color={textColor} /> : null}
          {label ? (
            <Text style={[styles.label, { fontSize: FONT[size] ?? FONT.md, color: textColor }]} numberOfLines={1}>
              {label}
            </Text>
          ) : null}
        </View>
      )}
    </PressTap>
  );
}

export default memo(Chip);

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: SPACE.lg - 2, // 14 : même gabarit que les boutons `sm`
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm - 2,
  },
  label: {
    fontFamily: fonts.sansBold,
    letterSpacing: 0.2,
  },
});
