import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedRef,
  useDerivedValue,
  scrollTo,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  interpolate,
  interpolateColor,
  Extrapolation,
  withTiming,
  withSpring,
  withSequence,
  withRepeat,
  runOnJS,
} from 'react-native-reanimated';

import { formatValue } from '../../lib/formatters';
import AppIcon from './AppIcon';
import { fonts } from '../../lib/fonts';
import { haptic } from '../../hooks/useHaptic';
import { easeImpact, springBouncy } from '../../lib/animations';

const ITEM_HEIGHT = 52;
const VISIBLE_ITEMS = 5;
// En dessous de cet écart (px) on ne recale pas : c'est du bruit d'arrondi dp -> px.
// Relevé de 1 à 4 : un recalage animé pour 2-3 px se voyait comme une « feinte »
// (la roue s'arrête, puis bouge encore d'un souffle).
const SNAP_EPSILON = 4;

// Distance (en nombre d'items) à partir de laquelle l'interpolation continue
// plafonne — au-delà, scale/opacity/rotateX ne bougent plus.
const MAX_D = 2.4;

// Roue VIRTUELLE : seuls les items proches de la valeur centrale sont montés.
// Avant, tous l'étaient : la charge d'un exercice (0 à 200 kg) faisait ~800 vues
// natives et ~600 animations Reanimated (3 styles animés par item) à monter à
// l'ouverture de la roue et à DÉMONTER au « OK » — le gel d'un instant que tout
// l'écran subissait, points de chargement compris. Maintenant : une vingtaine
// d'items, quel que soit le nombre de valeurs.
// WINDOW_BUFFER : items montés au-delà de la zone visible, de chaque côté (la
// marge qui absorbe le retard du fil JavaScript sur un lancer rapide).
// RECENTER_STEP : la fenêtre ne suit qu'après ce déplacement (pas un rendu par
// cran) ; la marge réelle reste donc WINDOW_BUFFER - RECENTER_STEP items.
// Moins d'items montés = moins de calculs d'animation à CHAQUE image pendant le
// défilement (3 par item) : 17 items au lieu de 25. Le freinage plus franc de la
// roue rend la grande marge inutile.
const WINDOW_BUFFER = 10;
const RECENTER_STEP = 4;

const WheelItem = memo(function WheelItem({ value, type, index, scrollY, accentColor, offsetTop, onPick }) {
  const fmt = formatValue(value, type);
  const isLong = fmt.main.length > 5;

  const style = useAnimatedStyle(() => {
    const center = scrollY.value / ITEM_HEIGHT;
    const d = index - center;
    const absD = Math.min(Math.abs(d), MAX_D);

    const scale = interpolate(absD, [0, 1, 2, MAX_D], [1, 0.8, 0.64, 0.58], Extrapolation.CLAMP);
    const opacity = interpolate(absD, [0, 0.6, 1.2, MAX_D], [1, 0.62, 0.28, 0.1], Extrapolation.CLAMP);
    // Léger effet cylindre : les items s'inclinent en s'éloignant du centre,
    // comme si la roue avait une vraie courbure.
    const rotateX = interpolate(d, [-MAX_D, 0, MAX_D], [42, 0, -42], Extrapolation.CLAMP);
    // Signé : les items se tassent vers le centre, comme sur un cylindre.
    const translateY = interpolate(d, [-MAX_D, 0, MAX_D], [6, 0, -6], Extrapolation.CLAMP);

    return {
      opacity,
      transform: [
        { perspective: 700 },
        { rotateX: `${rotateX}deg` },
        { translateY },
        { scale },
      ],
    };
  });

  const mainStyle = useAnimatedStyle(() => {
    const center = scrollY.value / ITEM_HEIGHT;
    const absD = Math.min(Math.abs(index - center), 1);
    const fontSize = interpolate(
      absD,
      [0, 1],
      [isLong ? 22 : 34, isLong ? 14 : 22],
      Extrapolation.CLAMP
    );
    return { fontSize };
  });

  const unitStyle = useAnimatedStyle(() => {
    const center = scrollY.value / ITEM_HEIGHT;
    const absD = Math.min(Math.abs(index - center), 1);
    const fontSize = interpolate(absD, [0, 1], [13, 10], Extrapolation.CLAMP);
    const color = interpolateColor(absD, [0, 1], [accentColor, 'rgba(255,255,255,0.5)']);
    return { fontSize, color };
  });

  return (
    <Animated.View
      style={[styles.item, { height: ITEM_HEIGHT, top: offsetTop + index * ITEM_HEIGHT }, style]}
    >
      {/* Un tap sur une valeur voisine y va directement : corriger d'un cran
          (« j'ai sauté trois secondes, je reviens à une ») ne demande plus de
          viser un glissement précis. */}
      <Pressable style={StyleSheet.absoluteFill} onPress={() => onPick(index)} />
      <View style={styles.itemRow} pointerEvents="none">
        <Animated.Text
          style={[styles.mainText, { fontFamily: fonts.monoExtraBold }, mainStyle]}
          numberOfLines={1}
        >
          {fmt.main}
        </Animated.Text>
        {fmt.unit ? (
          <Animated.Text style={[styles.unitText, unitStyle]} numberOfLines={1}>
            {fmt.unit}
          </Animated.Text>
        ) : null}
      </View>
    </Animated.View>
  );
});

