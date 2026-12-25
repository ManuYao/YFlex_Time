import { memo, useId, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

const PAD = 5; // le point final (rayon 3,2) ne doit pas être rogné par le bord
const MIN_SPAN_KG = 2; // une charge qui ne bouge pas reste une ligne presque plate
const DAY_MS = 86400000;

const dayNum = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

/**
 * Mini-courbe d'une charge, SANS texte ni repère : un seul tracé et un point final. C'est la version
 * légère de LoadChart, faite pour être répétée (fiche d'un bloc, liste de la feuille Évolution) sans
 * alourdir la page : une `Svg` de deux éléments, aucune animation. Les points sont placés selon la DATE.
 *
 * `points` : { day: 'AAAA-MM-JJ', weight }, du plus ancien au plus récent (lib/loadSeriesShape.js,
 * `chartPoints`). `color` : hex opaque (pas de rgba dans react-native-svg). Moins de 2 points : rien.
 * `fill` : une aire douce sous la courbe, de la couleur du trait, qui s'éteint à 0 vers le bas (jamais de bord net).
 */
function MiniCurve({ points, color = '#FFFFFF', height = 32, fill = false, style }) {
  const [width, setWidth] = useState(0);
  const gradId = `mc${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const n = points ? points.length : 0;

  let drawing = null;
  if (n >= 2 && width > 0) {
    const ws = points.map((p) => p.weight);
    const lo = Math.min(...ws);
    const hi = Math.max(...ws);
    const span = Math.max(MIN_SPAN_KG, hi - lo);
    const yMin = (lo + hi) / 2 - span / 2;
    const d0 = dayNum(points[0].day);
    const dSpan = Math.max(1, dayNum(points[n - 1].day) - d0);
    const plotW = width - PAD * 2;
    const plotH = height - PAD * 2;
    const xy = points.map((p) => ({
      x: PAD + ((dayNum(p.day) - d0) / dSpan) * plotW,
      y: PAD + plotH - ((p.weight - yMin) / span) * plotH,
    }));
    const d = xy.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const last = xy[n - 1];
    drawing = (
      <Svg width={width} height={height}>
        {fill ? (
          <>
            <Defs>
              <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.26} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={`${d} L${last.x.toFixed(1)} ${height} L${xy[0].x.toFixed(1)} ${height} Z`} fill={`url(#${gradId})`} />
          </>
        ) : null}
        <Path d={d} stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Circle cx={last.x} cy={last.y} r={3.2} fill={color} />
      </Svg>
    );
  }

  return (
    <View
      style={[{ height }, style]}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w !== width) setWidth(w);
      }}
    >
      {drawing}
    </View>
  );
}

export default memo(MiniCurve);
