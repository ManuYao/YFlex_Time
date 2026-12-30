import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, BackHandler, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { D, easeImpact } from '../../lib/animations';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import useStill from '../../hooks/useStill';

// E6 (lot 9, 14/12/2026) : la feuille s'ouvre avec un LÉGER ressort (elle dépasse d'environ 2 à 3 % de sa
// course puis se pose ; avant, `springSheet` était si amorti qu'on ne le voyait pas). Une « jupe » de la
// même couleur prolonge la feuille vers le bas : quand elle dépasse, aucun vide ni bord net n'apparaît
// sous elle. Immobile (« Réduire les animations », mode allégé coupé) : simple glissement sans rebond.
const springOpen = { damping: 24, stiffness: 260, mass: 1 };
const springStill = { damping: 40, stiffness: 320, mass: 1, overshootClamping: true };
const SHEET_BG = '#0A0A0A';
import { useKeyboardHeight, scrollToFocusedInput } from '../../hooks/useKeyboardHeight';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import SoftScrollView from './SoftScroll';
import useScreenActive from '../../hooks/useScreenActive';
import { SHEET_BACKDROP, addSheetTopDim } from '../../lib/sheetDim';
import { useBlockHomeBubble } from '../../lib/homeBubble';

// Espace gardé entre le bas du contenu et le haut du clavier.
const KEYBOARD_GAP = 12;
// La feuille ne monte jamais plus haut que la barre d'état + cette marge.
const TOP_GAP = 12;

const SheetBackContext = createContext(null);

/**
 * Retour d'Android dans une feuille à plusieurs étapes, pour un contenu écrit dans son propre composant
 * (sinon : la prop `onBack` de BottomSheet). Tant que `active` est vrai, le retour appelle `onStepBack`
 * au lieu de fermer la feuille.
 */
export function useSheetBack(active, onStepBack) {
  const steps = useContext(SheetBackContext);
  const fnRef = useRef(onStepBack);
  fnRef.current = onStepBack;
  useEffect(() => {
    if (!active || !steps) return undefined;
    const run = () => fnRef.current();
    steps.current.push(run);
    return () => {
      steps.current = steps.current.filter((x) => x !== run);
    };
  }, [active, steps]);
}

/**
 * Coquille commune aux feuilles du planning. Reprend à l'identique la
 * mécanique de PickerSheet / ModeStatsSheet (translateY + voile + Pressable
 * au-dessus pour fermer), factorisée ici parce que le planning en ouvre trois.
 * Pas de BlurView : pas de grain dans ce projet, et flouter un
 * dégradé sans dithering fait ressortir du banding.
 *
 * `children` peut être une fonction recevant `{ close, scrollToEnd }` — close
 * referme la feuille avec la même animation que le voile ; scrollToEnd (mode
 * keyboardAware seulement) amène le bas du contenu à l'écran, par exemple un
 * résultat qui vient d'apparaître sous un champ.
 *
 * `keyboardAware` : OBLIGATOIRE pour toute feuille qui contient un champ
 * texte. La feuille remonte avec le clavier, ne dépasse jamais le haut de
 * l'écran (son contenu défile alors), et fait défiler jusqu'au champ en cours
 * de saisie. Sans lui, l'app étant bord à bord, le clavier recouvre le bas
 * de la feuille : champ et boutons cachés.
 *
 * `onBack` : OBLIGATOIRE pour toute feuille qui a plusieurs étapes (menu → nom, fiche → roue…). Le retour
 * d'Android l'appelle d'abord : elle revient UNE étape en arrière et rend `true` ; elle rend `false` à la
 * première étape, et la feuille se ferme (règle du 22/12/2026 : le retour ne saute jamais d'étape).
 */
