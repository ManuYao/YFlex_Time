import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useLightLevel } from '../../lib/lightMode';
import { MOTION, WIPE_RAMP, resolveShimmer } from '../../lib/motionRules';

/**
 * Squelette de chargement : des blocs gris qui tiennent la place du contenu qui n'est pas encore là,
 * pour que l'écran ne reste ni vide ni figé.
 *
 * REFLET (effet E1, exemple Motion `react-skeleton-shimmer`, 09/12/2026 : « cette animation de folie ») :
 * une bande de lumière très douce traverse CHAQUE bloc de droite à gauche (le sens de la fonte), en continu, sans bord net (le
 * dégradé s'efface des deux côtés) ; découpée à la forme du bloc. Rythme et intensité : lib/motionRules.js.
 *
 * Un `SkeletonGroup` pilote UNE seule animation pour tous ses blocs (sur le fil d'interface : elle ne
 * ralentit pas quand le JavaScript est occupé à monter l'écran). Les blocs (`SkeletonBlock`) la lisent ;
 * hors d'un groupe ils restent fixes. « Réduire les animations » ou mode allégé coupé : rien ne bouge
 * (le bloc reste posé, sans reflet) ; mode allégé ralenti : le reflet passe deux fois moins souvent.
 *
 * FONTE (effet E1b, même exemple) : quand le contenu est prêt, le squelette ne s'éteint pas d'un coup, il se
 * DISSOUT d'un bord à l'autre (de la droite vers la gauche), avec un bord très doux, pendant que le vrai
 * contenu arrive dessous. C'est `SkeletonLayer` (le calque qui porte le squelette) qui pilote cette fonte
 * avec une valeur `wipe` de 0 à 1 (hooks/useScreenReady.js, hooks/useTabSwap.js). Chaque bloc dessine alors
 * son fond comme un long dégradé qui glisse (un seul tracé, aucun masque natif) : le bord de la fonte est
 * commun à tous les blocs, il passe donc d'un bloc à l'autre comme une seule vague.
 *
 * Gris blanc translucide, comme les cartes de l'app : aucune couleur nouvelle.
 */
const ShimmerContext = createContext(null);
const WipeContext = createContext(null);

const BASE_ALPHA = 0.075;
const BASE = `rgba(255,255,255,${BASE_ALPHA})`;
const GRADIENT_POSITIONS = [0, 0.3, 0.5, 0.7, 1];
// Bord de la fonte : rampe douce (lisse comme un « smoothstep »), de plein à vide. Le voile du contenu
// (components/common/WipeReveal.js) a EXACTEMENT les mêmes arrêts : les deux sont complémentaires.
const EDGE_ALPHAS = WIPE_RAMP;
const EDGE_COLORS = EDGE_ALPHAS.map((a) => `rgba(255,255,255,${(BASE_ALPHA * a).toFixed(4)})`);
// plein, plein (jusqu'au début du bord), la rampe, vide (jusqu'au bout)
const FILL_COLORS = [EDGE_COLORS[0], ...EDGE_COLORS, EDGE_COLORS[EDGE_COLORS.length - 1]];

export function SkeletonGroup({ children, style }) {
  const reduced = useReducedMotion();
  const level = useLightLevel();
  const cfg = resolveShimmer({ reduced, level });
  const phase = useSharedValue(0);

  useEffect(() => {
    if (!cfg.animate) {
      phase.value = 0;
      return undefined;
    }
    // Un passage de droite à gauche (la bande attend hors du bloc), puis retour instantané au départ :
    // la bande est hors du bloc aux deux bouts, le saut ne se voit pas.
    phase.value = 0;
    const pass = withTiming(1, { duration: cfg.period, easing: Easing.inOut(Easing.sin) });
    phase.value = withRepeat(
      cfg.pause > 0 ? withSequence(pass, withTiming(1, { duration: cfg.pause }), withTiming(0, { duration: 0 })) : pass,
      -1,
      false
    );
    return () => cancelAnimation(phase);
  }, [cfg.animate, cfg.period, cfg.pause]);

  const ctx = cfg.animate ? { phase, width: cfg.width, angle: cfg.angle, peak: cfg.peak } : null;

  return (
    <ShimmerContext.Provider value={ctx}>
      <View style={style} accessible accessibilityLabel="Chargement en cours">
        {children}
      </View>
    </ShimmerContext.Provider>
  );
}

/**
 * Le calque qui porte un squelette et le fait fondre quand l'écran est prêt.
 *   <SkeletonLayer wipe={wipe} style={StyleSheet.absoluteFill}> <MonSquelette /> </SkeletonLayer>
 * `wipe` : valeur partagée de 0 (le squelette est entier) à 1 (il a fondu) ; `show` (facultatif) : 0 → 1 pour le
 * faire APPARAÎTRE en fondu (changement de rubrique) ; sans `show` il est là d'emblée. Il ne reçoit jamais
 * d'appui. Quand `wipe` dépasse 0, chaque bloc se met à dessiner son fond en dégradé glissant.
 */
