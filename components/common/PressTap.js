import { useRef } from 'react';
import { Pressable } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { springPress } from '../../lib/animations';
import { shouldVibrate } from '../../lib/hapticRepeat';

/**
 * <PressTap> — wrapper Pressable + Reanimated qui rejoue le whileTap des maquettes
 * (scale spring) sans alourdir chaque écran.
 *
 * - tapScale : valeur cible au pressIn (0.96 par défaut, 0.94 pour chips, 0.92 pour chip phase, 0.88 pour boutons ronds)
 * - extraStyle / style : style passé au View animé
 * - onHapticIn : callback haptic optionnel déclenché au pressIn
 * - selected : l'élément est DÉJÀ l'actif (onglet, puce, option choisie). Règle du
 *   08/12/2026 : on ne vibre pas pour rien — l'effet visuel suffit et la vibration est
 *   déjà là quand on CHANGE de choix. Le tap garde son enfoncement visuel.
 * - quietRepeat : ACTIF PAR DÉFAUT (décision du 08/12/2026 : sur le Profil, la règle posée à la main
 *   sur quelques éléments seulement ne se voyait pas). Retouché seul, le même élément ne revient pas
 *   vibrer (il vibre à nouveau après avoir touché un autre élément) ; règles et exceptions dans
 *   lib/hapticRepeat.js. Mettre `quietRepeat={false}` seulement si répéter l'appui est le but.
 *   ⚠️ La vibration doit être donnée par `onHapticIn`, jamais dans `onPress` : sinon la règle ne la voit pas.
 * - quietBounce : même règle pour le REBOND (demande du 11/12/2026 sur le Planning : « ça fait mal à l'œil »).
 *   Un toucher répété sur le même élément ne rejoue pas l'enfoncement ; il revient dès qu'on a touché un
 *   autre élément. Inactif par défaut, à poser là où le rebond répété fatigue l'œil (suit `quietRepeat`).
 * - containerStyle : style de la zone d'appui elle-même (flex, alignSelf,
 *   marges) — `style` ne touche que la vue animée à l'intérieur
 * - onPressStart / onPressEnd : callbacks au toucher / au relâchement (ou à
 *   la perte du geste), pour qu'un parent suive l'appui sans le recréer — par
 *   ex. la carte du Planning qui se remplit pendant qu'on maintient le doigt
 *   sur une de ses étiquettes. `onPressStart` reçoit l'événement du toucher
 *   (position du doigt : `e.nativeEvent.locationX / locationY`, voir WaveGrid)
 * - pressRetentionOffset : marge (dp) dont le doigt peut dériver hors de la
 *   zone sans que l'appui soit annulé (défaut RN : 20)
 * - delayLongPress : délai (ms) avant `onLongPress` (défaut RN : 500) ; le glissement des blocs du
 *   constructeur MIX démarre à 250 ms
 * - pressValue : SharedValue optionnelle, menée de 0 à 1 pendant l'appui — permet
 *   au parent d'animer d'autres couches (voile, lueur) sur le même geste, sans
 *   seconde mécanique d'appui (voir components/common/Button.js)
 */
export default function PressTap({
  children,
  onPress,
  onLongPress,
  disabled = false,
  tapScale = 0.96, // nombre, ou fonction (événement de toucher) → nombre : le rebond dépend de l'endroit touché
  style,
  hitSlop,
  onHapticIn,
  selected = false,
  quietRepeat = true,
  quietBounce = false,
  pointerEvents,
  accessibilityLabel,
  accessibilityRole,
  accessibilityState,
  pressValue,
  containerStyle,
  onPressStart,
  onPressEnd,
  pressRetentionOffset,
  delayLongPress,
  // Délai avant l'appui (ms) : dans une rangée qu'on fait glisser, un glissement ne vibre pas.
  pressDelay,
}) {
  const scale = useSharedValue(1);
  const token = useRef({}).current; // identité de CET élément (règle « une seule vibration de suite »)

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPressIn={(e) => {
        // Toujours enregistré (toucher un autre élément « libère » le précédent), vibre ou non.
        const buzz = shouldVibrate(token, quietRepeat);
        // Toucher répété sur le même élément : pas de rebond non plus si `quietBounce`.
        if (buzz || !quietBounce) {
          scale.value = withSpring(typeof tapScale === 'function' ? tapScale(e) : tapScale, springPress);
        }
        if (pressValue) pressValue.value = withTiming(1, { duration: 120 });
        if (buzz && !selected) onHapticIn?.();
        onPressStart?.(e);
      }}
      onPressOut={() => {
        scale.value = withSpring(1, springPress);
        if (pressValue) pressValue.value = withTiming(0, { duration: 380 });
        onPressEnd?.();
      }}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      unstable_pressDelay={pressDelay}
      disabled={disabled}
      hitSlop={hitSlop}
      pressRetentionOffset={pressRetentionOffset}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityState}
      style={containerStyle}
    >
      <Animated.View style={[style, animStyle]} pointerEvents={pointerEvents}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
