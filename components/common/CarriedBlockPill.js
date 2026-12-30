import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import AppIcon from './AppIcon';
import PressTap from './PressTap';
import CarriedBlockSheet from './CarriedBlockSheet';
import { fonts } from '../../lib/fonts';
import { easeImpact } from '../../lib/animations';
import { useCarriedBlock } from '../../hooks/useCarriedBlock';
import { useHomeBubbleBlocked } from '../../lib/homeBubble';
import { refreshCarried } from '../../lib/carriedBlock';
import { haptic } from '../../hooks/useHaptic';
import { loadPillPlace, setPillPlace, setPillSpot, usePillPlace } from '../../lib/pillPlace';
import { BUBBLE_SIZE, DRAG_SLOP, bubbleBottomRoom, bubbleBounds, bubblePoint, freshPlace, snapBubble } from '../../lib/homeBubbleShape';
import { getHomePillGap, pillBottomInGap, subscribeHomePillGap } from '../../lib/homePillAnchor';
import {
  DOT_DIM_MS,
  LABEL_AFTER_CLOSE_MS,
  LABEL_IDLE_MS,
  PILL_DOT_SIZE,
  pillRaisedFraction,
  isPillHiddenRoute,
  isPillRaisedRoute,
  nextStage,
  pillExpandedWidth,
  pillSubText,
} from '../../lib/carriedBlockShape';

const SIDE = 16;
const DIM_OPACITY = 0.5;

/**
 * La pastille du bloc emporté (demande du 11/12/2026) : un bloc du Planning qu'on garde avec soi
 * sur tous les écrans, en bas à droite. Montée UNE fois à la racine (app/_layout.js).
 *
 *  1. l'épingle seule — plus discrète après un moment sans y toucher ;
 *  2. un toucher : elle se déplie (nom du bloc, « 7 exos · jeudi »), et se replie sur l'épingle après 10 s ;
 *  3. un toucher sur le nom : la fiche s'ouvre (CarriedBlockSheet) ; en la fermant on retrouve l'étape 2.
 *
 * On la déplace au doigt (30/12/2026) sur le contour de l'écran, sauf sur l'accueil et la séance où elle est
 * au centre et ne bouge pas. Tant qu'on n'y touche pas : en haut à droite, juste sous la bulle « accueil ».
 *
 * Gratuite pour tout le monde (décision du 11/12/2026). Cachée sur le Profil, les
 * Paramètres, dans le Planning lui-même (la fiche du bloc y est déjà), à la fin de séance et sur les
 * écrans d'accueil d'une nouvelle personne ; PRÉSENTE pendant le décompte et la séance (au centre,
 * au-dessus des commandes) (lib/carriedBlockShape.js). Disparaît quand l'application est fermée.
 */
