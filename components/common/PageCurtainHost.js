import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { router, usePathname } from 'expo-router';

import { useLightLevel } from '../../lib/lightMode';
import { MOTION, resolveCurtain } from '../../lib/motionRules';
import { installCurtainBackHandler, noteCurtainPath, setCurtainEnabled, subscribeCurtain } from '../../lib/pageCurtain';
import { bladeGeometry, curtainTones, hrefToPath } from '../../lib/pageCurtainShape';

// La courbe de la planche validée (cubic-bezier(.45, 0, .55, 1)), pour la couverture comme pour la sortie.
const EASE = Easing.bezier(0.45, 0, 0.55, 1);

/**
 * RIDEAU EN BIAIS entre les pages (lot 5, 09/12/2026) : la lame qui couvre l'écran pendant que la page change derrière.
 * Monté UNE fois dans app/_layout.js ; ne rend RIEN tant qu'aucune transition n'est en cours (aucune animation
 * permanente). Le déroulé et ses minuteries vivent dans lib/pageCurtain.js ; ici on ne fait que dessiner :
 * un polygone SVG (`react-native-svg`, un seul tracé uni, comme la planche) glissé par `transform` sur le fil d'interface.
 * Pendant la transition la lame avale les appuis (jamais deux navigations à la fois).
 */
export default function PageCurtainHost() {
  const { width: W, height: H } = useWindowDimensions();
  const reduced = useReducedMotion();
  const level = useLightLevel();
  const pathname = usePathname();
  const cfg = MOTION.curtain;

  const allowed = resolveCurtain({ reduced, level }).animate;
  useEffect(() => {
    setCurtainEnabled(allowed);
  }, [allowed]);

  useEffect(() => {
    noteCurtainPath(hrefToPath(pathname));
  }, [pathname]);

  useEffect(() => installCurtainBackHandler(router), []);

  const geo = useMemo(
    () => bladeGeometry(W, H, { lean: cfg.lean, widthFactor: cfg.widthFactor }),
    [W, H, cfg.lean, cfg.widthFactor]
  );
  const geoRef = useRef(geo);
  geoRef.current = geo;

  const [visible, setVisible] = useState(false);
  const [color, setColor] = useState('#E6E6E6');
  const tx = useSharedValue(-5000);

  useEffect(
    () =>
      subscribeCurtain((e) => {
        const g = geoRef.current;
        if (e.type === 'cover') {
          setColor(e.color);
          tx.value = g.txIn;
          tx.value = withTiming(g.txFull, { duration: e.ms, easing: EASE });
          setVisible(true);
        } else if (e.type === 'exit') {
          tx.value = withTiming(g.txOut, { duration: e.ms, easing: EASE });
        } else if (e.type === 'idle') {
          setVisible(false);
        }
      }),
    [tx]
  );

  const tone = useMemo(() => curtainTones(color), [color]);
  const bladeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));

  if (!visible) return null;
  return (
    <View pointerEvents="auto" style={[StyleSheet.absoluteFill, styles.root]}>
      <Animated.View pointerEvents="none" style={[styles.blade, { width: geo.svgW, height: H }, bladeStyle]}>
        <Svg width={geo.svgW} height={H}>
          <Defs>
            {/* Fond de l'app : gris très sombre teinté de la couleur de la page (jamais l'aplat vif d'avant). */}
            <LinearGradient id="cBase" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={tone.deep} />
              <Stop offset="0.7" stopColor={tone.mid} />
              <Stop offset="1" stopColor={tone.edge} />
            </LinearGradient>
            {/* Brume : la lueur de la couleur monte du bas et du haut, comme le fond des écrans. */}
            <LinearGradient id="cMist" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity="0.22" />
              <Stop offset="0.45" stopColor={color} stopOpacity="0" />
              <Stop offset="1" stopColor={color} stopOpacity="0.28" />
            </LinearGradient>
          </Defs>
          <Polygon points={geo.points} fill="url(#cBase)" />
          <Polygon points={geo.points} fill="url(#cMist)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Au-dessus des écrans et des fenêtres de l'app, sous l'intro (1000) et l'écran de blocage.
  root: { zIndex: 800, overflow: 'hidden' },
  blade: { position: 'absolute', top: 0, left: 0 },
});
