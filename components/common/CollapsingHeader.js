import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { fonts } from '../../lib/fonts';
import { MOTION, headerFold } from '../../lib/motionRules';

/**
 * En-tête qui se replie au défilement (E2, validé le 09/12 : « top », son préféré). RÉÉCRIT le 16/12/2026 après le
 * plantage du 10/12 (OutOfMemoryError dans la file des animations de Reanimated, vu sur l'Historique).
 *
 * Ce qui a changé par rapport à la v1 :
 *  - plus AUCUNE hauteur animée (la v1 animait `maxHeight` de la ligne d'explication : une mise en page refaite à chaque
 *    image) ; seulement des échelles, des glissements et des opacités, sur l'interface native ;
 *  - plus d'écouteur de défilement à lui : il lit la valeur de défilement que l'écran a DÉJÀ (celle du Défilement E24,
 *    `useScrollReveal().scrollY`) ; un seul écouteur par liste ;
 *  - plus de `transformOrigin` : l'échelle reste ancrée à gauche par un petit recul calculé ;
 *  - dans les styles animés, on ne capture que des valeurs partagées, des nombres et des booléens (règle du 10/12) ;
 *  - plus de fond plein posé par-dessus la liste (bande plus sombre sur un fond dégradé).
 *
 * Deux pièces :
 *  - `CollapsingTitle` (par défaut) : le GRAND titre, PREMIER élément du contenu de la liste. Il défile avec la page ; en
 *    partant il rétrécit et s'efface (le bord doux de la liste l'efface aussi) : rien ne passe jamais par-dessus la barre.
 *  - `CollapsedBarTitle` : le PETIT titre, posé dans la barre du haut entre les boutons ; il n'arrive que quand le grand
 *    titre est presque parti (jamais deux titres bien visibles en même temps).
 * « Réduire les animations » / mode allégé coupé : le grand titre défile sans effet, le petit apparaît d'un coup une
 * fois le grand titre parti.
 *
 * Usage :
 *   const revealScroll = useScrollReveal();
 *   <View style={barreDuHaut}>…boutons…<CollapsedBarTitle scrollY={revealScroll.scrollY} title="Mon historique" /></View>
 *   <Animated.ScrollView {...revealScroll.scrollProps}>
 *     <CollapsingTitle scrollY={revealScroll.scrollY} title="Mon historique" subtitle="148 chronos · 96h05" />
 *     …
 *   </Animated.ScrollView>
 * Règles pures : `headerFold` (lib/motionRules.js, testé). Branché sur l'Historique.
 */
const OVER = MOTION.header.collapseOver;
const SCALE = MOTION.header.titleScale;
const SHIFT = MOTION.header.barShift;
const TITLE_SIZE = 26;
const SUB_SIZE = 12;

export default function CollapsingTitle({ scrollY, title, subtitle, style }) {
  const still = useStill();
  // Largeur de la boîte du titre, pour garder l'échelle ancrée à gauche (écrite une fois à la mise en page).
  const boxW = useSharedValue(0);
  const titleStyle = useAnimatedStyle(() => {
    if (still) return { opacity: 1, transform: [{ translateX: 0 }, { scale: 1 }] };
    const f = headerFold(scrollY.value, OVER, SCALE, SHIFT);
    // Une échelle rétrécit autour du centre : on recule de la moitié de ce qui a été perdu pour garder le bord gauche.
    return { opacity: f.titleOpacity, transform: [{ translateX: (-(1 - f.scale) * boxW.value) / 2 }, { scale: f.scale }] };
  });
  const subStyle = useAnimatedStyle(() => {
    if (still) return { opacity: 1 };
    return { opacity: headerFold(scrollY.value, OVER, SCALE, SHIFT).subOpacity };
  });
  return (
    <View style={style}>
      <Animated.Text
        style={[styles.title, titleStyle]}
        numberOfLines={1}
        onLayout={(e) => {
          boxW.value = e.nativeEvent.layout.width;
        }}
      >
        {title}
      </Animated.Text>
      {subtitle ? (
        <Animated.Text style={[styles.sub, subStyle]} numberOfLines={1}>
          {subtitle}
        </Animated.Text>
      ) : null}
    </View>
  );
}

// `side` = place laissée aux boutons de chaque côté ; `top`/`bottom` = marges de la barre (pour être centré sur les boutons).
export function CollapsedBarTitle({ scrollY, title, side = 76, top = 0, bottom = 0 }) {
  const still = useStill();
  const barStyle = useAnimatedStyle(() => {
    const f = headerFold(scrollY.value, OVER, SCALE, SHIFT);
    if (still) return { opacity: f.k >= 1 ? 1 : 0, transform: [{ translateY: 0 }] };
    return { opacity: f.barOpacity, transform: [{ translateY: f.barShift }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.bar, { left: side, right: side, top, bottom }, barStyle]}>
      <Text style={styles.barTitle} numberOfLines={1}>
        {title}
      </Text>
    </Animated.View>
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
  // Le petit titre occupe le milieu de la barre, entre les deux boutons (jamais par-dessus eux).
  bar: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  barTitle: { fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
});
