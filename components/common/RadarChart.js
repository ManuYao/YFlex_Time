import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Polygon } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';

import { fonts } from '../../lib/fonts';
import { easeImpact } from '../../lib/animations';

// Path animé (« d ») plutôt que Polygon : c'est la forme que Reanimated anime
// sans surprise avec react-native-svg.
const AnimatedPath = Animated.createAnimatedComponent(Path);

// Marges autour du dessin, réservées aux libellés des axes (côtés et haut/bas).
const SIDE = 58;
const TOP = 22;
const LABEL_W = 64;

/**
 * Radar (toile d'araignée) : une forme par série, chaque axe va de 0 (centre)
 * à 1 (bord). Sert à lire d'un coup d'œil le « profil » d'un élément face aux
 * autres (comparatif des blocs du planning).
 *
 *  - `axes` : libellés, dans l'ordre des aiguilles d'une montre depuis midi.
 *  - `series` : [{ key, values: [0..1], color (hex opaque), fill (0..1), dashed }]
 *    dessinées dans l'ordre (la dernière passe devant).
 *  - `size` : diamètre du dessin ; le composant est plus large (libellés).
 *
 * Hex opaques + fillOpacity / strokeOpacity : react-native-svg ignore l'alpha
 * d'un rgba() (piège connu du projet).
 */
export default function RadarChart({ axes, series, size = 220, rings = 4 }) {
  const n = axes.length;
  const W = size + SIDE * 2;
  const H = size + TOP * 2;
  const cx = W / 2;
  const cy = H / 2;
  const r = size / 2 - 4;
  const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const point = (i, v) => ({ x: cx + r * v * Math.cos(angle(i)), y: cy + r * v * Math.sin(angle(i)) });

  return (
    <View style={{ width: W, height: H }}>
      <Svg width={W} height={H}>
        {Array.from({ length: rings }, (_, k) => {
          const v = (k + 1) / rings;
          return (
            <Polygon
              key={k}
              points={axes.map((_, i) => point(i, v)).map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity={k === rings - 1 ? 0.18 : 0.07}
              strokeWidth={1}
            />
          );
        })}
        {axes.map((_, i) => {
          const p = point(i, 1);
          return <Line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="#FFFFFF" strokeOpacity={0.08} strokeWidth={1} />;
        })}
        {series.map((s) => (
          <Shape key={s.key} serie={s} point={point} n={n} center={{ x: cx, y: cy }} />
        ))}
        {series
          .filter((s) => !s.dashed)
          .map((s) =>
            s.values.map((v, i) => {
              const p = point(i, Math.max(0.02, Math.min(1, v)));
              return <Circle key={`${s.key}-${i}`} cx={p.x} cy={p.y} r={3.2} fill={s.color} />;
            })
          )}
      </Svg>
      {axes.map((label, i) => {
        const dx = Math.cos(angle(i));
        const dy = Math.sin(angle(i));
        const p = point(i, 1);
        const ax = p.x + dx * 10;
        const ay = p.y + dy * 10;
        let pos;
        if (Math.abs(dx) < 0.2) {
          pos = { left: ax - LABEL_W / 2, top: dy < 0 ? ay - 14 : ay + 2, textAlign: 'center' };
        } else if (dx > 0) {
          pos = { left: ax, top: ay - 7, textAlign: 'left' };
        } else {
          pos = { left: ax - LABEL_W, top: ay - 7, textAlign: 'right' };
        }
        return (
          <Text key={label} numberOfLines={1} style={[styles.label, pos]}>
            {label}
          </Text>
        );
      })}
    </View>
  );
}

// Une forme, qui « gonfle » depuis le centre à chaque changement de valeurs.
function Shape({ serie, point, n, center }) {
  const grow = useSharedValue(0);
  const sig = serie.values.map((v) => v.toFixed(3)).join('|');
  useEffect(() => {
    grow.value = 0;
    grow.value = withTiming(1, { duration: 560, easing: easeImpact });
  }, [sig]);

  const coords = serie.values.map((v, i) => point(i, Math.max(0.02, Math.min(1, v))));
  const animatedProps = useAnimatedProps(() => {
    const g = grow.value;
    let d = '';
    for (let i = 0; i < n; i += 1) {
      d += `${i === 0 ? 'M' : 'L'}${center.x + (coords[i].x - center.x) * g} ${center.y + (coords[i].y - center.y) * g} `;
    }
    return { d: `${d}Z` };
  });

  return (
    <AnimatedPath
      animatedProps={animatedProps}
      fill={serie.color}
      fillOpacity={serie.fill ?? 0.2}
      stroke={serie.color}
      strokeOpacity={serie.dashed ? 0.5 : 1}
      strokeWidth={serie.dashed ? 1.2 : 2}
      strokeDasharray={serie.dashed ? '4 4' : undefined}
      strokeLinejoin="round"
    />
  );
}

const styles = StyleSheet.create({
  label: {
    position: 'absolute',
    width: LABEL_W,
    fontFamily: fonts.monoBold,
    fontSize: 9,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.55)',
  },
});
