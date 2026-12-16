import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, LinearGradient as SvgGradient, Line, Path, Rect, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';

import { BAR, GOLD, GRID, TONES } from '../../lib/analysisLook';
import { barHeight } from '../../lib/analysisBig';
import { fonts } from '../../lib/fonts';
import { withAlpha } from '../../lib/phase-colors';

// Les graphiques de l'Analyse avancée « en grand » (maquette validée le 15/12/2026). Tout est dessiné en vues et en SVG
// maison, jamais de bibliothèque. Règles : UN seul point mis en avant par graphique (le reste en retrait), pas de rgba()
// dans le SVG (hex + opacité), aucun texte posé sur un autre (chaque repère a sa zone), couleurs et traits tirés de
// lib/analysisLook.js. La géométrie vient de lib/analysisBig.js (pure, testée) : ici on ne fait que dessiner.

const WHITE = '#FFFFFF';
// Une baisse se dessine en orange (le ton « − » de l'Analyse avancée, lib/analysisLook.js TONES.down), jamais en rouge.
const DROP = TONES.down.fg;
const TICK = { fontFamily: fonts.monoRegular, fontSize: 10, color: 'rgba(255,255,255,0.4)' };

/** Donne sa largeur réelle au dessin (`children(width)`), sans jamais lire la taille de l'écran en constante. */
export function Measured({ height, children, style }) {
  const [w, setW] = useState(0);
  return (
    <View
      style={[{ height }, style]}
      onLayout={(e) => {
        const x = Math.round(e.nativeEvent.layout.width);
        if (x !== w) setW(x);
      }}
    >
      {w > 0 ? children(w) : null}
    </View>
  );
}

// ───────────────────────── Anneau de 60 graduations ─────────────────────────

