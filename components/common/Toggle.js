import { useEffect, useRef } from 'react';
import { Pressable, Animated } from 'react-native';

import { trackOff, trackOnRing } from '../../lib/softSurface';

// Interrupteur « verre doux » (piste D, 08/12/2026) : piste de 60 × 34, grande pastille qui rebondit,
// halo discret de la couleur quand il est allumé. Éteint : un gris translucide, jamais teinté (la
// couleur par défaut est un vert : un fond vert éteint se lirait comme « presque allumé »).
// Allumé : la pastille passe à l'encre, lisible sur toutes les couleurs de mode.
const W = 60;
const H = 34;
const THUMB = 26;
const PAD = 4;

export default function Toggle({ value, onChange, color = '#1FC777', disabled = false }) {
  const anim = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(anim, {
      toValue: value ? 1 : 0,
      useNativeDriver: false,
      friction: 5.5,
      tension: 110,
    }).start();
  }, [value]);

  const left = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [PAD, W - THUMB - PAD],
  });
  const bg = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [trackOff(), color],
  });
  const thumbBg = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(255,255,255,0.85)', '#0B0B0E'],
  });

  return (
    <Pressable
      onPress={disabled ? undefined : () => onChange(!value)}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: !!value, disabled }}
      style={disabled && { opacity: 0.35 }}
    >
      <Animated.View
        style={{
          width: W,
          height: H,
          borderRadius: H / 2,
          backgroundColor: bg,
          justifyContent: 'center',
          boxShadow: value ? trackOnRing(color) : undefined,
        }}
      >
        <Animated.View
          style={{
            position: 'absolute',
            top: PAD,
            left,
            width: THUMB,
            height: THUMB,
            borderRadius: THUMB / 2,
            backgroundColor: thumbBg,
          }}
        />
      </Animated.View>
    </Pressable>
  );
}
