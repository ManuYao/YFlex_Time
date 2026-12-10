import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useNavigation } from 'expo-router';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { ActivityCard } from './ProfileActivity';
import useStill from '../../hooks/useStill';
import { easeCalm } from '../../lib/animations';
import { getActivityFocus, setActivityFocus, subscribeActivityFocus } from '../../lib/activityFocus';
import { resolveFocus } from '../../lib/motionRules';

// Fond de la carte agrandie : le même noir que le fond du Profil, opaque (sans lui la carte du dessous se verrait à
// travers, deux fois plus claire). Il apparaît tout de suite : la carte agrandie démarre à l'identique de l'originale.
const BASE = '#0E0E11';

/**
 * ActivityFocus — la carte d'activité AGRANDIE au premier plan (demande du 10/12/2026 : « si on clique au centre,
 * agrandi légèrement avec un effet cool avec un flou de fond »).
 *
 * On touche le CENTRE d'une carte « Activité » (components/screens/ProfileActivity.js, relais lib/activityFocus.js) :
 * le fond de la page se FLOUTE et s'assombrit, la carte grossit de 6 % à sa place (elle ne voyage pas) et devient
 * interactive (on touche les barres pour lire les valeurs, ce que la petite carte ne permet pas). On referme en
 * touchant le fond, ou avec le retour d'Android : la carte redevient elle-même. Une seule valeur `p` (0 → 1) pilote tout,
 * sur le fil d'interface : transformation et opacité seulement. Immobile (« Réduire les animations », mode allégé coupé) :
 * la carte apparaît d'emblée à sa taille, en fondu court.
 *
 * Flou : `BlurView` d'expo-blur, comme la feuille des modes (ModeStatsSheet) : `blurTarget` (la vue floutée, `BlurTargetView`
 * de l'écran Profil), méthode `dimezisBlurView`, intensité basse (un flou fort fait ressortir des bandes sur un dégradé sans
 * grain) + un voile sombre par-dessus. À poser au niveau de l'écran Profil, HORS de sa `BlurTargetView`.
 */
export default function ActivityFocus({ blurTargetRef }) {
  const focus = useSyncExternalStore(subscribeActivityFocus, getActivityFocus);
  const still = useStill();
  const cfg = resolveFocus({ reduced: still });
  const navigation = useNavigation();
  const rootRef = useRef(null);
  const closingRef = useRef(false);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const p = useSharedValue(0);
  // Échelle à part : ressort à l'ouverture (petit dépassement, puis se pose), courbe calme à la fermeture.
  const s = useSharedValue(0);

  // Ouverture : on repère l'origine de l'écran (la carte est mesurée dans le repère de la fenêtre), puis p monte à 1.
  useEffect(() => {
    if (!focus) return;
    closingRef.current = false;
    p.value = 0;
    if (rootRef.current?.measureInWindow) {
      rootRef.current.measureInWindow((x, y) => setOrigin((o) => (o.x === x && o.y === y ? o : { x, y })));
    }
    p.value = withTiming(1, { duration: cfg.duration, easing: easeCalm });
    s.value = 0;
    s.value = cfg.animate
      ? withSpring(1, { damping: 9, stiffness: 150, mass: 0.7 })
      : withTiming(1, { duration: cfg.duration, easing: easeCalm });
  }, [focus]);

  const finish = () => {
    closingRef.current = false;
    setActivityFocus(null);
  };
  const close = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    s.value = withTiming(0, { duration: cfg.closeDuration, easing: easeCalm });
    p.value = withTiming(0, { duration: cfg.closeDuration, easing: easeCalm }, (done) => {
      if (done) runOnJS(finish)();
    });
  };

  // Retour d'Android : referme l'agrandi au lieu de quitter la page.
  useEffect(() => {
    if (!focus) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [focus]);

  // Si la page est quittée (on ouvre un autre écran), l'agrandi disparaît avec elle.
  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    return navigation.addListener('blur', () => setActivityFocus(null));
  }, [navigation]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: p.value }));
  const baseStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 6) }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + (cfg.lift - 1) * s.value }],
  }));

  if (!focus) return null;
  const { rect, view } = focus;

  return (
    <View ref={rootRef} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, backdropStyle]}>
        <BlurView
          blurTarget={blurTargetRef}
          intensity={cfg.blur}
          tint="dark"
          blurMethod="dimezisBlurView"
          blurReductionFactor={4}
          style={StyleSheet.absoluteFill}
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(6,6,8,${cfg.scrim})` }]} />
      </Animated.View>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel="Fermer la carte agrandie" />
      <Animated.View
        style={[
          styles.panel,
          { left: rect.x - origin.x, top: rect.y - origin.y, width: rect.w, height: rect.h },
          panelStyle,
        ]}
      >
        <Animated.View style={[styles.base, baseStyle]} pointerEvents="none" />
        {/* Hauteur de la carte d'origine : le contenu garde sa place (la rangée de points de la petite carte disparaît). */}
        <View style={{ height: rect.h, overflow: 'hidden', borderRadius: 28 }}>
          <ActivityCard view={view} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute' },
  base: { ...StyleSheet.absoluteFill, borderRadius: 28, backgroundColor: BASE },
});
