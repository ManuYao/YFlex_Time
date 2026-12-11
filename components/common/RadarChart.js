import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { fonts } from '../../lib/fonts';
import { closedPath, labelSide, linePath, polar, radarPoints } from '../../lib/curvePaths';

const RINGS = 4;
const LABEL_W = 64;
const LABEL_H = 14;
const LABEL_GAP = 7; // entre le bout d'une branche et son libellé
const SIDE_ROOM = LABEL_W - 6; // place laissée à gauche et à droite pour les libellés
const TOP_ROOM = LABEL_H + LABEL_GAP + 4;

/**
 * Radar (toile d'araignée) : une branche par axe, un polygone par série. SVG maison, les libellés
 * sont des `<Text>` posés autour (jamais de `<Text>` SVG avec les polices maison) et leur place est
 * RÉSERVÉE : la toile se rétrécit pour qu'aucun libellé ne passe sur elle ni sur un autre.
 *
 * `axes` : [{ id, short }] ; `series` : [{ id, color (hex), values (0 à scaleMax), dashed? }], la
 * première série est la vedette (remplie, avec ses points). `scaleMax` : valeur du cercle extérieur.
 */
export default function RadarChart({ axes, series, scaleMax, height = 280 }) {
  const [width, setWidth] = useState(0);
  const n = axes.length;

  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.max(0, Math.min(width / 2 - SIDE_ROOM, height / 2 - TOP_ROOM));

  return (
    <View
      style={{ height }}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w !== width) setWidth(w);
      }}
    >
      {width > 0 && radius > 20 && n >= 3 ? (
        <>
          <Svg width={width} height={height}>
            {/* Cercles : des polygones à n côtés, le dernier (extérieur) un peu plus visible. */}
            {Array.from({ length: RINGS }, (_, k) => {
              const r = (radius * (k + 1)) / RINGS;
              const pts = axes.map((_a, i) => polar(cx, cy, r, i, n));
              return (
                <Path
                  key={`ring-${k}`}
                  d={closedPath(pts)}
                  stroke="#FFFFFF"
                  strokeOpacity={k === RINGS - 1 ? 0.22 : 0.09}
                  strokeWidth={1}
                  fill="none"
                />
              );
            })}
            {/* Branches. */}
            <Path
              d={axes.map((_a, i) => linePath([{ x: cx, y: cy }, polar(cx, cy, radius, i, n)])).join(' ')}
              stroke="#FFFFFF"
              strokeOpacity={0.12}
              strokeWidth={1}
              fill="none"
            />
            {/* Les séries : la dernière dessinée d'abord (la vedette reste au-dessus). */}
            {series
              .map((s, idx) => ({ s, idx }))
              .reverse()
              .map(({ s, idx }) => {
                const pts = radarPoints(s.values, cx, cy, radius, scaleMax);
                const star = idx === 0;
                return (
                  <Path
                    key={s.id}
                    d={closedPath(pts)}
                    fill={s.color}
                    fillOpacity={star ? 0.2 : 0.06}
                    stroke={s.color}
                    strokeOpacity={star ? 1 : 0.7}
                    strokeWidth={star ? 2.2 : 1.6}
                    strokeDasharray={s.dashed ? '5 5' : undefined}
                    strokeLinejoin="round"
                  />
                );
              })}
            {series[0]
              ? radarPoints(series[0].values, cx, cy, radius, scaleMax).map((p, i) => (
                  <Circle key={`dot-${axes[i].id}`} cx={p.x} cy={p.y} r={3.2} fill={series[0].color} />
                ))
              : null}
          </Svg>

          {axes.map((a, i) => {
            const p = polar(cx, cy, radius + LABEL_GAP, i, n);
            const side = labelSide(i, n);
            const left = side.h === 'left' ? p.x : side.h === 'right' ? p.x - LABEL_W : p.x - LABEL_W / 2;
            const top = side.v === 'above' ? p.y - LABEL_H : side.v === 'below' ? p.y : p.y - LABEL_H / 2;
            return (
              <Text
                key={`label-${a.id}`}
                numberOfLines={1}
                style={[styles.label, { left, top, width: LABEL_W, textAlign: side.h === 'left' ? 'left' : side.h === 'right' ? 'right' : 'center' }]}
              >
                {a.short}
              </Text>
            );
          })}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    position: 'absolute',
    height: LABEL_H,
    fontFamily: fonts.sansSemibold,
    fontSize: 11.5,
    lineHeight: LABEL_H,
    color: 'rgba(255,255,255,0.7)',
    includeFontPadding: false,
  },
});
