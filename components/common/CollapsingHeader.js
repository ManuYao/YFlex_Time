import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { fonts } from '../../lib/fonts';
import { MOTION, headerFold } from '../../lib/motionRules';

/**
 * En-tête qui se replie au défilement (E2, planche section 6, validé le 09/12 : « top », son préféré). RÉÉCRIT le
 * 16/12/2026 après le plantage du 10/12 (OutOfMemoryError dans la file des animations de Reanimated, vu sur l'Historique).
 *
 * L'effet (comme la planche) : en faisant défiler, le grand titre RESTE en haut à gauche et rétrécit (26 → 18 sur les
 * 64 premiers pixels) ; la ligne d'explication s'efface ; en remontant, tout revient. Il suit le doigt.
 *
 * Ce qui a changé par rapport à la v1 :
 *  - plus AUCUNE hauteur animée (la v1 repliait la ligne d'explication avec `maxHeight` : une mise en page refaite à chaque
 *    image) ; la ligne d'explication est la première ligne de la LISTE : elle part avec le défilement, le bord doux de la
 *    liste l'efface, et la liste gagne sa place sans rien recalculer ;
 *  - seulement une échelle et des opacités, sur l'interface native ; plus de `transformOrigin` (l'échelle reste ancrée à
 *    gauche par un petit recul calculé) ;
 *  - plus d'écouteur de défilement à lui : il lit la valeur que l'écran a DÉJÀ (celle du Défilement E24,
 *    `useScrollReveal().scrollY`) ; un seul écouteur par liste ;
 *  - dans les styles animés, on ne capture que des valeurs partagées, des nombres et des booléens (règle du 10/12) ;
 *  - plus de fond plein posé par-dessus la liste (bande plus sombre sur un fond dégradé) : le titre est AU-DESSUS de la
 *    liste, rien ne passe jamais sous lui.
 *
 * Deux pièces :
 *  - `CollapsingTitle` (par défaut) : le titre, posé JUSTE AU-DESSUS de la liste (hors de la liste) ;
 *  - `CollapsingSubtitle` : la ligne d'explication, PREMIER élément du contenu de la liste.
 * « Réduire les animations » / mode allégé coupé : le titre ne bouge pas, la ligne défile simplement avec la liste.
 *
 * Usage :
 *   const revealScroll = useScrollReveal();
 *   <CollapsingTitle scrollY={revealScroll.scrollY} title="Mon historique" style={{ paddingHorizontal: 24 }} />
 *   <Animated.ScrollView {...revealScroll.scrollProps}>
 *     <CollapsingSubtitle scrollY={revealScroll.scrollY} text="148 chronos · 96h05" style={{ paddingHorizontal: 24 }} />
 *     …
 *   </Animated.ScrollView>
 * Règles pures : `headerFold` (lib/motionRules.js, testé). Branché sur l'Historique.
 */
const OVER = MOTION.header.collapseOver;
const SCALE = MOTION.header.titleScale;
const TITLE_SIZE = 26;
const SUB_SIZE = 12;

export default function CollapsingTitle({ scrollY, title, style }) {
  const still = useStill();
  // Largeur de la boîte du titre, pour garder l'échelle ancrée à gauche (écrite une fois à la mise en page).
  const boxW = useSharedValue(0);
  const titleStyle = useAnimatedStyle(() => {
    if (still) return { transform: [{ translateX: 0 }, { scale: 1 }] };
    const s = headerFold(scrollY.value, OVER, SCALE).scale;
    // Une échelle rétrécit autour du centre : on recule de la moitié de la largeur perdue, le bord gauche ne bouge pas
    // (comme `transform-origin: left center` de la planche).
    return { transform: [{ translateX: (-(1 - s) * boxW.value) / 2 }, { scale: s }] };
  });
  return (
    <Animated.View style={style}>
      <Animated.Text
        style={[styles.title, titleStyle]}
        numberOfLines={1}
        onLayout={(e) => {
          boxW.value = e.nativeEvent.layout.width;
        }}
      >
        {title}
      </Animated.Text>
    </Animated.View>
  );
}

export function CollapsingSubtitle({ scrollY, text, style }) {
  const still = useStill();
  const subStyle = useAnimatedStyle(() => {
    if (still) return { opacity: 1 };
    return { opacity: headerFold(scrollY.value, OVER, SCALE).subOpacity };
  });
  if (!text) return null;
  return (
    <Animated.Text style={[styles.sub, style, subStyle]} numberOfLines={1}>
      {text}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: TITLE_SIZE,
    lineHeight: TITLE_SIZE + 4,
    color: '#FFFFFF',
  },
  sub: { fontFamily: fonts.sansMedium, fontSize: SUB_SIZE, lineHeight: 18, color: 'rgba(255,255,255,0.55)' },
});
