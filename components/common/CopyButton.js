import { memo, useEffect, useRef } from 'react';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import Button from './Button';
import useStill from '../../hooks/useStill';

const OK_GREEN = '#1FC777';

/**
 * CopyButton — bouton « copié » qui confirme (effet E11 du plan composants/effets, lot 9, 14/12/2026).
 * Au passage de `copied` à vrai : le bouton passe au vert (couleur d'EMOM, aucune couleur neuve), son
 * icône devient une coche, son libellé dit ce qui a été copié, et il fait un petit « pop » (il grossit de
 * 4 % puis se repose). Immobile (« Réduire les animations », mode allégé coupé) : pas de pop.
 *
 * L'appelant garde la main sur la copie et sur la durée de l'état « copié » (il remet `copied` à faux).
 * La vibration de réussite reste chez l'appelant, APRÈS la copie réussie (elle dit un résultat, pas un appui).
 */
function CopyButton({
  copied,
  label = 'Copier',
  copiedLabel = 'Copié',
  icon = 'share',
  color,
  okColor = OK_GREEN,
  style,
  ...rest
}) {
  const still = useStill();
  const scale = useSharedValue(1);
  const was = useRef(copied);

  useEffect(() => {
    if (copied && !was.current && !still) {
      scale.value = withSequence(
        withTiming(1.04, { duration: 110 }),
        withSpring(1, { damping: 14, stiffness: 260 })
      );
    }
    was.current = copied;
  }, [copied, still]);

  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={[pop, style]}>
      <Button
        variant="accent"
        color={copied ? okColor : color}
        icon={copied ? 'check' : icon}
        label={copied ? copiedLabel : label}
        {...rest}
      />
    </Animated.View>
  );
}

export default memo(CopyButton);
