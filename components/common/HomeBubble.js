import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState, Keyboard, PanResponder, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import AppIcon from './AppIcon';
import Button from './Button';
import { fonts } from '../../lib/fonts';
import { easeImpact } from '../../lib/animations';
import { goHomeClean } from '../../lib/navigation';
import { haptic } from '../../hooks/useHaptic';
import { useSettings } from '../../contexts/SettingsContext';
import { useCarriedBlock } from '../../hooks/useCarriedBlock';
import { PILL_DOT_SIZE, isPillHiddenRoute } from '../../lib/carriedBlockShape';
import { loadHomeBubble, saveHomeBubble, useHomeBubbleBlocked } from '../../lib/homeBubble';
import {
  BUBBLE_DEFAULT,
  BUBBLE_INTRO,
  BUBBLE_SIZE,
  DIM_MS,
  DRAG_SLOP,
  HOLD_MS,
  MENU_MS,
  SNOOZE_MS,
  bubbleBottomRoom,
  bubbleBounds,
  bubblePoint,
  isBubbleHiddenRoute,
  snapBubble,
  snoozeLeft,
} from '../../lib/homeBubbleShape';

const DIM_OPACITY = 0.5;
const CARD_W = 268;
const CARD_CLOSE_MS = 6000;

/**
 * La bulle « retour à l'accueil » (demande du 30/12/2026) : dans les sous-menus, un toucher ramène à l'accueil
 * sans enchaîner les retours. Montée UNE fois à la racine (app/_layout.js), même famille que l'épingle.
 *
 *  - toucher : l'accueil ;
 *  - maintenir puis glisser : elle suit le doigt et se pose sur le bord le plus proche (place gardée) ;
 *  - maintenir sans bouger : « Masquer 24 h » ;
 *  - Paramètres › Apparence : la couper ou la remettre.
 *
 * Règles de place et pages où elle se cache : lib/homeBubbleShape.js.
 */
