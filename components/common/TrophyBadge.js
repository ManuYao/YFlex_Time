import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { fonts } from '../../lib/fonts';
import { ART_TINT, TROPHY_ART } from '../../lib/trophyArt';

// Un trophée dessiné (refonte du 22/12/2026, maquette validée par l'utilisateur : « B en rond »).
//
//   - un rond sobre, cerclé du MÉTAL du trophée (bronze, argent, or, platine) ;
//   - derrière, SON dessin (lib/trophyArt.js) : on le reconnaît avant de lire son nom ;
//   - le chiffre (« 30j », « 150 », « 4 ») dans une pastille du métal, posée sur le bas :
//     elle ne cache jamais le dessin ;
//   - pas encore gagné : dessin gris et atténué, cadre éteint, pastille sombre au chiffre du métal ;
//   - secret pas trouvé : rond éteint avec un « ? », aucun dessin.
//
// Pas d'anneau de 60 graduations autour : l'anneau ne revient qu'UNE fois par écran (le grand
// compteur, le platine d'une catégorie), décision du 22/12 (« trop de petits cadrans de montre »).
// ⚠️ Couleurs en hexadécimal OPAQUE dans le SVG (react-native-svg ignore l'alpha d'un rgba()).

export const METAL_COLORS = {
  bronze: ['#CD7F32', '#E8A863'],
  argent: ['#9BA3AE', '#E4E7EC'],
  or: ['#D9A521', '#F7D778'],
  platine: ['#D6D6DC', '#FFFFFF'],
  secret: ['#5A5A5A', '#8A8A8A'],
};

const LOCKED_ART = '#8A8A8A';
const DARK = '#111111';

// Un trophée pas encore gagné se dessine en gris, mais les fonds sombres du dessin restent sombres
// (sinon un calendrier devient un pavé gris).
const isDark = (hex) => {
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length < 7) return false;
  const n = parseInt(hex.slice(1, 7), 16);
  const lum = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  return lum < 60;
};
const tone = (color, locked) => {
  if (!locked || !color || color === 'none') return color;
  return isDark(color) ? color : LOCKED_ART;
};

function Shape({ s, locked }) {
  const common = {
    fill: tone(s.fill, locked) ?? 'none',
    fillOpacity: s.fo,
    stroke: tone(s.stroke, locked),
    strokeOpacity: s.so,
    strokeWidth: s.sw,
    strokeLinecap: s.cap,
    strokeLinejoin: s.join,
    strokeDasharray: s.dash,
    transform: s.tr,
  };
  if (s.t === 'circle') return <Circle cx={s.cx} cy={s.cy} r={s.r} {...common} />;
  if (s.t === 'rect') return <Rect x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} {...common} />;
  if (s.t === 'ellipse') return <Ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...common} />;
  return <Path d={s.d} {...common} />;
}

const ArtLayer = React.memo(function ArtLayer({ art, locked }) {
  const list = TROPHY_ART[art];
  if (!Array.isArray(list)) return null;
  return (
    <G opacity={locked ? 0.32 : 1}>
      {list.map((s, i) => (
        <Shape key={i} s={s} locked={locked} />
      ))}
    </G>
  );
});

function TrophyBadge({ art, metal = 'or', num = '', locked = false, size = 64, glow = false }) {
  const secret = metal === 'secret';
  const off = locked || secret;
  const pal = METAL_COLORS[metal] || METAL_COLORS.or;
  const tint = off ? '#FFFFFF' : ART_TINT[art] || '#FFFFFF';
  // Identifiants SVG partagés par tous les trophées identiques (même dessin, même état).
  const key = `${art || 'none'}-${off ? 0 : 1}`;
  const bgId = `tb-bg-${key}`;
  const clipId = 'tb-clip';
  const glowId = `tb-glow-${metal}`;
  const label = num == null ? '' : String(num);
  const showPill = !secret && label !== '';
  const fontSize = Math.max(9, Math.round(size * 0.15));

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <ClipPath id={clipId}>
            <Circle cx={50} cy={50} r={45} />
          </ClipPath>
          <RadialGradient id={bgId} cx="50%" cy="38%" r="62%">
            <Stop offset="0" stopColor={tint} stopOpacity={off ? 0.07 : 0.42} />
            <Stop offset="1" stopColor={DARK} stopOpacity={1} />
          </RadialGradient>
          {glow && !off ? (
            <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
              <Stop offset="0.8" stopColor={pal[1]} stopOpacity={0.35} />
              <Stop offset="1" stopColor={pal[1]} stopOpacity={0} />
            </RadialGradient>
          ) : null}
        </Defs>
        {glow && !off ? <Circle cx={50} cy={50} r={50} fill={`url(#${glowId})`} /> : null}
        <G clipPath={`url(#${clipId})`}>
          <Rect x={0} y={0} width={100} height={100} fill={`url(#${bgId})`} />
          {secret ? null : <ArtLayer art={art} locked={locked} />}
        </G>
        <Circle
          cx={50}
          cy={50}
          r={45}
          fill="none"
          stroke={off ? '#FFFFFF' : pal[1]}
          strokeOpacity={off ? 0.22 : 1}
          strokeWidth={2.6}
        />
      </Svg>

      {secret ? (
        <View style={styles.center} pointerEvents="none">
          <Text style={[styles.question, { fontSize: Math.round(size * 0.34), lineHeight: Math.round(size * 0.34 * 1.18) }]}>?</Text>
        </View>
      ) : null}

      {showPill ? (
        <View style={styles.pillRow} pointerEvents="none">
          <PillBody pal={pal} locked={locked} fontSize={fontSize} label={label} />
        </View>
      ) : null}
    </View>
  );
}

// La pastille du chiffre : dégradé du métal (gagné) ou sombre au chiffre du métal (pas encore).
function PillBody({ pal, locked, fontSize, label }) {
  const h = Math.round(fontSize * 1.18);
  const padH = Math.round(fontSize * 0.45);
  return (
    <View style={[styles.pill, { height: h + 4, borderRadius: (h + 4) / 2, backgroundColor: locked ? '#1C1C1C' : pal[1] }]}>
      {!locked ? (
        <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 10 10">
          <Defs>
            <LinearGradient id={`tb-pill-${pal[0].slice(1)}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={pal[1]} stopOpacity={1} />
              <Stop offset="1" stopColor={pal[0]} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={10} height={10} fill={`url(#tb-pill-${pal[0].slice(1)})`} />
        </Svg>
      ) : null}
      <Text
        numberOfLines={1}
        style={[styles.pillText, { fontSize, lineHeight: h, paddingHorizontal: padH, color: locked ? pal[1] : '#0A0A0A' }]}
      >
        {label}
      </Text>
    </View>
  );
}

export default React.memo(TrophyBadge);

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  question: {
    fontFamily: fonts.display,
    color: '#8A8A8A',
    textAlign: 'center',
  },
  pillRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  pill: {
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#0B0B0B',
    justifyContent: 'center',
  },
  pillText: {
    fontFamily: fonts.display,
    textAlign: 'center',
  },
});
