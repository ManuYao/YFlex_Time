import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { easeCalm } from '../../lib/animations';
import { resolveCounter } from '../../lib/motionRules';
import { createRollGate, isRolling, shouldRollChar, textColumns } from '../../lib/rollingNumberShape';

// Garde-fou propre à la séance (voir lib/rollingNumberShape.js) : jamais une rafale de rouleaux.
const rollGate = createRollGate();

/**
 * RollText — le compteur à rouleau (E26, validé le 09/12/2026) pour un TEXTE : le temps du chrono (« 01:30 »)
 * et les petits compteurs de la séance (« 3/8 »). Même geste que RollingNumber : l'ancien caractère monte en
 * s'effaçant, le nouveau arrive du bas ; seule la colonne qui change roule, les unités d'abord.
 *
 * `rollKey` (le chrono) : on ne roule QU'AU CHANGEMENT DE PHASE (décision de l'utilisateur, 15/12/2026) ; chaque
 * seconde pose son chiffre d'emblée, le chiffre reste net et lisible de loin. Sans `rollKey` (petits compteurs) :
 * tout changement roule. Ne touche jamais au moteur du temps : ce composant ne fait qu'afficher le texte reçu.
 * Immobile (« Réduire les animations », mode allégé) : tout est posé d'emblée.
 *
 * Props : text, rollKey (facultatif), style (style de texte : police, taille, couleur, espacement), lineHeight
 * (hauteur d'une colonne ; sinon celle du style, sinon taille × 1,18 : piège n° 15).
 */
const RollChar = memo(function RollChar({ char, rollKey, byKey, h, delay, cfg, textStyle }) {
  const [shown, setShown] = useState(char);
  const [leaving, setLeaving] = useState(null);
  const t = useSharedValue(1);
  const prevChar = useRef(char);
  const prevKey = useRef(rollKey);
  const startedAt = useRef(null);

  useEffect(() => {
    const old = prevChar.current;
    const roll = shouldRollChar({ charChanged: old !== char, keyChanged: prevKey.current !== rollKey, byKey });
    prevChar.current = char;
    prevKey.current = rollKey;
    if (old === char) return;
    const now = Date.now();
    if (!roll || !cfg.animate || isRolling(startedAt.current, now, delay + cfg.duration) || !rollGate.allow(now)) {
      // Posé d'emblée : une seconde qui passe, mode immobile, rouleau pas fini ou garde-fou plein.
      cancelAnimation(t);
      t.value = 1;
      startedAt.current = null;
      setShown(char);
      setLeaving(null);
      return;
    }
    startedAt.current = now;
    setLeaving(old);
    setShown(char);
    t.value = 0;
    t.value = withDelay(
      delay,
      withTiming(1, { duration: cfg.duration, easing: easeCalm }, (finished) => {
        if (finished) runOnJS(setLeaving)(null);
      })
    );
  }, [char, rollKey]);

  const travel = h * cfg.travel;
  const inStyle = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ translateY: (1 - t.value) * travel }],
  }));
  const outStyle = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [{ translateY: -t.value * travel }],
  }));

  const line = { lineHeight: h, height: h };
  return (
    <View style={{ height: h, overflow: 'hidden' }}>
      <Animated.Text style={[textStyle, line, inStyle]}>{shown}</Animated.Text>
      {leaving != null ? (
        <Animated.Text style={[textStyle, line, styles.leaving, outStyle]}>{leaving}</Animated.Text>
      ) : null}
    </View>
  );
});

function RollText({ text, rollKey, style, lineHeight }) {
  const still = useStill();
  const cfg = useMemo(() => resolveCounter({ reduced: still }), [still]); // même objet d'un rendu à l'autre
  const flat = StyleSheet.flatten(style) || {};
  const h = lineHeight || flat.lineHeight || Math.ceil((flat.fontSize || 40) * 1.18);
  const byKey = rollKey !== undefined;
  const textStyle = useMemo(() => [style, styles.char], [style]);
  const cols = textColumns(text);
  return (
    <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={String(text ?? '')}>
      {cols
        .slice()
        .reverse()
        .map((col) => (
          <RollChar
            key={col.key}
            char={col.char}
            rollKey={rollKey}
            byKey={byKey}
            h={h}
            delay={Number(col.key.slice(1)) * cfg.step}
            cfg={cfg}
            textStyle={textStyle}
          />
        ))}
    </View>
  );
}

export default memo(RollText);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  // Chiffres de même largeur : la colonne qui roule ne pousse pas ses voisines.
  char: { fontVariant: ['tabular-nums'], includeFontPadding: false, textAlign: 'center' },
  leaving: { position: 'absolute', left: 0, right: 0, top: 0 },
});
