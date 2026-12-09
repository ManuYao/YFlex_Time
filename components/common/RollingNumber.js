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
import { cleanCount, createRollGate, isRolling, rollDirection, splitColumns } from '../../lib/rollingNumberShape';

// Un seul garde-fou pour tous les compteurs de l'application (voir lib/rollingNumberShape.js : défilement rapide).
const rollGate = createRollGate();

/**
 * RollingNumber — compteur à rouleau (effet E26, idée de l'utilisateur le 09/12/2026, images « 22 → 33 »).
 *
 * Quand un chiffre change, l'ancien MONTE en s'effaçant pendant que le nouveau monte depuis le bas en
 * s'éclaircissant ; la fenêtre est découpée à la hauteur d'une ligne, donc les chiffres sont coupés net par le
 * haut et par le bas pendant qu'ils passent. Seule la colonne qui change roule ; elles partent l'une après
 * l'autre de la droite vers la gauche (les unités d'abord). Un nombre qui grandit fait apparaître une
 * nouvelle colonne à gauche. Rien ne boucle : un roulement par changement de valeur.
 *
 * Les chiffres s'effacent par OPACITÉ (pas de masque natif) : transform + opacité seulement, sur le fil
 * d'interface. Immobile (« Réduire les animations », mode allégé coupé) : le chiffre change d'emblée.
 *
 * ⚠️ DÉFILEMENT RAPIDE (retour du 09/12) : un compteur dans une liste qui défile vite, ou une valeur qui change
 * plus vite que son rouleau, ne doit jamais empiler des animations : une colonne dont le rouleau n'est pas fini
 * pose le nouveau chiffre d'emblée, et au plus 10 colonnes lancent un rouleau par 0,6 s dans toute l'application
 * (`rollGate`). Chaque colonne ne se rend que quand SON chiffre change (mémoïsée), jamais tout le nombre.
 *
 * Props : value (entier ≥ 0), style (style de texte : police, taille, couleur), lineHeight (sinon celui du style,
 * sinon taille × 1,18 : piège n° 15, le glyphe dépasse sa boîte), from (valeur de départ : au montage le nombre
 * roule de `from` à `value`).
 * Règles : lib/motionRules.js (`counter`) et lib/rollingNumberShape.js (pures, testées).
 */
const RollDigit = memo(function RollDigit({ char, h, delay, dir, cfg, appear, textStyle }) {
  const [shown, setShown] = useState(char);
  const [leaving, setLeaving] = useState(null);
  // Une colonne nouvelle arrive en roulant, sauf si le garde-fou est plein (rafale) : elle est alors posée d'emblée.
  const startsRolling = useRef(appear && cfg.animate && rollGate.allow(Date.now())).current;
  const t = useSharedValue(startsRolling ? 0 : 1);
  const prev = useRef(char);
  const dirRef = useRef(dir);
  const startedAt = useRef(startsRolling ? Date.now() : null);

  useEffect(() => {
    if (startsRolling) t.value = withDelay(delay, withTiming(1, { duration: cfg.duration, easing: easeCalm }));
  }, []);

  useEffect(() => {
    if (prev.current === char) return;
    const old = prev.current;
    prev.current = char;
    dirRef.current = dir;
    const now = Date.now();
    // Posé d'emblée : mode immobile, rouleau précédent pas fini (valeur qui change trop vite) ou garde-fou plein.
    if (!cfg.animate || isRolling(startedAt.current, now, delay + cfg.duration) || !rollGate.allow(now)) {
      setShown(char);
      setLeaving(null);
      cancelAnimation(t);
      t.value = 1;
      startedAt.current = null;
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
  }, [char]);

  const travel = h * cfg.travel;
  const sign = dirRef.current;
  const inStyle = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ translateY: (1 - t.value) * travel * sign }],
  }));
  const outStyle = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [{ translateY: -t.value * travel * sign }],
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

function RollingNumber({ value, style, lineHeight, from = null }) {
  const still = useStill();
  const cfg = useMemo(() => resolveCounter({ reduced: still }), [still]); // même objet d'un rendu à l'autre : les colonnes mémoïsées ne se refont pas
  const flat = StyleSheet.flatten(style) || {};
  const h = lineHeight || flat.lineHeight || Math.ceil((flat.fontSize || 40) * 1.18);

  // `display` : ce qui est montré. Avec `from`, le nombre part de là puis roule jusqu'à `value` au montage.
  const [display, setDisplay] = useState(from != null ? cleanCount(from) : cleanCount(value));
  const last = useRef(display);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);
  useEffect(() => {
    setDisplay(cleanCount(value));
  }, [value]);

  const dir = rollDirection(last.current, display);
  useEffect(() => {
    last.current = display;
  }, [display]);

  const cols = splitColumns(display);
  const textStyle = useMemo(() => [style, styles.digit], [style]);
  // Colonnes affichées de gauche à droite (les clés partent des unités : elles ne changent pas de place).
  return (
    <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={String(display)}>
      {cols
        .slice()
        .reverse()
        .map((col) => {
          const index = Number(col.key.slice(1));
          return (
            <RollDigit
              key={col.key}
              char={col.char}
              h={h}
              delay={index * cfg.step}
              dir={dir}
              cfg={cfg}
              appear={mounted.current}
              textStyle={textStyle}
            />
          );
        })}
    </View>
  );
}

export default memo(RollingNumber);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  // Chiffres de même largeur : la colonne qui roule ne bouge pas ses voisines.
  digit: { fontVariant: ['tabular-nums'], includeFontPadding: false, textAlign: 'center' },
  leaving: { position: 'absolute', left: 0, right: 0, top: 0 },
});