export default function CarriedBlockPill() {
  const { carried, planningInView, launching } = useCarriedBlock();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();

  const [homeGap, setHomeGap] = useState(getHomePillGap());
  useEffect(() => {
    setHomeGap(getHomePillGap());
    return subscribeHomePillGap(setHomeGap);
  }, []);

  const [stage, setStage] = useState('dot');
  const [dim, setDim] = useState(false);
  // Vrai quand le nom vient de réapparaître parce qu'on a fermé la fiche : il se replie alors plus vite.
  const [afterClose, setAfterClose] = useState(false);

  // Aucune condition Premium : emporter un bloc est gratuit (11/12/2026), la pastille se voit pour tous.
  // Dans Maison elle s'efface aussi sous une feuille ou la page « Changer les exercices ».
  const covered = useHomeBubbleBlocked() && String(pathname || '').startsWith('/maison');
  const visible = !!carried && !planningInView && !launching && !covered && !isPillHiddenRoute(pathname);
  const blockId = carried?.blockId;

  // Elle repart de l'épingle à chaque réapparition (autre écran, autre bloc).
  useEffect(() => {
    if (!visible) return;
    setStage('dot');
    setDim(false);
    setAfterClose(false);
  }, [visible, blockId]);

  // Sans interaction : le nom se replie après 10 s (3 s si on vient de fermer la fiche) ; l'épingle
  // seule devient discrète après 8 s.
  useEffect(() => {
    if (!visible || stage === 'card') return undefined;
    const t =
      stage === 'label'
        ? setTimeout(
            () => setStage((s) => nextStage(s, 'idle')),
            afterClose ? LABEL_AFTER_CLOSE_MS : LABEL_IDLE_MS
          )
        : setTimeout(() => setDim(true), DOT_DIM_MS);
    return () => clearTimeout(t);
  }, [visible, stage, afterClose]);

  const maxW = Math.max(PILL_DOT_SIZE + 60, winW - SIDE * 2);
  const sub = carried ? pillSubText(carried.count, carried.dayLong) : '';
  const expandedW = carried ? pillExpandedWidth(carried.name, sub, maxW) : PILL_DOT_SIZE;

  const width = useSharedValue(PILL_DOT_SIZE);
  const textOpacity = useSharedValue(0);
  const alpha = useSharedValue(1);
  const expanded = stage !== 'dot';
  useEffect(() => {
    width.value = withTiming(expanded ? expandedW : PILL_DOT_SIZE, { duration: 300, easing: easeImpact });
    textOpacity.value = expanded
      ? withDelay(120, withTiming(1, { duration: 220 }))
      : withTiming(0, { duration: 120 });
  }, [expanded, expandedW, width, textOpacity]);
  useEffect(() => {
    alpha.value = withTiming(dim && stage === 'dot' ? DIM_OPACITY : 1, { duration: 600 });
  }, [dim, stage, alpha]);

  // Elle disparaît d'un coup (changement d'écran, lancement), mais ne réapparaît JAMAIS d'un coup : à chaque
  // nouvel écran elle repart invisible (avant le dessin, pour ne pas la voir sauter d'un endroit à l'autre)
  // puis se fond doucement à sa nouvelle place (demande du 14/12/2026).
  const appear = useSharedValue(0);
  useLayoutEffect(() => {
    appear.value = 0;
    if (visible) appear.value = withDelay(350, withTiming(1, { duration: 500 }));
  }, [visible, pathname, appear]);
  const layerStyle = useAnimatedStyle(() => ({ opacity: appear.value }));

  const shellStyle = useAnimatedStyle(() => ({ width: width.value, opacity: alpha.value }));
  const textStyle = useAnimatedStyle(() => ({ opacity: textOpacity.value }));

  const press = useCallback(() => {
    setDim(false);
    setAfterClose(false);
    setStage((s) => nextStage(s, 'tap'));
    // Met le nom et le nombre d'exercices à jour (bloc renommé, déplacé, supprimé depuis).
    refreshCarried();
  }, []);

  const closeCard = useCallback(() => {
    setAfterClose(true);
    setStage((s) => nextStage(s, 'closeCard'));
  }, []);

  // ── Déplacement au doigt (partout sauf l'accueil et la séance) ──
  const movable = !isPillRaisedRoute(pathname);
  const { place: chosen } = usePillPlace();
  const place = freshPlace(chosen, chosen?.at, Date.now());
  // Dans Maison il n'y a pas de place sous la bulle : à gauche, au-dessus du gros bouton du bas.
  const atHouse = String(pathname || '').startsWith('/maison');
  useEffect(loadPillPlace, []);
  const [box, setBox] = useState(null);
  const onLayout = (e) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setBox((b) => (b && b.width === w && b.height === h ? b : { width: w, height: h }));
  };
  const bounds = useMemo(
    () => (box ? bubbleBounds({ ...box, top: insets.top, bottom: insets.bottom, size: PILL_DOT_SIZE }) : null),
    [box, insets.top, insets.bottom]
  );
  const point = useMemo(() => {
    if (!bounds) return null;
    if (!place && atHouse) {
      const low = bubbleBounds({ ...box, top: insets.top, bottom: insets.bottom, room: bubbleBottomRoom(pathname), size: PILL_DOT_SIZE });
      return { x: SIDE, y: low.maxY };
    }
    // Sous la bulle « accueil » (haut à droite), même centre qu'elle.
    if (!place) return { x: box.width - SIDE - PILL_DOT_SIZE, y: Math.min(bounds.maxY, bounds.minY + BUBBLE_SIZE + 12) };
    return bubblePoint(place, bounds);
  }, [bounds, box, place, atHouse, pathname, insets.top, insets.bottom]);

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const settleRef = useRef(false);
  useLayoutEffect(() => {
    if (!point) return;
    if (settleRef.current) {
      settleRef.current = false;
      x.value = withTiming(point.x, { duration: 260, easing: easeImpact });
      y.value = withTiming(point.y, { duration: 260, easing: easeImpact });
    } else {
      x.value = point.x;
      y.value = point.y;
    }
  }, [point, x, y]);

  const shown = visible && !!carried;
  useEffect(() => {
    setPillSpot(shown && movable && point ? { x: point.x, y: point.y } : null);
  }, [shown, movable, point]);

  // Le toucher reste à l'épingle ; on ne prend le doigt que lorsqu'il glisse.
  const live = useRef({});
  live.current = { movable, bounds, point };
  const pan = useMemo(() => {
    const follow = (g) => {
      const { bounds: b, point: p } = live.current;
      x.value = Math.max(b.minX, Math.min(b.maxX, p.x + g.dx));
      y.value = Math.max(b.minY, Math.min(b.maxY, p.y + g.dy));
    };
    const drop = (_, g) => {
      const { bounds: b, point: p } = live.current;
      if (!b || !p) return;
      settleRef.current = true;
      haptic.light();
      setPillPlace({ ...snapBubble(p.x + g.dx, p.y + g.dy, b), at: Date.now() });
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        live.current.movable && !!live.current.bounds && Math.hypot(g.dx, g.dy) > DRAG_SLOP,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => setDim(false),
      onPanResponderMove: (_, g) => follow(g),
      onPanResponderRelease: drop,
      onPanResponderTerminate: drop,
    });
  }, [x, y]);
  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));

  // Sur l'écran de séance : centrée, au-dessus des commandes ; ailleurs : en bas à droite.
  // Sur l'accueil : au milieu de l'espace libre MESURÉ entre l'anneau et les cases Repos / Tours (il change
  // quand les aides s'effacent), sinon la place de secours en pourcentage.
  const isHome = pathname === '/home' || pathname === '/';
  const homeBottom = isHome ? pillBottomInGap(homeGap, winH, PILL_DOT_SIZE) : null;
  const layerPlace = isPillRaisedRoute(pathname)
    ? {
        left: 0,
        right: 0,
        alignItems: 'center',
        bottom: homeBottom != null ? homeBottom : Math.round(winH * pillRaisedFraction(pathname)),
      }
    : null;
  // Déplaçable : un calque de la largeur de l'écran dont le bord suit l'épingle ; dans la moitié droite son nom
  // se déplie vers la gauche, dans la moitié gauche vers la droite.
  const onRight = !!point && !!box && point.x + PILL_DOT_SIZE / 2 > box.width / 2;
  const movablePlace =
    movable && point
      ? {
          top: 0,
          left: onRight ? PILL_DOT_SIZE - box.width : 0,
          width: box.width,
          alignItems: onRight ? 'flex-end' : 'flex-start',
        }
      : null;

  return (
    <>
      <View pointerEvents="box-none" style={styles.screen} onLayout={onLayout}>
      {shown && (!movable || !!point) && (
      <Animated.View
        key={movable ? 'libre' : 'fixe'}
        pointerEvents="box-none"
        style={[styles.layer, movable ? movablePlace : layerPlace, layerStyle, movable && dragStyle]}
      >
        <Animated.View style={[styles.shell, shellStyle]} {...pan.panHandlers}>
          <PressTap
            tapScale={0.97}
            onPress={press}
            accessibilityLabel={
              stage === 'dot'
                ? `Bloc emporté : ${carried.name}`
                : `Ouvrir le bloc ${carried.name}, ${sub}`
            }
            containerStyle={styles.hit}
            style={styles.pressInner}
          >
            <View style={styles.iconBox}>
              <AppIcon name="pin" size={20} color="#FFFFFF" />
            </View>
            <Animated.View style={[styles.texts, textStyle]} pointerEvents="none">
              <Text style={styles.name} numberOfLines={1}>
                {carried.name}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {sub}
              </Text>
            </Animated.View>
          </PressTap>
        </Animated.View>
      </Animated.View>
      )}
      </View>

      {shown && stage === 'card' && winH > 0 && (
        <CarriedBlockSheet screenH={winH} carried={carried} onClose={closeCard} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    zIndex: 80,
  },
  layer: {
    position: 'absolute',
  },
  shell: {
    height: PILL_DOT_SIZE,
    borderRadius: PILL_DOT_SIZE / 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(14,14,14,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
  },
  hit: { height: '100%' },
  pressInner: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: PILL_DOT_SIZE - 2,
    height: PILL_DOT_SIZE - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flexShrink: 1,
    paddingRight: 16,
    justifyContent: 'center',
  },
  name: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    lineHeight: 19,
    color: '#FFFFFF',
  },
  sub: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    lineHeight: 14,
    color: 'rgba(255,255,255,0.55)',
  },
});
