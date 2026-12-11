import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { fonts } from '../../lib/fonts';
import { monotonePath, niceCountMax } from '../../lib/curvePaths';

const PAD_L = 28;
const PAD_R = 14;
const PAD_TOP = 14;
const PAD_BOTTOM = 22;

/**
 * Plusieurs courbes lissées sur les mêmes semaines (une par format). Les courbes masquées (puces de la
 * légende) disparaissent, l'échelle reste celle de TOUTES les courbes : rien ne bouge quand on en masque une.
 *
 * `labels` : une étiquette par semaine ; `series` : [{ id, color (hex), values }] ; `hidden` : ids masqués.
 */
export default function MultiLineChart({ labels, series, hidden = [], maxValue, height = 180 }) {
  const [width, setWidth] = useState(0);
  const n = labels.length;
  const axis = niceCountMax(maxValue, 3);
  const plotW = Math.max(0, width - PAD_L - PAD_R);
  const plotH = height - PAD_TOP - PAD_BOTTOM;
  const xOf = (i) => PAD_L + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yOf = (v) => PAD_TOP + plotH - (v / axis.max) * plotH;
  const baseY = PAD_TOP + plotH;

  const ticks = [];
  for (let v = axis.step; v <= axis.max + 1e-9; v += axis.step) ticks.push(v);

  const drawn = series
    .filter((s) => !hidden.includes(s.id))
    .map((s) => ({ ...s, pts: s.values.map((v, i) => ({ x: xOf(i), y: yOf(v) })) }));

  // Une étiquette de semaine sur trois, et toujours la dernière : jamais deux étiquettes collées.
  const shownLabel = (i) => i === n - 1 || (i % 3 === (n - 1) % 3 && n - 1 - i >= 2);

  return (
    <View
      style={{ height }}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w !== width) setWidth(w);
      }}
    >
      {width > 0 ? (
        <>
          <Svg width={width} height={height}>
            <Path
              d={ticks.map((v) => `M${PAD_L} ${yOf(v).toFixed(1)} H${width - PAD_R}`).join(' ')}
              stroke="#FFFFFF"
              strokeOpacity={0.1}
              strokeWidth={1}
              strokeDasharray="3 5"
            />
            <Path d={`M${PAD_L} ${baseY} H${width - PAD_R}`} stroke="#FFFFFF" strokeOpacity={0.24} strokeWidth={1} />
            {drawn.map((s) => (
              <Path
                key={s.id}
                d={monotonePath(s.pts)}
                stroke={s.color}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
            {drawn.map((s) => {
              const last = s.pts[s.pts.length - 1];
              return last ? (
                <G key={`end-${s.id}`}>
                  <Circle cx={last.x} cy={last.y} r={7} fill={s.color} fillOpacity={0.18} />
                  <Circle cx={last.x} cy={last.y} r={3.6} fill={s.color} />
                </G>
              ) : null;
            })}
          </Svg>

          {ticks.map((v) => (
            <Text key={`t-${v}`} style={[styles.scale, { top: yOf(v) - 6, width: PAD_L - 6 }]}>
              {v}
            </Text>
          ))}
          {labels.map((l, i) =>
            shownLabel(i) ? (
              <Text key={`l-${i}`} style={[styles.week, { left: xOf(i) - 14 }]}>
                {l}
              </Text>
            ) : null
          )}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scale: {
    position: 'absolute',
    left: 0,
    textAlign: 'right',
    fontFamily: fonts.monoRegular,
    fontSize: 9,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.42)',
    includeFontPadding: false,
  },
  week: {
    position: 'absolute',
    bottom: 0,
    width: 28,
    textAlign: 'center',
    fontFamily: fonts.monoRegular,
    fontSize: 9,
    letterSpacing: 0.2,
    color: 'rgba(255,255,255,0.42)',
    includeFontPadding: false,
  },
});
