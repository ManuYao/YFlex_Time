import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { fonts } from '../../lib/fonts';
import { monotonePath, niceCountMax } from '../../lib/curvePaths';
import { CUM_WEEKS, weekOfYear } from '../../lib/analysisCurves';

// Marge de gauche RÉSERVÉE aux chiffres de l'échelle ; à droite, juste de quoi ne pas rogner le halo du point d'aujourd'hui.
const PAD_L = 34;
const PAD_R = 14;
const PAD_TOP = 14;
const PAD_BOTTOM = 22;
const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

// Nuances de blanc pour les années passées : la plus récente la plus claire. Jamais une couleur neuve.
const PAST_OPACITY = [0.72, 0.46, 0.3];

/**
 * Cumul d'une année sur l'autre (type « distance cumulée par année » de Strava) : une courbe par année,
 * l'année en cours en couleur et épaisse, les années passées en blanc de plus en plus discret. Un repère
 * fin marque la semaine d'aujourd'hui ; la SUITE en pointillé prolonge l'année en cours au rythme actuel.
 *
 * `years` : [{ year, current, values }] (valeurs cumulées, une par semaine) ; `projection` : { fromWeek,
 * values } ou null ; `hidden` : années masquées (puces de la légende) ; `color` : couleur de l'année en
 * cours (hex opaque : pas de rgba dans react-native-svg) ; `unit` : 'count' (des séances) ou 'minutes'
 * (un temps : l'échelle se lit en heures entières, jamais « 150 min »).
 */
export default function CumulativeChart({
  years,
  projection,
  nowWeek,
  maxValue,
  hidden = [],
  color = '#FFFFFF',
  unit = 'count',
  height = 190,
  gradientId = 'cumArea',
}) {
  const [width, setWidth] = useState(0);
  const perUnit = unit === 'minutes' ? 60 : 1;
  const base = niceCountMax(maxValue / perUnit, 4);
  const axis = { max: base.max * perUnit, step: base.step * perUnit };
  const tickLabel = (v) => (unit === 'minutes' ? `${Math.round(v / 60)} h` : String(Math.round(v)));
  const plotW = Math.max(0, width - PAD_L - PAD_R);
  const plotH = height - PAD_TOP - PAD_BOTTOM;
  const xOf = (week) => PAD_L + ((week - 1) / (CUM_WEEKS - 1)) * plotW;
  const yOf = (v) => PAD_TOP + plotH - (v / axis.max) * plotH;
  const baseY = PAD_TOP + plotH;

  const ticks = [];
  for (let v = axis.step; v <= axis.max + 1e-9; v += axis.step) ticks.push(Math.round(v * 100) / 100);

  const visible = years.filter((y) => !hidden.includes(y.year));
  const pastCount = years.length - 1;
  const pastIndex = (year) => years.findIndex((y) => y.year === year); // 0 = la plus ancienne
  const toPoints = (values, from = 1) => values.map((v, i) => ({ x: xOf(from + i), y: yOf(v) }));

  const cur = years[years.length - 1];
  const curShown = cur && !hidden.includes(cur.year);
  const curPts = cur ? toPoints(cur.values) : [];
  const curLast = curPts[curPts.length - 1];
  const curLine = curShown ? monotonePath(curPts) : '';
  const curArea = curShown && curPts.length > 1 ? `${curLine} L${curLast.x.toFixed(1)} ${baseY} L${curPts[0].x.toFixed(1)} ${baseY} Z` : '';
  const projPts = curShown && projection ? toPoints(projection.values, projection.fromWeek) : [];

  const monthStarts = MONTHS.map((_m, i) => weekOfYear(new Date(2026, i, 1)));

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
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.22} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>

            {/* Repères horizontaux, discrets, puis la ligne de départ. */}
            <Path
              d={ticks.map((v) => `M${PAD_L} ${yOf(v).toFixed(1)} H${width - PAD_R}`).join(' ')}
              stroke="#FFFFFF"
              strokeOpacity={0.1}
              strokeWidth={1}
              strokeDasharray="3 5"
            />
            <Path d={`M${PAD_L} ${baseY} H${width - PAD_R}`} stroke="#FFFFFF" strokeOpacity={0.24} strokeWidth={1} />

            {/* La semaine d'aujourd'hui. */}
            <Path
              d={`M${xOf(nowWeek).toFixed(1)} ${PAD_TOP} V${baseY}`}
              stroke="#FFFFFF"
              strokeOpacity={0.16}
              strokeWidth={1}
            />

            {/* Années passées. */}
            {visible
              .filter((y) => !y.current)
              .map((y) => {
                const rank = pastCount - 1 - pastIndex(y.year); // 0 = l'année juste avant
                return (
                  <Path
                    key={`y-${y.year}`}
                    d={monotonePath(toPoints(y.values))}
                    stroke="#FFFFFF"
                    strokeOpacity={PAST_OPACITY[Math.min(rank, PAST_OPACITY.length - 1)]}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                );
              })}

            {/* La suite au rythme actuel : pointillé. */}
            {projPts.length > 1 ? (
              <Path
                d={monotonePath(projPts)}
                stroke={color}
                strokeOpacity={0.6}
                strokeWidth={2}
                strokeDasharray="6 6"
                strokeLinecap="round"
                fill="none"
              />
            ) : null}

            {/* L'année en cours : l'aire douce, la courbe, le point d'aujourd'hui. */}
            {curArea ? <Path d={curArea} fill={`url(#${gradientId})`} /> : null}
            {curLine ? (
              <Path d={curLine} stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            ) : null}
            {curShown && curLast ? (
              <>
                <Circle cx={curLast.x} cy={curLast.y} r={8} fill={color} fillOpacity={0.18} />
                <Circle cx={curLast.x} cy={curLast.y} r={4.2} fill={color} />
              </>
            ) : null}
          </Svg>

          {/* Chiffres de l'échelle (colonne de gauche réservée). */}
          {ticks.map((v) => (
            <Text key={`t-${v}`} style={[styles.scale, { top: yOf(v) - 6, width: PAD_L - 6 }]}>
              {tickLabel(v)}
            </Text>
          ))}
          {/* Mois. */}
          {MONTHS.map((m, i) => (
            <Text key={`m-${i}`} style={[styles.month, { left: xOf(monthStarts[i]) - 6 }]}>
              {m}
            </Text>
          ))}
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
  month: {
    position: 'absolute',
    bottom: 0,
    width: 12,
    textAlign: 'center',
    fontFamily: fonts.monoRegular,
    fontSize: 9,
    color: 'rgba(255,255,255,0.42)',
    includeFontPadding: false,
  },
});
