import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { fonts } from '../../lib/fonts';
import { formatMinutesAxis, linePath } from '../../lib/curvePaths';

const PAD_L = 44;
const PAD_R = 14;
const PAD_TOP = 22; // le titre de l'axe vertical se pose au-dessus de la zone, jamais dessus
const PAD_BOTTOM = 36; // chiffres de l'axe horizontal + son titre

/**
 * Nuage de points « durée de la séance (en bas) × effort réel (en haut) » : un point = une séance, de
 * la couleur de son format. La diagonale en pointillé est le plafond (l'effort ne dure pas plus que la
 * séance) ; la droite de tendance montre ce qui tient en pratique. Les deux axes ont la MÊME échelle.
 *
 * `points` : [{ x, y, mode }] (minutes) ; `colors` : { mode: hex } ; `axisMax`, `axisStep` : minutes ;
 * `trend` : { slope, intercept } ou null.
 */
export default function ScatterChart({ points, colors, axisMax, axisStep, trend, height = 250, trendColor = '#FFFFFF' }) {
  const [width, setWidth] = useState(0);
  const plotW = Math.max(0, width - PAD_L - PAD_R);
  const plotH = height - PAD_TOP - PAD_BOTTOM;
  const xOf = (m) => PAD_L + (m / axisMax) * plotW;
  const yOf = (m) => PAD_TOP + plotH - (m / axisMax) * plotH;

  const ticks = [];
  for (let v = axisStep; v <= axisMax + 1e-9; v += axisStep) ticks.push(v);

  // La droite de tendance ne dépasse pas la zone des points (jamais d'extrapolation lointaine) ni le cadre.
  let trendPts = null;
  if (trend && points.length) {
    const xs = points.map((p) => p.x);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const clampY = (y) => Math.min(axisMax, Math.max(0, y));
    trendPts = [x0, x1].map((x) => ({ x: xOf(x), y: yOf(clampY(trend.slope * x + trend.intercept)) }));
  }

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
            {/* Repères : horizontaux et verticaux, discrets. */}
            <Path
              d={[
                ...ticks.map((v) => `M${PAD_L} ${yOf(v).toFixed(1)} H${width - PAD_R}`),
                ...ticks.map((v) => `M${xOf(v).toFixed(1)} ${PAD_TOP} V${PAD_TOP + plotH}`),
              ].join(' ')}
              stroke="#FFFFFF"
              strokeOpacity={0.08}
              strokeWidth={1}
              strokeDasharray="3 5"
            />
            <Path
              d={`M${PAD_L} ${PAD_TOP + plotH} H${width - PAD_R} M${PAD_L} ${PAD_TOP} V${PAD_TOP + plotH}`}
              stroke="#FFFFFF"
              strokeOpacity={0.24}
              strokeWidth={1}
              fill="none"
            />
            {/* Le plafond : effort = durée. */}
            <Path
              d={linePath([{ x: xOf(0), y: yOf(0) }, { x: xOf(axisMax), y: yOf(axisMax) }])}
              stroke="#FFFFFF"
              strokeOpacity={0.22}
              strokeWidth={1.2}
              strokeDasharray="2 6"
              strokeLinecap="round"
            />
            {points.map((p, i) => (
              <Circle key={i} cx={xOf(p.x)} cy={yOf(p.y)} r={4} fill={colors[p.mode] || '#FFFFFF'} fillOpacity={0.82} />
            ))}
            {trendPts ? (
              <Path d={linePath(trendPts)} stroke={trendColor} strokeOpacity={0.95} strokeWidth={1.8} strokeLinecap="round" />
            ) : null}
          </Svg>

          <Text style={styles.axisTitleY}>Effort réel</Text>
          {ticks.map((v) => (
            <Text key={`y-${v}`} style={[styles.scale, { left: 0, width: PAD_L - 6, textAlign: 'right', top: yOf(v) - 6 }]}>
              {formatMinutesAxis(v)}
            </Text>
          ))}
          {ticks.map((v, i) =>
            // Une étiquette sur deux quand les repères sont serrés : jamais deux étiquettes collées.
            ticks.length > 5 && i % 2 === 0 && i !== ticks.length - 1 ? null : (
              <Text key={`x-${v}`} style={[styles.scale, { top: PAD_TOP + plotH + 6, left: xOf(v) - 24, width: 48, textAlign: 'center' }]}>
                {formatMinutesAxis(v)}
              </Text>
            )
          )}
          <Text style={styles.axisTitleX}>Durée de la séance</Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scale: {
    position: 'absolute',
    fontFamily: fonts.monoRegular,
    fontSize: 9,
    letterSpacing: 0.3,
    color: 'rgba(255,255,255,0.42)',
    includeFontPadding: false,
  },
  axisTitleY: {
    position: 'absolute',
    left: 0,
    top: 0,
    fontFamily: fonts.sansSemibold,
    fontSize: 11,
    color: 'rgba(255,255,255,0.5)',
    includeFontPadding: false,
  },
  axisTitleX: {
    position: 'absolute',
    right: PAD_R,
    bottom: 0,
    fontFamily: fonts.sansSemibold,
    fontSize: 11,
    color: 'rgba(255,255,255,0.5)',
    includeFontPadding: false,
  },
});
