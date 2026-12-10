import { memo, useCallback, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import useStill from '../../hooks/useStill';
import { TRAIL_DOTS, TRAIL_FADE_IN_MS, TRAIL_FADE_OUT_MS, swipeDirection } from '../../lib/fingerTrailShape';

/**
 * FingerTrail — la traînée du doigt (effet E29, exemple Motion « Cursor : Multi-follow », idée du 09/12/2026).
 *
 * Quatre taches de lumière très douces (dégradé qui finit à 0 : aucun bord) suivent le doigt, chacune avec son
 * propre ressort donc son propre retard. Elles apparaissent quand on pose le doigt et s'effacent doucement quand
 * il part. Elles sont DERRIÈRE le contenu (décor : jamais sur un texte) ; rien ne tourne en boucle ; position
 * et transparence seulement, sur le fil d'interface. Immobile (« Réduire les animations », mode allégé coupé) :
 * pas de taches du tout.
 *
 * Les toucher sont lus par de simples écouteurs `onTouch…` posés sur un conteneur : ils NE prennent PAS le geste
 * (les boutons en dessous restent touchables). Le même suivi sert à détecter un balayage (`onSwipe('next'|'prev')`).
 *
 * Usage :
 *   const trail = useFingerTrail({ colors, onSwipe });
 *   <View style={{ flex: 1 }} {...trail.touchProps}>
 *     <TutorialFrame backdrop={<>{…décor…}{trail.layer}</>} … />
 *   </View>
 * `layer` doit être un décor PLEIN ÉCRAN placé derrière le contenu. Règles pures : lib/fingerTrailShape.js.
 */

const Dot = memo(function Dot({ cfg, color, id, x, y, fade }) {
  const half = cfg.size / 2;
  const style = useAnimatedStyle(() => ({
    opacity: fade.value * cfg.opacity,
    transform: [{ translateX: x.value - half }, { translateY: y.value - half }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.dot, { width: cfg.size, height: cfg.size }, style]}>
      <Svg width={cfg.size} height={cfg.size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity="1" />
            <Stop offset="0.68" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={half} cy={half} r={half} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
});

const pointOf = (native) => {
  const t = (native.changedTouches && native.changedTouches[0]) || (native.touches && native.touches[0]) || native;
  return { x: Number(t.pageX), y: Number(t.pageY) };
};

export default function useFingerTrail({ colors = [], onSwipe, enabled = true } = {}) {
  const still = useStill();
  const active = enabled && !still;
  const fade = useSharedValue(0);
  // Quatre taches : quatre paires de valeurs (nombre de taches fixe, l'ordre des appels ne change jamais).
  const x0 = useSharedValue(0);
  const y0 = useSharedValue(0);
  const x1 = useSharedValue(0);
  const y1 = useSharedValue(0);
  const x2 = useSharedValue(0);
  const y2 = useSharedValue(0);
  const x3 = useSharedValue(0);
  const y3 = useSharedValue(0);
  const xs = [x0, x1, x2, x3];
  const ys = [y0, y1, y2, y3];

  const box = useRef(null);
  const origin = useRef({ x: 0, y: 0 });
  const start = useRef(null);
  const last = useRef({ x: 0, y: 0 });
  const lastFollow = useRef({ x: 0, y: 0 }); // dernier point où les ressorts ont été relancés
  const swipeRef = useRef(onSwipe);
  swipeRef.current = onSwipe;

  const measure = useCallback(() => {
    if (box.current && box.current.measureInWindow) {
      box.current.measureInWindow((px, py) => {
        if (Number.isFinite(px) && Number.isFinite(py)) origin.current = { x: px, y: py };
      });
    }
  }, []);

  const follow = (p, jump) => {
    const lx = p.x - origin.current.x;
    const ly = p.y - origin.current.y;
    for (let i = 0; i < TRAIL_DOTS.length; i++) {
      if (jump) {
        xs[i].value = lx;
        ys[i].value = ly;
      } else {
        const spring = { stiffness: TRAIL_DOTS[i].stiffness, damping: TRAIL_DOTS[i].damping, mass: 1 };
        xs[i].value = withSpring(lx, spring);
        ys[i].value = withSpring(ly, spring);
      }
    }
  };

  const onTouchStart = (e) => {
    const n = e.nativeEvent;
    if (n.touches && n.touches.length > 1) return; // un seul doigt
    const p = pointOf(n);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    start.current = p;
    last.current = p;
    measure();
    if (!active) return;
    // Posées d'emblée sous le doigt si elles étaient éteintes (sinon elles arriveraient de loin).
    lastFollow.current = p;
    follow(p, fade.value < 0.02);
    fade.value = withTiming(1, { duration: TRAIL_FADE_IN_MS });
  };
  const onTouchMove = (e) => {
    const n = e.nativeEvent;
    if (!start.current || (n.touches && n.touches.length > 1)) return;
    const p = pointOf(n);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    last.current = p;
    if (!active) return;
    // Un mouvement de moins de 2 dp ne relance pas les 8 ressorts (le doigt tremble toujours un peu).
    const q = lastFollow.current;
    if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < 2) return;
    lastFollow.current = p;
    follow(p, false);
  };
  const release = (e, cancelled) => {
    const s = start.current;
    start.current = null;
    if (active) fade.value = withTiming(0, { duration: TRAIL_FADE_OUT_MS });
    if (!s || cancelled) return;
    const p = pointOf(e.nativeEvent);
    const end = Number.isFinite(p.x) && Number.isFinite(p.y) ? p : last.current;
    const dir = swipeDirection(end.x - s.x, end.y - s.y);
    if (dir && swipeRef.current) swipeRef.current(dir);
  };

  const touchProps = {
    onTouchStart,
    onTouchMove,
    onTouchEnd: (e) => release(e, false),
    onTouchCancel: (e) => release(e, true),
  };

  const layer = active ? (
    <View ref={box} collapsable={false} onLayout={measure} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {TRAIL_DOTS.map((cfg, i) => (
        <Dot
          key={i}
          cfg={cfg}
          color={colors[i] || colors[0] || '#FFFFFF'}
          id={`ft-trail-${i}`}
          x={xs[i]}
          y={ys[i]}
          fade={fade}
        />
      ))}
    </View>
  ) : null;

  return { touchProps, layer };
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', left: 0, top: 0 },
});
