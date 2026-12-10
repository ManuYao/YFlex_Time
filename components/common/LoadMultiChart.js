import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { fonts } from '../../lib/fonts';
import { formatDayShort, formatLoad } from '../../lib/loadSeriesShape';

// Mêmes marges que LoadChart : la courbe ne passe jamais sur les chiffres de l'échelle.
const PAD_L = 46;
const PAD_R = 14;
const PAD_TOP = 14;
const PAD_BOTTOM = 10;
// Écart minimal de l'axe vertical : une petite variation ne devient pas une grande montagne.
const MIN_SPAN_KG = 5;
const DAY_MS = 86400000;

const dayNum = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

const signed = (n) => (n > 0 ? `+${formatLoad(n)} kg` : n < 0 ? `−${formatLoad(Math.abs(n))} kg` : '0 kg');

/**
 * Plusieurs courbes d'évolution sur un même graphique (carte « aujourd'hui » du Profil).
 * Chaque courbe est exprimée en ÉCART par rapport à son premier point (`rel`) : toutes partent de
 * zéro, donc on les compare même quand les charges n'ont rien à voir (5 kg et 80 kg). La ligne de
 * zéro est tracée ; le dernier point de chaque courbe (aujourd'hui) est mis en évidence.
 *
 * `curves` : [{ key, color (hex opaque, pas de rgba dans react-native-svg), points: [{ day, rel }] }].
 * Même dessin que LoadChart ; SVG maison, textes en `<Text>` posés par-dessus.
 */
export default function LoadMultiChart({ curves, height = 130 }) {
  const [width, setWidth] = useState(0);
  const all = curves.flatMap((c) => c.points);
  if (all.length === 0) return null;

  const rels = all.map((p) => p.rel);
  const lo = Math.min(0, ...rels);
  const hi = Math.max(0, ...rels);
  const span = Math.max(MIN_SPAN_KG, hi - lo);
  const mid = (lo + hi) / 2;
  const yMin = mid - span / 2;
  const yMax = mid + span / 2;
  const days = all.map((p) => dayNum(p.day));
  const d0 = Math.min(...days);
  const d1 = Math.max(...days);
  const dSpan = Math.max(1, d1 - d0);

  const plotW = Math.max(0, width - PAD_L - PAD_R);
  const plotH = height - PAD_TOP - PAD_BOTTOM;
  const yOf = (rel) => PAD_TOP + plotH - ((rel - yMin) / span) * plotH;
  const xOf = (day) => PAD_L + ((dayNum(day) - d0) / dSpan) * plotW;
  const zeroY = yOf(0);

  const drawn = curves.map((c) => {
    const xy = c.points.map((p) => ({ x: xOf(p.day), y: yOf(p.rel), day: p.day }));
    const line = xy.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    return { key: c.key, color: c.color, xy, line };
  });

  return (
    <View
      style={{ height: height + 20 }}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w !== width) setWidth(w);
      }}
    >
      {width > 0 ? (
        <>
          <Svg width={width} height={height}>
            {/* Haut et bas de la plage, discrets, puis la ligne de zéro un peu plus visible. */}
            <Path
              d={`M${PAD_L} ${PAD_TOP} H${width - PAD_R} M${PAD_L} ${PAD_TOP + plotH} H${width - PAD_R}`}
              stroke="#FFFFFF"
              strokeOpacity={0.1}
              strokeWidth={1}
              strokeDasharray="3 5"
            />
            <Path d={`M${PAD_L} ${zeroY.toFixed(1)} H${width - PAD_R}`} stroke="#FFFFFF" strokeOpacity={0.28} strokeWidth={1} />
            {drawn.map((c) => (
              <Path
                key={c.key}
                d={c.line}
                stroke={c.color}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
            {drawn.map((c) =>
              c.xy.slice(0, -1).map((p) => <Circle key={`${c.key}-${p.day}`} cx={p.x} cy={p.y} r={2.6} fill={c.color} fillOpacity={0.55} />)
            )}
            {drawn.map((c) => {
              const last = c.xy[c.xy.length - 1];
              return (
                <G key={`end-${c.key}`}>
                  <Circle cx={last.x} cy={last.y} r={8} fill={c.color} fillOpacity={0.18} />
                  <Circle cx={last.x} cy={last.y} r={4.2} fill={c.color} />
                </G>
              );
            })}
          </Svg>

          <Text style={[styles.scale, { top: 0 }]}>{signed(Math.round(yMax * 10) / 10)}</Text>
          <Text style={[styles.scale, { top: height - PAD_BOTTOM - 12 }]}>{signed(Math.round(yMin * 10) / 10)}</Text>
          <View style={styles.dates}>
            <Text style={styles.date}>{formatDayShort(new Date(d0 * DAY_MS).toISOString().slice(0, 10))}</Text>
            <Text style={styles.date}>Aujourd’hui</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scale: {
    position: 'absolute',
    left: 0,
    fontFamily: fonts.monoRegular,
    fontSize: 9,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.42)',
    includeFontPadding: false,
  },
  dates: {
    position: 'absolute',
    left: PAD_L,
    right: PAD_R,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  date: {
    fontFamily: fonts.monoRegular,
    fontSize: 9,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.42)',
    includeFontPadding: false,
  },
});