export default function HomeBubble() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { settings, update, hydrated } = useSettings();
  const { carried, planningInView, launching } = useCarriedBlock();
  const blocked = useHomeBubbleBlocked();

  const [saved, setSaved] = useState(null); // { place, seen }, null tant que rien n'est lu
  const [box, setBox] = useState(null); // taille réelle de la fenêtre
  const [, setTick] = useState(0); // redessine quand le masquage se termine
  const [keyboard, setKeyboard] = useState(false);
  const [card, setCard] = useState(null); // null | 'intro' | 'hide'
  const [dim, setDim] = useState(false);

  useEffect(() => {
    loadHomeBubble().then(setSaved);
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Masquée 24 h (gardé sur le téléphone, même après avoir fermé l'application) : elle revient toute seule.
  const until = saved?.until ?? 0;
  const snoozed = snoozeLeft(until, Date.now()) > 0;
  useEffect(() => {
    const left = snoozeLeft(until, Date.now());
    if (!left) return undefined;
    const back = () => setTick((n) => n + 1);
    const t = setTimeout(back, left);
    // Les minuteries dorment quand l'application est en arrière-plan : on revérifie au retour.
    const sub = AppState.addEventListener('change', (state) => state === 'active' && back());
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [until]);

  const snooze = useCallback((value) => {
    setSaved((s) => {
      if (!s) return s;
      const next = { ...s, until: value };
      saveHomeBubble(next);
      return next;
    });
  }, []);

  // Coupée puis remise dans les Paramètres : elle réapparaît tout de suite.
  useEffect(() => {
    if (hydrated && settings.homeBubble === false && until) snooze(0);
  }, [hydrated, settings.homeBubble, until, snooze]);

  const visible =
    hydrated &&
    settings.homeBubble !== false &&
    !!saved &&
    !snoozed &&
    !blocked &&
    !keyboard &&
    !launching &&
    !isBubbleHiddenRoute(pathname);

  // Pendant sa présentation elle est en haut ; ensuite à la place gardée.
  const isNew = saved?.seen === false;
  const place = isNew || card === 'intro' ? BUBBLE_INTRO : saved?.place ?? BUBBLE_DEFAULT;
  const bounds = useMemo(
    () =>
      box
        ? bubbleBounds({ ...box, top: insets.top, bottom: insets.bottom, room: bubbleBottomRoom(pathname) })
        : null,
    [box, insets.top, insets.bottom, pathname]
  );
  // L'épingle du bloc emporté est en bas à droite : la bulle ne se pose jamais dessus.
  const pinShown = !!carried && !planningInView && !isPillHiddenRoute(pathname);
  const point = useMemo(() => {
    if (!bounds) return null;
    const pin = pinShown
      ? {
          x: box.width - 16 - PILL_DOT_SIZE,
          y: box.height - insets.bottom - 28 - PILL_DOT_SIZE,
          size: PILL_DOT_SIZE,
        }
      : null;
    return bubblePoint(place, bounds, pin);
  }, [bounds, box, insets.bottom, pinShown, place]);

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const alpha = useSharedValue(1);
  const appear = useSharedValue(0);

  // Après un glissement elle rejoint son bord en douceur ; sinon elle est posée avant d'apparaître.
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

  useLayoutEffect(() => {
    appear.value = 0;
    setCard(null);
    setDim(false);
    if (visible) appear.value = withDelay(350, withTiming(1, { duration: 500 }));
  }, [visible, pathname, appear]);

  // Première apparition : elle se présente, avec le choix de la couper tout de suite.
  useEffect(() => {
    if (!visible || !isNew) return undefined;
    const t = setTimeout(() => {
      setCard('intro');
      setSaved((s) => {
        const next = { ...s, seen: true };
        saveHomeBubble(next);
        return next;
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [visible, isNew, pathname]);

  useEffect(() => {
    if (card !== 'hide') return undefined;
    const t = setTimeout(() => setCard(null), CARD_CLOSE_MS);
    return () => clearTimeout(t);
  }, [card]);

  useEffect(() => {
    if (!visible || dim || card) return undefined;
    const t = setTimeout(() => setDim(true), DIM_MS);
    return () => clearTimeout(t);
  }, [visible, dim, card]);
  useEffect(() => {
    alpha.value = withTiming(dim && !card ? DIM_OPACITY : 1, { duration: dim ? 600 : 160 });
  }, [dim, card, alpha]);

  const goHome = useCallback(() => {
    haptic.light();
    goHomeClean(router);
  }, []);

  // Le gestionnaire du doigt est créé une seule fois : il lit toujours la dernière version d'ici.
  const live = useRef({});
  live.current = { bounds, point, card, goHome };
  const touch = useRef({ held: false, moved: false, menu: false, hold: null, long: null });

  const pan = useMemo(() => {
    const clear = () => {
      clearTimeout(touch.current.hold);
      clearTimeout(touch.current.long);
    };
    const lift = () => {
      touch.current.held = true;
      scale.value = withTiming(1.12, { duration: 160 });
    };
    const drop = (g) => {
      const { bounds: b, point: p } = live.current;
      if (!b || !p) return;
      const target = snapBubble(p.x + g.dx, p.y + g.dy, b);
      settleRef.current = true;
      haptic.light();
      setSaved((s) => {
        const next = { ...s, place: target, seen: true };
        saveHomeBubble(next);
        return next;
      });
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        clear();
        setDim(false);
        scale.value = withTiming(0.94, { duration: 90 });
        touch.current = {
          held: false,
          moved: false,
          menu: false,
          hold: setTimeout(() => {
            haptic.medium();
            lift();
          }, HOLD_MS),
          long: setTimeout(() => {
            touch.current.menu = true;
            setCard('hide');
          }, MENU_MS),
        };
      },
      onPanResponderMove: (_, g) => {
        const t = touch.current;
        const { bounds: b, point: p } = live.current;
        if (!b || !p) return;
        if (!t.moved) {
          if (Math.hypot(g.dx, g.dy) < DRAG_SLOP) return;
          t.moved = true;
          clear();
          if (!t.held) lift();
          setCard(null);
        }
        x.value = Math.max(b.minX, Math.min(b.maxX, p.x + g.dx));
        y.value = Math.max(b.minY, Math.min(b.maxY, p.y + g.dy));
      },
      onPanResponderRelease: (_, g) => {
        const t = touch.current;
        clear();
        scale.value = withTiming(1, { duration: 200 });
        if (t.moved) drop(g);
        else if (!t.held && !t.menu) live.current.goHome();
      },
      onPanResponderTerminate: (_, g) => {
        clear();
        scale.value = withTiming(1, { duration: 200 });
        if (touch.current.moved) drop(g);
      },
    });
  }, [scale, x, y]);

  useEffect(
    () => () => {
      clearTimeout(touch.current.hold);
      clearTimeout(touch.current.long);
    },
    []
  );

  const layerStyle = useAnimatedStyle(() => ({ opacity: appear.value }));
  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: alpha.value,
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));

  const onLayout = (e) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((b) => (b && b.width === width && b.height === height ? b : { width, height }));
  };

  // La carte s'ouvre au-dessus de la bulle, ou dessous quand elle est en haut ; toujours dans l'écran.
  let cardPlace = null;
  if (card && point && box) {
    const w = Math.min(CARD_W, box.width - 24);
    const left = Math.max(12, Math.min(box.width - w - 12, point.x + BUBBLE_SIZE / 2 - w / 2));
    cardPlace =
      point.y > box.height / 2
        ? { width: w, left, bottom: box.height - point.y + 12 }
        : { width: w, left, top: point.y + BUBBLE_SIZE + 12 };
  }

  return (
    <View pointerEvents="box-none" style={styles.layer} onLayout={onLayout}>
      {visible && !!point && (
        <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, layerStyle]}>
          {!!cardPlace && (
            <View style={[styles.card, cardPlace]}>
              <Text style={styles.title}>{card === 'intro' ? 'Retour à l’accueil' : 'Masquer la bulle ?'}</Text>
              <Text style={styles.text}>
                {card === 'intro'
                  ? 'Touche-la pour revenir à l’accueil. Maintiens-la pour la déplacer.'
                  : 'Pour la couper tout le temps : Paramètres, Apparence.'}
              </Text>
              <View style={styles.actions}>
                {card === 'intro' ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      tone="light"
                      label="Désactiver"
                      onPress={() => update('homeBubble', false)}
                    />
                    <Button
                      variant="solid"
                      size="sm"
                      tone="light"
                      label="Garder"
                      onPress={() => {
                        settleRef.current = true;
                        setCard(null);
                      }}
                    />
                  </>
                ) : (
                  <>
                    <Button variant="ghost" size="sm" tone="light" label="Annuler" onPress={() => setCard(null)} />
                    <Button
                      variant="solid"
                      size="sm"
                      tone="light"
                      label="Masquer 24 h"
                      onPress={() => snooze(Date.now() + SNOOZE_MS)}
                    />
                  </>
                )}
              </View>
            </View>
          )}
          <Animated.View
            {...pan.panHandlers}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Retour à l’accueil"
            accessibilityHint="Maintiens pour la déplacer ou la masquer"
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={goHome}
            style={[styles.bubble, bubbleStyle]}
          >
            <AppIcon name="stopwatch" size={26} color="#FFFFFF" />
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Juste sous l'épingle (80) : son nom déplié passe par-dessus la bulle.
  layer: {
    ...StyleSheet.absoluteFill,
    zIndex: 79,
  },
  bubble: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(14,14,14,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
  },
  card: {
    position: 'absolute',
    padding: 16,
    borderRadius: 20,
    backgroundColor: '#161616',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    boxShadow: '0 12px 32px rgba(0,0,0,0.5)',
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  text: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 4,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 12,
  },
});