export function SkeletonLayer({ wipe, show, style, children }) {
  const rootRef = useRef(null);
  const [layerW, setLayerW] = useState(0);
  const [armed, setArmed] = useState(false);

  // Les blocs ne se dessinent « en fonte » qu'une fois la fonte commencée : pendant le chargement ils restent de
  // simples blocs (moins de calques à dessiner).
  useAnimatedReaction(
    () => wipe.value > 0,
    (on, prev) => {
      if (on !== prev) runOnJS(setArmed)(on);
    }
  );

  const layerStyle = useAnimatedStyle(() => {
    const w = wipe.value;
    // Tout à la fin, les derniers restes s'éteignent (aucun bord ne doit rester).
    const tail = w > 0.92 ? Math.max(0, 1 - (w - 0.92) * 12.5) : 1;
    return { opacity: (show ? show.value : 1) * tail };
  });

  const ctx = useMemo(() => ({ wipe, armed, rootRef, layerW, soft: MOTION.wipe.soft }), [wipe, armed, layerW]);

  return (
    <Animated.View
      pointerEvents="none"
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        setLayerW((prev) => (prev === w ? prev : w));
      }}
      style={[style, layerStyle]}
    >
      {/* Repère du coin en haut à gauche du calque : les blocs s'y mesurent. Aucun poids, aucun effet sur la mise en page. */}
      <View ref={rootRef} collapsable={false} pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1 }} />
      <WipeContext.Provider value={ctx}>{children}</WipeContext.Provider>
    </Animated.View>
  );
}

// Le reflet d'UN bloc : une bande qui glisse de sa droite (hors du bloc) à sa gauche — le MÊME sens que la fonte du
// squelette (droite → gauche), comme dans l'exemple Motion (09/12/2026 : « son effet apparaît à l'envers, dans le mauvais
// sens » : le reflet allait de gauche à droite pendant que la fonte allait de droite à gauche).
function Shine({ ctx, boxW, wipe }) {
  const { phase, width, angle, peak } = ctx;
  const bandW = Math.max(48, boxW * width);
  const style = useAnimatedStyle(() => ({
    // Dès que la fonte commence, le reflet s'éteint vite : il n'a plus de fond sur lequel briller.
    opacity: wipe ? Math.max(0, 1 - wipe.value * 10) : 1,
    transform: angle
      ? [{ translateX: boxW + bandW - phase.value * (boxW + bandW * 2) }, { skewX: `${angle}deg` }]
      : [{ translateX: boxW + bandW - phase.value * (boxW + bandW * 2) }],
  }));
  const mid = `rgba(255,255,255,${peak})`;
  const soft = `rgba(255,255,255,${(peak * 0.4).toFixed(3)})`;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: bandW }, style]}>
      <LinearGradient
        colors={['rgba(255,255,255,0)', soft, mid, soft, 'rgba(255,255,255,0)']}
        locations={GRADIENT_POSITIONS}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ flex: 1 }}
      />
    </Animated.View>
  );
}

// Le fond d'UN bloc pendant la fonte : un long dégradé (plein à gauche, vide à droite) qui glisse vers la gauche.
// Tous les blocs lisent la même valeur `wipe` et leur position dans le calque (`bx`) : le bord est commun.
function WipeFill({ wipe, bx, gw, soft }) {
  const edge = Math.max(24, gw * soft);
  const total = gw * 2 + edge;
  const style = useAnimatedStyle(() => {
    // Début du bord (coordonnées du calque) : de gw (rien n'a fondu) à -edge (tout a fondu).
    const t0 = gw - wipe.value * (gw + edge);
    return { transform: [{ translateX: t0 - gw - bx.value }] };
  });
  // 7 arrêts : plein jusqu'à gw, puis la rampe douce sur `edge`, puis vide jusqu'au bout.
  const locations = [0, gw / total, (gw + edge * 0.25) / total, (gw + edge * 0.5) / total, (gw + edge * 0.75) / total, (gw + edge) / total, 1];
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: total }, style]}>
      <LinearGradient
        colors={FILL_COLORS}
        locations={locations}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ flex: 1 }}
      />
    </Animated.View>
  );
}

// Position du bloc dans le calque (en dp, depuis le bord gauche), par rapport au repère du calque.
function measureX(nodeRef, rootRef, bx) {
  const node = nodeRef.current;
  const root = rootRef.current;
  if (!node?.measureInWindow || !root?.measureInWindow) return;
  root.measureInWindow((rx) => {
    node.measureInWindow((x) => {
      if (Number.isFinite(x) && Number.isFinite(rx)) bx.value = x - rx;
    });
  });
}

/**
 * Un bloc de placeholder. `width` peut être un nombre ou un pourcentage ;
 * `radius` à `height / 2` pour une pastille ou un disque.
 */
export function SkeletonBlock({ width = '100%', height = 14, radius = 8, style }) {
  const shine = useContext(ShimmerContext);
  const wipeCtx = useContext(WipeContext);
  const [boxW, setBoxW] = useBoxWidth();
  const nodeRef = useRef(null);
  const bx = useSharedValue(0);
  const armed = !!(wipeCtx && wipeCtx.armed && wipeCtx.layerW > 0);

  useEffect(() => {
    if (armed) measureX(nodeRef, wipeCtx.rootRef, bx);
  }, [armed]);

  const needsLayout = !!(shine || wipeCtx);
  return (
    <View
      ref={nodeRef}
      collapsable={wipeCtx ? false : undefined}
      onLayout={
        needsLayout
          ? (e) => {
              setBoxW(e.nativeEvent.layout.width);
              if (wipeCtx) measureX(nodeRef, wipeCtx.rootRef, bx);
            }
          : undefined
      }
      style={[{ width, height, borderRadius: radius, backgroundColor: armed ? 'transparent' : BASE, overflow: 'hidden' }, style]}
    >
      {armed ? <WipeFill wipe={wipeCtx.wipe} bx={bx} gw={wipeCtx.layerW} soft={wipeCtx.soft} /> : null}
      {shine && boxW > 0 ? <Shine ctx={shine} boxW={boxW} wipe={wipeCtx ? wipeCtx.wipe : null} /> : null}
    </View>
  );
}

// Largeur mesurée du bloc : le reflet en a besoin pour savoir où commencer et où finir.
function useBoxWidth() {
  const [w, setW] = useState(0);
  return [w, (next) => setW((prev) => (Math.abs(prev - next) < 0.5 ? prev : next))];
}