/** L'anneau signature de l'app : 60 graduations, `ticks.on` allumées en or, le reste éteint. `children` = le centre. */
export function TickRing({ size = 240, ticks, children }) {
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Path d={ticks.off} stroke={WHITE} strokeOpacity={0.16} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d={ticks.on} stroke={GOLD} strokeWidth={3} strokeLinecap="round" fill="none" />
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

// ───────────────────────── Barres ─────────────────────────

const barColors = (kind) => {
  if (kind === 'hot') return [GOLD, withAlpha(GOLD, 0.62)];
  if (kind === 'record') return [withAlpha(WHITE, BAR.recordTop), withAlpha(WHITE, BAR.recordBottom)];
  return [withAlpha(GOLD, BAR.dimTop), withAlpha(GOLD, BAR.dimBottom)];
};

/** Une ligne pointillée horizontale (moyenne), dessinée en SVG : un trait pointillé de vue se coupe sur Android. */
function DashLine({ color = WHITE, opacity = GRID.diag }) {
  return (
    <Measured height={2}>
      {(w) => (
        <Svg width={w} height={2}>
          <Line x1={0} y1={1} x2={w} y2={1} stroke={color} strokeOpacity={opacity} strokeWidth={1.2} strokeDasharray="3 5" />
        </Svg>
      )}
    </Measured>
  );
}

/**
 * Barres verticales. `bars` : [{ key, value, ghost, text, label, kind: 'hot' | 'record' | 'dim' }]. `hot` = LA barre mise
 * en avant (or plein) ; `record` = la meilleure du passé (blanc) ; `dim` = le reste, en retrait. `ghost` = valeur projetée
 * (contour pointillé derrière la barre). `avg` : trait pointillé de moyenne (sa légende se pose SOUS le graphique avec `Key`,
 * jamais un texte par-dessus les barres) ; elle passe DERRIÈRE les barres.
 */
export function BarsChart({ bars, max, height = 156, avg = null, radius = 14, barMax = null }) {
  const top = barMax || height;
  return (
    <View>
      <View style={[styles.slotRow, { height: top + 26 }]}>
        {avg !== null && max > 0 ? (
          <View style={[styles.avg, { bottom: barHeight(avg, max, top) }]} pointerEvents="none">
            <DashLine />
          </View>
        ) : null}
        {bars.map((b) => {
          const h = barHeight(b.value, max, top);
          const gh = b.ghost ? barHeight(b.ghost, max, top) : 0;
          const wrapH = Math.max(h, gh);
          return (
            <View key={b.key} style={styles.slot}>
              {b.text ? (
                <Text style={[styles.barValue, b.kind === 'hot' && styles.barValueHot]} numberOfLines={1}>
                  {b.text}
                </Text>
              ) : null}
              <View style={[styles.barWrap, { height: wrapH, borderRadius: radius }]}>
                {b.ghost ? <View style={[styles.ghost, { height: gh, borderRadius: radius }]} /> : null}
                <LinearGradient colors={barColors(b.kind)} style={[styles.bar, { height: h, borderRadius: radius }]} />
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.labelRow}>
        {bars.map((b) => (
          <Text key={b.key} style={[styles.barLabel, b.kind === 'hot' && styles.barLabelHot]} numberOfLines={1}>
            {b.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Barres horizontales fines (une par format) : la plus longue est pleine, les autres proportionnelles. */
export function HBars({ rows }) {
  return (
    <View style={styles.hRows}>
      {rows.map((r) => (
        <View key={r.id}>
          <View style={styles.hHead}>
            <View style={styles.hName}>
              <View style={[styles.hDot, { backgroundColor: r.color }]} />
              <Text style={styles.hLabel} numberOfLines={1}>
                {r.label}
              </Text>
            </View>
            <Text style={styles.hValue}>{r.text}</Text>
          </View>
          <View style={styles.hTrack}>
            <View style={[styles.hFill, { width: `${r.w}%`, backgroundColor: r.color }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

// ───────────────────────── Anneau de parts ─────────────────────────

export function DonutBig({ arcs, size = 230, stroke = 26, children }) {
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 230 230">
        {arcs.map((a) => (
          <Path key={a.id} d={a.d} stroke={a.color} strokeWidth={stroke} strokeLinecap="butt" fill="none" />
        ))}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

// ───────────────────────── Nuage de points ─────────────────────────

const AxisLabels = ({ yt, xt, H, W }) => (
  <>
    {yt.map((t) => (
      <Text key={`y${t.text}`} style={[TICK, styles.tickY, { top: Number(t.top) }]}>
        {t.text}
      </Text>
    ))}
    {xt.map((t, i) => (
      <Text key={`x${i}`} style={[TICK, styles.tickX, { left: Number(t.left), top: H - 20, textAlign: t.align || 'center', color: t.hot ? GOLD : TICK.color }]}>
        {t.text}
      </Text>
    ))}
  </>
);

export function ScatterBig({ geo, colors }) {
  return (
    <View style={{ width: geo.W, height: geo.H }}>
      <Svg width={geo.W} height={geo.H}>
        <Path d={geo.grid} stroke={WHITE} strokeOpacity={GRID.line} strokeWidth={1} />
        <Path d={geo.base} stroke={WHITE} strokeOpacity={GRID.base} strokeWidth={1} />
        <Path d={geo.diag} stroke={WHITE} strokeOpacity={GRID.diag} strokeWidth={1.2} strokeDasharray="3 5" fill="none" />
        {geo.halo ? <Path d={geo.halo} fill={colors.mix || GOLD} fillOpacity={0.22} /> : null}
        {geo.dots.map((d) => (
          <Path key={d.id} d={d.d} fill={colors[d.id] || WHITE} fillOpacity={0.88} />
        ))}
        {geo.trend ? <Path d={geo.trend} stroke={WHITE} strokeWidth={1.8} strokeLinecap="round" fill="none" /> : null}
      </Svg>
      <AxisLabels yt={geo.yt} xt={geo.xt} H={geo.H} W={geo.W} />
    </View>
  );
}

// ───────────────────────── Courbes par format ─────────────────────────

export function LinesBig({ geo }) {
  const a = geo.active;
  return (
    <View style={{ width: geo.W, height: geo.H }}>
      <Svg width={geo.W} height={geo.H}>
        <Defs>
          <SvgGradient id="lineArea" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={a.color} stopOpacity={0.32} />
            <Stop offset="1" stopColor={a.color} stopOpacity={0} />
          </SvgGradient>
        </Defs>
        <Path d={geo.grid} stroke={WHITE} strokeOpacity={GRID.line} strokeWidth={1} />
        <Path d={geo.base} stroke={WHITE} strokeOpacity={GRID.base} strokeWidth={1} />
        {geo.others.map((o) => (
          <Path key={o.id} d={o.d} stroke={o.color} strokeOpacity={0.4} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ))}
        <Path d={a.area} fill="url(#lineArea)" />
        <Path d={a.d} stroke={a.color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Les passages où ça baisse : la même courbe, en orange, coupée aux bornes de chaque baisse (a.drops : x0 → x1). */}
        {a.drops && a.drops.length ? (
          <>
            <Defs>
              {a.drops.map((r, i) => (
                <ClipPath key={`c${i}`} id={`linesDrop${i}`}>
                  <Rect x={Number(r.x0)} y={0} width={Math.max(0, Number(r.x1) - Number(r.x0))} height={geo.H} />
                </ClipPath>
              ))}
            </Defs>
            {a.drops.map((r, i) => (
              <Path key={`p${i}`} d={a.d} clipPath={`url(#linesDrop${i})`} stroke={DROP} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            ))}
          </>
        ) : null}
        <Path d={a.halo} fill={a.color} fillOpacity={0.24} />
        <Path d={a.peak} fill={WHITE} />
      </Svg>
      <View style={[styles.pill, { left: Number(geo.pill.left), top: Number(geo.pill.top) }]}>
        <Text style={styles.pillText}>{String(a.peakValue)}</Text>
      </View>
      <AxisLabels yt={geo.yt} xt={geo.xt} H={geo.H} W={geo.W} />
    </View>
  );
}

// ───────────────────────── Cumul de l'année ─────────────────────────

export function CumulBig({ view }) {
  return (
    <View style={{ width: view.W, height: view.H }}>
      <Svg width={view.W} height={view.H}>
        <Defs>
          <SvgGradient id="cumArea" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={GOLD} stopOpacity={0.3} />
            <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
          </SvgGradient>
        </Defs>
        <Path d={view.grid} stroke={WHITE} strokeOpacity={GRID.line} strokeWidth={1} />
        <Path d={view.base} stroke={WHITE} strokeOpacity={GRID.base} strokeWidth={1} />
        {view.area ? <Path d={view.area} fill="url(#cumArea)" /> : null}
        {view.proj ? <Path d={view.proj} stroke={GOLD} strokeOpacity={0.7} strokeWidth={2} strokeDasharray="4 6" strokeLinecap="round" fill="none" /> : null}
        {view.line ? <Path d={view.line} stroke={GOLD} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
        {view.projEnd ? <Path d={view.projEnd} stroke={GOLD} strokeOpacity={0.8} strokeWidth={1.6} fill="none" /> : null}
        <Path d={view.halo} fill={GOLD} fillOpacity={0.24} />
        <Path d={view.end} fill={GOLD} />
      </Svg>
      {view.projLabel ? (
        <Text style={[styles.projLabel, { top: Number(view.projLabel.top) }]}>{view.projLabel.text}</Text>
      ) : null}
      <AxisLabels yt={view.yt} xt={view.xt.map((t) => ({ ...t, left: t.left, align: 'center' }))} H={view.H} W={view.W} />
    </View>
  );
}

// ───────────────────────── Radar ─────────────────────────

export function RadarBig({ geo }) {
  return (
    <View style={{ width: geo.W, height: geo.H }}>
      <Svg width={geo.W} height={geo.H}>
        <Path d={geo.grid} stroke={WHITE} strokeOpacity={0.1} strokeWidth={1} fill="none" />
        <Path d={geo.spokes} stroke={WHITE} strokeOpacity={0.08} strokeWidth={1} />
        {geo.before ? <Path d={geo.before} stroke={WHITE} strokeOpacity={0.5} strokeWidth={1.4} strokeDasharray="3 5" fill="none" strokeLinejoin="round" /> : null}
        <Path d={geo.now} fill={GOLD} fillOpacity={0.2} stroke={GOLD} strokeWidth={2.4} strokeLinejoin="round" />
        <Path d={geo.dots} fill={GOLD} />
      </Svg>
      {geo.labels.map((l, i) => (
        <Text key={i} style={[styles.radarLabel, { left: Number(l.left), top: Number(l.top), width: l.width, textAlign: l.align }]} numberOfLines={1}>
          {l.text}
        </Text>
      ))}
    </View>
  );
}

// ───────────────────────── Petites légendes ─────────────────────────

/** Un repère de légende : un trait (plein ou pointillé) ou un point, et son mot. */
export function Key({ color = WHITE, label, kind = 'dot', dashed = false, glyph = '', hint }) {
  return (
    <View style={styles.key} accessible={!!hint} accessibilityLabel={hint}>
      {kind === 'sign' ? (
        // Un signe (+ / −) dans une pastille de la couleur du ton, à la place d'une phrase (demande du 16/12/2026).
        <View style={[styles.keySign, { backgroundColor: withAlpha(color, 0.18) }]}>
          <Text style={[styles.keySignText, { color }]}>{glyph}</Text>
        </View>
      ) : kind === 'line' ? (
        <Svg width={22} height={6}>
          <Line x1={1} y1={3} x2={21} y2={3} stroke={color} strokeWidth={dashed ? 1.6 : 2} strokeOpacity={dashed ? 0.6 : 1} strokeDasharray={dashed ? '3 4' : undefined} strokeLinecap="round" />
        </Svg>
      ) : (
        <View style={[styles.keyDot, { backgroundColor: color }]} />
      )}
      {label ? (
        <Text style={styles.keyLabel} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // Barres
  slotRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  slot: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end' },
  barWrap: { width: '100%', maxWidth: 64, justifyContent: 'flex-end' },
  bar: { width: '100%' },
  ghost: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(240,201,84,0.5)',
  },
  barValue: { fontFamily: fonts.monoBold, fontSize: 12, lineHeight: 18, color: 'rgba(255,255,255,0.62)', marginBottom: 4 },
  barValueHot: { color: GOLD },
  avg: { position: 'absolute', left: 0, right: 0 },
  labelRow: { flexDirection: 'row', gap: 12, marginTop: 10 },
  barLabel: { flex: 1, minWidth: 0, textAlign: 'center', fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 1, color: 'rgba(255,255,255,0.45)' },
  barLabelHot: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.monoBold },
  // Barres horizontales
  hRows: { gap: 18 },
  hHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  hName: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  hDot: { width: 8, height: 8, borderRadius: 4 },
  hLabel: { fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  hValue: { fontFamily: fonts.monoBold, fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  hTrack: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.06)', overflow: 'hidden' },
  hFill: { height: 10, borderRadius: 5 },
  // Axes
  tickY: { position: 'absolute', left: 0, width: 24, textAlign: 'right' },
  tickX: { position: 'absolute', width: 48 },
  // Courbes
  pill: { position: 'absolute', minWidth: 44, height: 24, borderRadius: 12, paddingHorizontal: 8, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: fonts.monoBold, fontSize: 12, lineHeight: 16, color: '#0A0A0A' },
  projLabel: { position: 'absolute', right: 0, fontFamily: fonts.monoBold, fontSize: 11, color: GOLD },
  // Radar
  radarLabel: { position: 'absolute', fontFamily: fonts.sansSemibold, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.78)' },
  // Légende
  key: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  keyDot: { width: 9, height: 9, borderRadius: 5 },
  keySign: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  keySignText: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 16, includeFontPadding: false },
  keyLabel: { fontFamily: fonts.sansSemibold, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.7)' },
});
