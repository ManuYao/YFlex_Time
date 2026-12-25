import { createContext, useContext, useMemo } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { resolveScrollReveal, scrollRevealProgress } from '../../lib/motionRules';

/**
 * Apparition au défilement (effet E24, 09/12/2026, validé le 11/12 : ce sont les BOÎTES ENTIÈRES — cartes, blocs — qui
 * arrivent au fil du doigt, jamais le texte ligne par ligne). Une boîte qui ENTRE par le bas de l'écran monte de quelques
 * dp en s'éclaircissant, AU RYTHME DU DOIGT : on la voit se révéler à mesure qu'on descend, et elle se recache si on remonte.
 * Position, taille et transparence seulement, sur le fil d'interface ; PAS de flou (lib/motionRules.js, `scrollReveal`).
 * Immobile (« Réduire les animations », mode allégé coupé) : tout est posé d'emblée.
 *
 * Règles (15/12/2026, branché dans les vrais écrans) :
 *   - une boîte dont le haut est DÉJÀ à l'écran quand elle apparaît est posée d'emblée (c'est la cascade d'entrée, `Reveal`,
 *     qui la fait arriver) ; seules celles qui naissent sous le bord du bas jouent l'effet ;
 *   - une boîte plus courte que la zone d'apparition est entière dès qu'elle est tout entière à l'écran ;
 *   - tant que sa place n'est pas connue, la boîte est visible (jamais une boîte cachée pour toujours).
 *
 * Mode d'emploi :
 *   const scroll = useScrollReveal();
 *   <Animated.ScrollView {...scroll.scrollProps} fadingEdgeLength={SOFT_EDGE}>
 *     <ScrollRevealScope scroll={scroll}>
 *       <RevealBox index={0}>…une boîte…</RevealBox>        (components/common/RevealBox.js : arrivée + défilement)
 *       <ScrollRevealGroup style={…}>                        (une rangée, un conteneur : ses boîtes se placent dedans)
 *         <RevealBox index={1}>…</RevealBox>
 *       </ScrollRevealGroup>
 *     </ScrollRevealScope>
 *   </Animated.ScrollView>
 * Une boîte mesure sa place dans son PARENT : elle doit être un enfant direct du contenu qui défile, ou d'un
 * `ScrollRevealGroup` (qui ajoute sa propre place à celle de ses boîtes, et peut s'imbriquer). Un conteneur posé tout en haut
 * de son parent (sans marge) peut se passer de groupe. Hors d'un `ScrollRevealScope`, tout s'affiche normalement.
 * Un écran qui a déjà son défilement animé passe ses propres valeurs : `scroll={{ scrollY, viewH }}`.
 * Règle pure testée : `scrollRevealProgress` (lib/motionRules.js).
 */
const ScrollRevealContext = createContext(null);

export function useScrollReveal() {
  const scrollY = useSharedValue(0);
  const viewH = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  return useMemo(
    () => ({
      scrollY,
      viewH,
      scrollProps: {
        onScroll,
        scrollEventThrottle: 16,
        onLayout: (e) => {
          viewH.value = e.nativeEvent.layout.height;
        },
      },
    }),
    [scrollY, viewH, onScroll]
  );
}

export function ScrollRevealScope({ scroll, children }) {
  const scrollY = scroll ? scroll.scrollY : null;
  const viewH = scroll ? scroll.viewH : null;
  const value = useMemo(
    () => (scrollY && viewH ? { scrollY, viewH, offset: null, ready: null } : null),
    [scrollY, viewH]
  );
  return <ScrollRevealContext.Provider value={value}>{children}</ScrollRevealContext.Provider>;
}

/** Un conteneur (rangée, colonne) dont les boîtes se révèlent au défilement : il ajoute sa place à la leur. */
export function ScrollRevealGroup({ style, children }) {
  const parent = useContext(ScrollRevealContext);
  const y = useSharedValue(0);
  const known = useSharedValue(0);
  // On ne capture que des valeurs partagées (ou null), jamais l'objet entier.
  const parentOffset = parent ? parent.offset : null;
  const parentReady = parent ? parent.ready : null;
  const offset = useDerivedValue(() => (parentOffset ? parentOffset.value : 0) + y.value);
  const ready = useDerivedValue(() => (parentReady ? parentReady.value : 1) * known.value);
  const scope = useMemo(
    () => (parent ? { scrollY: parent.scrollY, viewH: parent.viewH, offset, ready } : null),
    [parent, offset, ready]
  );
  return (
    <View
      style={style}
      onLayout={(e) => {
        y.value = e.nativeEvent.layout.y;
        known.value = 1;
      }}
    >
      <ScrollRevealContext.Provider value={scope}>{children}</ScrollRevealContext.Provider>
    </View>
  );
}

// `byZone` : l'ancien réglage de la démo de la galerie (lignes de texte, toujours sur toute la zone) ; les vraies boîtes
// suivent leur hauteur.
export default function ScrollReveal({ style, byZone = false, children }) {
  const scroll = useContext(ScrollRevealContext);
  const still = useStill();
  const cfg = resolveScrollReveal({ reduced: still });
  // Des nombres et un booléen seulement dans les fonctions du fil d'interface.
  const animate = cfg.animate;
  const rise = cfg.rise;
  const scaleFrom = cfg.scaleFrom;
  const zone = cfg.zone;
  const top = useSharedValue(0);
  const height = useSharedValue(0);
  const known = useSharedValue(0);
  // -1 = pas encore décidé ; 1 = déjà à l'écran à sa naissance (posé d'emblée) ; 0 = né sous le bord : suit le doigt.
  const mode = useSharedValue(-1);
  // On ne capture que les valeurs partagées (pas l'objet entier, qui porte aussi des fonctions JavaScript).
  const scrollY = scroll ? scroll.scrollY : null;
  const viewH = scroll ? scroll.viewH : null;
  const offset = scroll ? scroll.offset : null;
  const ready = scroll ? scroll.ready : null;

  useAnimatedReaction(
    () => {
      if (!scrollY || !viewH || mode.value !== -1) return -1;
      if (known.value === 0 || viewH.value === 0 || (ready && ready.value === 0)) return -1;
      const rel = top.value + (offset ? offset.value : 0) - scrollY.value;
      return rel < viewH.value ? 1 : 0;
    },
    (decided) => {
      if (decided !== -1 && mode.value === -1) mode.value = decided;
    }
  );

  const anim = useAnimatedStyle(() => {
    if (!scrollY || !viewH || !animate || mode.value !== 0 || viewH.value === 0) {
      return { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] };
    }
    const rel = top.value + (offset ? offset.value : 0) - scrollY.value;
    const raw = scrollRevealProgress(rel, viewH.value, zone, byZone ? 0 : height.value);
    const p = raw * raw * (3 - 2 * raw); // départ et arrivée doux
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * rise }, { scale: scaleFrom + (1 - scaleFrom) * p }],
    };
  });

  return (
    <Animated.View
      onLayout={(e) => {
        top.value = e.nativeEvent.layout.y;
        height.value = e.nativeEvent.layout.height;
        known.value = 1;
      }}
      style={[style, anim]}
    >
      {children}
    </Animated.View>
  );
}
