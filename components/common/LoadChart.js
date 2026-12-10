import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { fonts } from '../../lib/fonts';
import { formatDayShort, formatLoad } from '../../lib/loadSeriesShape';

// Marge de gauche RÉSERVÉE aux chiffres de l'échelle (« 62,5 kg ») : une courbe qui monte commence
// en bas à gauche et passerait sinon sur le texte.
const PAD_L = 46;
const PAD_R = 14; // l'anneau du dernier point (rayon 11) ne doit pas être rogné par le bord
const PAD_TOP = 14;
const PAD_BOTTOM = 10;
// Écart minimal affiché sur l'axe vertical : une charge qui ne bouge pas reste une ligne plate
// au lieu de grossir un écart de 500 grammes.
const MIN_SPAN_KG = 5;
const DAY_MS = 86400000;
const YEAR_SPAN_DAYS = 300;

const dayNum = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

/**
 * Courbe d'évolution d'une charge (ou d'une force estimée) : un point par séance, placés selon
 * la DATE (deux séances espacées d'un mois sont plus éloignées que deux séances de la semaine),
 * un anneau sur chaque PALIER (la charge a monté par rapport à la séance d'avant), le dernier
 * point en évidence. Même dessin que WeightChart ; SVG maison, textes en `<Text>` posés par-dessus.
 *
 * `points` : { day: 'AAAA-MM-JJ', weight }, du plus ancien au plus récent (lib/loadSeriesShape.js).
 * `color` : hex opaque (pas de rgba dans react-native-svg) ; `gradientId` : unique par graphique
 * affiché en même temps.
 */
export default function LoadChart({ points, height = 130, color = '#FFFFFF', gradientId = 'loadArea' }) {
  const [width, setWidth] = useState(0);
  const n = points.length;
  if (n === 0) return null;

  const ws = points.map((p) => p.weight);
  const lo = Math.min(...ws);
  const hi = Math.max(...ws);
  const mid = (lo + hi) / 2;
  const span = Math.max(MIN_SPAN_KG, hi - lo);
  const yMin = mid - span / 2;
  const d0 = dayNum(points[0].day);
  const d1 = dayNum(points[n - 1].day);
  const dSpan = Math.max(1, d1 - d0);
  const withYear = d1 - d0 > YEAR_SPAN_DAYS;

  const plotW = Math.max(0, width - PAD_L - PAD_R);
  const plotH = height - PAD_TOP - PAD_BOTTOM;
  const xy = points.map((p, i) => ({
    x: PAD_L + (n === 1 ? plotW / 2 : ((dayNum(p.day) - d0) / dSpan) * plotW),
    y: PAD_TOP + plotH - ((p.weight - yMin) / span) * plotH,
    step: i > 0 && p.weight > points[i - 1].weight,
    day: p.day,
  }));

  const line = xy.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area =
    n > 1 ? `${line} L${xy[n - 1].x.toFixed(1)} ${height - PAD_BOTTOM} L${xy[0].x.toFixed(1)} ${height - PAD_BOTTOM} Z` : '';
  const last = xy[n - 1];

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
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.22} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {/* Repères horizontaux discrets : haut et bas de la plage. */}
            <Path
              d={`M${PAD_L} ${PAD_TOP} H${width - PAD_R} M${PAD_L} ${PAD_TOP + plotH} H${width - PAD_R}`}
              stroke="#FFFFFF"
              strokeOpacity={0.1}
              strokeWidth={1}
              strokeDasharray="3 5"
            />
            {area ? <Path d={area} fill={`url(#${gradientId})`} /> : null}
            {n > 1 ? (
              <Path d={line} stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            ) : null}
            {xy.slice(0, -1).map((p) => (
              <Circle key={p.day} cx={p.x} cy={p.y} r={2.6} fill={color} fillOpacity={0.55} />
            ))}
            {/* Paliers : un anneau autour du point où la charge a monté. */}
            {xy.slice(0, -1).map((p) =>
              p.step ? (
                <Circle key={`s${p.day}`} cx={p.x} cy={p.y} r={6} fill="none" stroke={color} strokeOpacity={0.7} strokeWidth={1.4} />
              ) : null
            )}
            {last.step ? (
              <Circle cx={last.x} cy={last.y} r={11} fill="none" stroke={color} strokeOpacity={0.5} strokeWidth={1.4} />
            ) : null}
            <Circle cx={last.x} cy={last.y} r={8} fill={color} fillOpacity={0.18} />
            <Circle cx={last.x} cy={last.y} r={4.2} fill={color} />
          </Svg>

          <Text style={[styles.scale, { top: 0 }]}>{`${formatLoad(hi)} kg`}</Text>
          <Text style={[styles.scale, { top: height - PAD_BOTTOM - 12 }]}>{`${formatLoad(lo)} kg`}</Text>
          <View style={styles.dates}>
            <Text style={styles.date}>{formatDayShort(points[0].day, withYear)}</Text>
            {n > 1 ? <Text style={styles.date}>{formatDayShort(points[n - 1].day, withYear)}</Text> : null}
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