// La roue ne lit `selectedValue` qu'au montage et passe par une ref pour
// `onChange` : un rendu du parent (qui reçoit chaque cran de la roue) ne doit
// PAS la refaire. Les parents recréent le tableau `values` à chaque rendu ; on le
// compare par contenu (taille, bornes, pas) plutôt que par identité.
function sameWheelProps(a, b) {
  if (
    a.type !== b.type ||
    a.accentColor !== b.accentColor ||
    a.visibleItems !== b.visibleItems ||
    !a.onPressSelected !== !b.onPressSelected
  ) {
    return false;
  }
  const va = a.values;
  const vb = b.values;
  if (va === vb) return true;
  const n = va.length;
  if (n !== vb.length) return false;
  if (n === 0) return true;
  const mid = n >> 1;
  return va[0] === vb[0] && va[mid] === vb[mid] && va[n - 1] === vb[n - 1];
}

function WheelPickerBase({
  values,
  selectedValue,
  type = 'rounds',
  accentColor = '#FFFFFF',
  onChange,
  // (V) La roue tient 5 valeurs par défaut. En fenêtre réduite la feuille
  // ne peut pas les loger : elle passe à 3 et reste utilisable (une valeur
  // au-dessus, une en dessous — assez pour comprendre qu'on peut défiler).
  // ITEM_HEIGHT ne bouge PAS : tout le centrage et le recalage en dépendent.
  // Impair uniquement, sinon la valeur sélectionnée n'a pas de ligne centrale.
  visibleItems = VISIBLE_ITEMS,
  // Facultatif : toucher la valeur choisie (ou le bouton clavier posé dessus) l'appelle.
  onPressSelected,
}) {
  const visible = visibleItems % 2 === 0 ? visibleItems - 1 : visibleItems;
  const paddingItems = Math.floor(visible / 2);
  const scrollRef = useAnimatedRef();
  // Déplacements PROGRAMMÉS de la roue (tap sur une valeur, recalage à l'arrêt) :
  // pilotés image par image depuis le fil d'interface (`glide` → scrollTo sans
  // animation native) au lieu d'un scrollTo animé. Un scrollTo animé n'est pas
  // interruptible sous Android : des taps rapprochés s'empilaient, le doigt posé
  // figeait la roue entre deux valeurs et elle « se perdait ». Ici chaque nouveau
  // tap REDIRIGE le même mouvement depuis la position courante, et un glissement
  // du doigt le coupe net (`driving` = 0).
  const glide = useSharedValue(0);
  const driving = useSharedValue(0);
  useDerivedValue(() => {
    if (driving.value === 1) {
      scrollTo(scrollRef, 0, glide.value, false);
    }
  });
  // Le handler de scroll peut garder un `commit` d'un ancien rendu : sans ref,
  // il appellerait un onChange périmé (liaison séries ↔ tours de la fiche).
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const pressSelectedRef = useRef(onPressSelected);
  pressSelectedRef.current = onPressSelected;
  // Même principe pour le tableau de valeurs : `commit` (et donc le gestionnaire
  // de défilement) ne doit PAS dépendre de lui, sinon il est reconstruit.
  const valuesRef = useRef(values);
  valuesRef.current = values;
  // Primitive : seul ce nombre est copié côté animation (jamais le tableau).
  const lastIndex = values.length - 1;
  const initialIdx = Math.max(0, values.indexOf(selectedValue));
  // Centre de la fenêtre d'items montés (voir WINDOW_BUFFER). Une ref en plus de
  // l'état : `commit` peut être un appel d'un ancien rendu et doit lire la valeur
  // du moment.
  const [windowCenter, setWindowCenter] = useState(initialIdx);
  const windowCenterRef = useRef(initialIdx);
  // Les flèches du rail mordraient sur la valeur dans une colonne étroite
  // (Mix Builder : 2 à 3 roues côte à côte) : affichées seulement si la place.
  const [width, setWidth] = useState(0);
  const showChevrons = width >= 240;

  // Position de scroll continue, pilote toute l'interpolation visuelle des
  // items sur UI thread — aucun re-render React pendant le défilement.
  const scrollY = useSharedValue(initialIdx * ITEM_HEIGHT);
  const lastIdxShared = useSharedValue(initialIdx);
  const railPulse = useSharedValue(1);
  const railGlow = useSharedValue(0.1);

  useEffect(() => {
    // Respiration continue et discrète du halo du rail — signale que la
    // roue est un élément "vivant", pas une simple liste.
    railGlow.value = withRepeat(
      withTiming(0.22, { duration: 1400, easing: easeImpact }),
      -1,
      true
    );
  }, []);

  useEffect(() => {
    if (initialIdx >= 0 && scrollRef.current) {
      scrollRef.current.scrollTo({ y: initialIdx * ITEM_HEIGHT, animated: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const idxAt = (y) =>
    Math.max(0, Math.min(values.length - 1, Math.round(y / ITEM_HEIGHT)));

  // Point de passage unique : une seule haptique et un seul onChange par
  // index, que la valeur soit retenue pendant le scroll ou confirmée à
  // l'arrêt. Le filtre anti-doublon vit déjà côté UI thread (scrollHandler),
  // donc pas besoin de re-vérifier ici.
  // STABLE (useCallback, que des refs et des valeurs partagées) : un `commit`
  // recréé à chaque rendu faisait reconstruire le gestionnaire de défilement (et
  // recopier le tableau de valeurs côté animation) à chaque recentrage de la
  // fenêtre, soit toutes les 4 valeurs pendant un long défilement.
  const commit = useCallback(
    (idx) => {
      haptic.selection();
      railPulse.value = withSequence(
        withTiming(1.035, { duration: 90, easing: easeImpact }),
        withSpring(1, springBouncy)
      );
      onChangeRef.current?.(valuesRef.current[idx]);
      if (Math.abs(idx - windowCenterRef.current) >= RECENTER_STEP) {
        windowCenterRef.current = idx;
        setWindowCenter(idx);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const scrollHandler = useAnimatedScrollHandler({
    onBeginDrag: () => {
      // Le doigt reprend la main : plus aucun déplacement programmé.
      driving.value = 0;
      cancelAnimation(glide);
    },
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
      const idx = Math.max(
        0,
        Math.min(lastIndex, Math.round(e.contentOffset.y / ITEM_HEIGHT))
      );
      if (idx !== lastIdxShared.value) {
        lastIdxShared.value = idx;
        runOnJS(commit)(idx);
      }
    },
  });

  // Glisse jusqu'à `targetY` (multiple de ITEM_HEIGHT) depuis la position
  // courante ; un nouvel appel en cours de route redirige le même mouvement.
  const glideTo = useCallback(
    (targetY, duration) => {
      glide.value = scrollY.value;
      driving.value = 1;
      glide.value = withTiming(
        targetY,
        { duration, easing: easeImpact },
        (finished) => {
          if (finished) driving.value = 0;
        }
      );
    },
    [glide, driving, scrollY]
  );

  const onScrollBeginDrag = () => {
    movingRef.current = true;
    lastMotionRef.current = Date.now();
  };
  const onScrollEndDrag = () => {
    // Si un élan suit, onMomentumScrollBegin remet movingRef à true.
    movingRef.current = false;
    lastMotionRef.current = Date.now();
  };
  const onMomentumScrollBegin = () => {
    movingRef.current = true;
    lastMotionRef.current = Date.now();
  };

  // snapToInterval peut immobiliser la liste à quelques pixels d'un multiple
  // exact de ITEM_HEIGHT alors que le rail, lui, est dessiné à une position
  // fixe. À l'arrêt : on recale la liste pile dessus si besoin.
  const onMomentumScrollEnd = (e) => {
    movingRef.current = false;
    lastMotionRef.current = Date.now();
    const y = e.nativeEvent.contentOffset.y;
    const idx = idxAt(y);
    const target = idx * ITEM_HEIGHT;
    if (Math.abs(y - target) > SNAP_EPSILON) {
      // Glisse jusqu'à la case (un saut sec se voyait) ; coupé net si le doigt
      // repart (onBeginDrag).
      glideTo(target, 140);
    }
  };

  // Tap sur une valeur : la roue s'y cale (le scroll animé fait le reste, la
  // valeur et l'haptique passent par le même chemin que le glissement).
  // Jamais pendant un geste ni juste après : toucher la roue pour STOPPER un
  // élan est reçu comme un tap sur la valeur sous le doigt, et la roue sautait
  // d'elle-même vers elle.
  const lastMotionRef = useRef(0);
  const movingRef = useRef(false);
  const pickIndex = useCallback(
    (idx) => {
      // Seul un élan NATIF (lancer du doigt) bloque le tap ; nos propres glissades
      // n'émettent pas ces événements, des taps rapprochés s'enchaînent donc.
      if (movingRef.current || Date.now() - lastMotionRef.current < 200) return;
      // La valeur déjà choisie, retouchée : on propose de l'écrire.
      if (idx === lastIdxShared.value && pressSelectedRef.current) {
        pressSelectedRef.current();
        return;
      }
      glideTo(idx * ITEM_HEIGHT, 200);
    },
    [glideTo]
  );

  const totalHeight = ITEM_HEIGHT * visible;
  const railTop = ITEM_HEIGHT * paddingItems;
  // Fenêtre des items montés autour du centre.
  const windowHalf = paddingItems + WINDOW_BUFFER;
  const firstMounted = Math.max(0, windowCenter - windowHalf);
  const lastMounted = Math.min(values.length - 1, windowCenter + windowHalf);
  const mounted = [];
  for (let i = firstMounted; i <= lastMounted; i++) mounted.push(i);

  const railStyle = useAnimatedStyle(() => ({
    transform: [{ scale: railPulse.value }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: railGlow.value,
  }));

  return (
    <View
      style={[styles.root, { height: totalHeight }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.railGlow,
          {
            top: railTop - 6,
            height: ITEM_HEIGHT + 12,
            backgroundColor: accentColor,
          },
          glowStyle,
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.rail,
          {
            top: railTop,
            height: ITEM_HEIGHT,
            borderColor: accentColor + 'AA',
            backgroundColor: accentColor + '1C',
          },
          railStyle,
        ]}
      >
        <LinearGradient
          colors={[accentColor + '26', 'transparent', accentColor + '14']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {showChevrons && !onPressSelected && (
          <>
            <View style={[styles.chevron, styles.chevronLeft, { borderLeftColor: accentColor }]} />
            <View style={[styles.chevron, styles.chevronRight, { borderRightColor: accentColor }]} />
          </>
        )}
      </Animated.View>

      <Animated.ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        // Freinage franc : avec « fast » un coup de pouce faisait filer la roue de
        // plusieurs valeurs au-delà du geste (on sautait 3 s sans le vouloir). Là,
        // elle suit le doigt de près et s'arrête sur la case la plus proche.
        decelerationRate={0.9}
        onScroll={scrollHandler}
        onScrollBeginDrag={onScrollBeginDrag}
        onScrollEndDrag={onScrollEndDrag}
        onMomentumScrollBegin={onMomentumScrollBegin}
        onMomentumScrollEnd={onMomentumScrollEnd}
        scrollEventThrottle={16}
        // Posée dans une feuille qui défile (mode clavier de BottomSheet) : sans
        // ça, Android donne le glissement vertical à la feuille, pas à la roue.
        nestedScrollEnabled
        // La hauteur totale est posée à la main (les items sont en position
        // absolue, seuls quelques-uns sont montés) : marge haute et basse de la
        // zone visible, plus une ligne par valeur — même plage de défilement
        // qu'avec tous les items.
        contentContainerStyle={{ height: ITEM_HEIGHT * values.length + 2 * railTop }}
      >
        {mounted.map((i) => (
          <WheelItem
            key={i}
            value={values[i]}
            type={type}
            index={i}
            scrollY={scrollY}
            accentColor={accentColor}
            offsetTop={railTop}
            onPick={pickIndex}
          />
        ))}
      </Animated.ScrollView>

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(10,10,10,0.98)', 'transparent']}
        style={[styles.fadeTop, { height: railTop }]}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['transparent', 'rgba(10,10,10,0.98)']}
        style={[styles.fadeBottom, { height: railTop }]}
      />

      {!!onPressSelected && (
        <Pressable
          onPress={() => pressSelectedRef.current?.()}
          accessibilityRole="button"
          accessibilityLabel="Écrire au clavier"
          style={({ pressed }) => [
            styles.keyboardBtn,
            { top: railTop + 4, backgroundColor: accentColor, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <AppIcon name="keyboard" size={26} color="#0A0A0A" />
        </Pressable>
      )}
    </View>
  );
}

export default memo(WheelPickerBase, sameWheelProps);

const styles = StyleSheet.create({
  root: {
    width: '100%',
    overflow: 'hidden',
  },
  railGlow: {
    position: 'absolute',
    left: 8,
    right: 8,
    borderRadius: 20,
    zIndex: 0,
  },
  rail: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderWidth: 1.5,
    borderRadius: 14,
    zIndex: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  chevron: {
    position: 'absolute',
    top: '50%',
    marginTop: -5,
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  chevronLeft: {
    left: 10,
    borderLeftWidth: 7,
  },
  chevronRight: {
    right: 10,
    borderRightWidth: 7,
  },
  // Gros bouton clavier au bout de la ligne choisie : impossible à manquer.
  keyboardBtn: {
    position: 'absolute',
    right: 22,
    width: 52,
    height: ITEM_HEIGHT - 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  item: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  mainText: {
    color: '#FFFFFF',
    letterSpacing: -0.7,
    // PAS de lineHeight fixe. Une boîte figée alors que la police passe de
    // 14/22 à 34 px selon la position dans la roue plaçait le chiffre à une
    // hauteur différente dans sa boîte à chaque frame. Sans lineHeight, la
    // boîte suit la police (ascent + descent, includeFontPadding: false) et
    // styles.item la centre : les chiffres tombent au centre exact, à toute
    // taille et à toute frame d'interpolation.
    includeFontPadding: false,
    textAlign: 'center',
  },
  unitText: {
    fontFamily: fonts.sansBold,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
    marginLeft: 8,
    marginBottom: 4,
  },
  fadeTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
  },
  fadeBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 2,
  },
});