export default function BottomSheet({ screenH, onClose, onBack, children, zIndex = 90, keyboardAware = false }) {
  const insets = useSafeAreaInsets();
  const still = useStill();
  const translateY = useSharedValue(screenH);
  const backdropOpacity = useSharedValue(0);
  const keyboardHeight = useKeyboardHeight();
  const scrollRef = useRef(null);
  const contentRef = useRef(null);
  const rootRef = useRef(null);
  // Place réellement disponible : selon l'écran, la feuille est posée sous la
  // barre d'état (Planning) ou par-dessus (MIX) — `screenH` seul ne le dit pas.
  const rootH = useSharedValue(0);
  const topBlocked = useSharedValue(insets.top);
  // Ce qui reste au-dessus de la feuille (barre d'état, quand sa page commence dessous) : le voile y
  // est prolongé depuis la racine (lib/sheetDim.js). Retiré dès qu'on quitte l'écran.
  const [topGap, setTopGap] = useState(0);
  const screenActive = useScreenActive();
  useBlockHomeBubble(screenActive);
  useEffect(() => {
    if (!screenActive || topGap <= 0) return undefined;
    return addSheetTopDim({ height: topGap, opacity: backdropOpacity });
  }, [screenActive, topGap, backdropOpacity]);

  const onRootLayout = (e) => {
    rootH.value = e.nativeEvent.layout.height;
    rootRef.current?.measureInWindow((x, y) => {
      topBlocked.value = Math.max(0, insets.top - (y || 0));
      setTopGap(Math.max(0, y || 0));
    });
  };

  const lift = useDerivedValue(() =>
    keyboardAware ? Math.max(0, keyboardHeight.value - insets.bottom - KEYBOARD_GAP) : 0
  );

  useEffect(() => {
    if (!keyboardAware) return undefined;
    // keyboardDidShow part à la fin de l'animation du clavier : la feuille a
    // déjà fini de monter et de se réduire, la mesure est juste.
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => scrollToFocusedInput(scrollRef, contentRef), 60);
    });
    return () => sub.remove();
  }, [keyboardAware]);

  const close = useCallback(() => {
    if (keyboardAware) Keyboard.dismiss();
    backdropOpacity.value = withTiming(0, { duration: D.fast });
    translateY.value = withTiming(screenH, { duration: D.fast, easing: easeImpact }, (done) => {
      if (done) runOnJS(onClose)();
    });
  }, [screenH, onClose, keyboardAware]);

  // L'écouteur n'est posé qu'une fois (l'ordre entre deux feuilles en dépend) : il lit la dernière version.
  const steps = useRef([]);
  const backRef = useRef(null);
  backRef.current = () => {
    const inner = steps.current[steps.current.length - 1];
    if (inner) {
      Keyboard.dismiss();
      inner();
    } else if (onBack?.() === true) {
      Keyboard.dismiss();
    } else {
      close();
    }
  };

  useEffect(() => {
    backdropOpacity.value = withTiming(1, { duration: D.base, easing: easeImpact });
    translateY.value = withSpring(0, still ? springStill : springOpen);

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const scrollToEnd = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, []);
  const render = () => (typeof children === 'function' ? children({ close, scrollToEnd }) : children);

  const sheetStyle = useAnimatedStyle(() => {
    if (!keyboardAware) return { transform: [{ translateY: translateY.value }] };
    const available = rootH.value > 0 ? rootH.value - topBlocked.value : screenH - insets.top;
    return {
      transform: [{ translateY: translateY.value - lift.value }],
      maxHeight: available - TOP_GAP - lift.value,
    };
  });
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  return (
    <SheetBackContext.Provider value={steps}>
    <View ref={rootRef} onLayout={onRootLayout} style={[styles.root, { zIndex }]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
      <Pressable style={styles.tap} onPress={close} />

      <Animated.View style={[styles.sheet, { paddingBottom: 24 + insets.bottom }, sheetStyle]}>
        <View pointerEvents="none" style={styles.skirt} />
        <View style={styles.handleWrap}>
          <View style={styles.handle} />
        </View>
        {keyboardAware ? (
          <SoftScrollView
            fadingEdgeLength={SOFT_EDGE_SHEET}
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            <View ref={contentRef} collapsable={false}>
              {render()}
            </View>
          </SoftScrollView>
        ) : (
          render()
        )}
      </Animated.View>
    </View>
    </SheetBackContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
  },
  backdrop: {
    backgroundColor: SHEET_BACKDROP,
  },
  tap: {
    flex: 1,
  },
  sheet: {
    backgroundColor: SHEET_BG,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    // Lot 3 : plus de contour gris dur sur le bord haut ; un reflet d'un pixel (comme les autres
    // surfaces « verre doux ») suffit à détacher la feuille du voile noir derrière.
    boxShadow: SURFACE_HIGHLIGHT,
  },
  // Prolonge la feuille sous le bas de l'écran (voir springOpen) : invisible tant qu'elle est posée.
  skirt: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '100%',
    height: 120,
    backgroundColor: SHEET_BG,
  },
  // Se réduit quand la feuille est plafonnée (clavier ouvert), sinon épouse
  // son contenu.
  // Débordement sur la marge de la feuille, puis marge rendue au contenu : les
  // rangées de pastilles qui vont d'un bord à l'autre (marginHorizontal: -20)
  // ne sont pas coupées par le ScrollView.
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
    marginHorizontal: -20,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  handleWrap: {
    alignItems: 'center',
    marginBottom: 16,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.30)',
  },
});
