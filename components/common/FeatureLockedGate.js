import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MiniToast from './MiniToast';
import { onFeaturePrompt } from '../../lib/featurePrompt';

// Message « En préparation », monté une seule fois à la racine (comme PremiumPromptGate).
// Cadenas + deux mots, sans bouton. Il se retire tout seul ; un nouveau refus remplace
// le message affiché. Posé AU-DESSUS de la rangée de boutons du bas, comme le pop-up Premium.
const SHOW_MS = 2600;
const ABOVE_BOTTOM = 84;
const LAYER_H = 64;

export default function FeatureLockedGate() {
  const insets = useSafeAreaInsets();
  const [prompt, setPrompt] = useState(null);
  const timer = useRef(null);

  useEffect(
    () =>
      onFeaturePrompt((next) => {
        clearTimeout(timer.current);
        setPrompt(next);
        timer.current = setTimeout(() => setPrompt(null), SHOW_MS);
      }),
    []
  );
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <View pointerEvents="box-none" style={[styles.layer, { bottom: insets.bottom + ABOVE_BOTTOM }]}>
      {!!prompt && <MiniToast key={prompt.id} text={prompt.text} icon="lock" />}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: LAYER_H,
    zIndex: 120,
  },
});
