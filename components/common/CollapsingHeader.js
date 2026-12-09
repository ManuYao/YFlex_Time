import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { fonts } from '../../lib/fonts';
import { headerCollapse } from '../../lib/motionRules';

/**
 * En-tête qui se replie au défilement (E2, planche section 6, validée : « top »). Le grand titre rétrécit et la ligne
 * d'explication disparaît en faisant défiler la liste ; en remontant, tout revient. Il suit le doigt (valeur de
 * défilement lue sur le fil d'interface : aucun retard, aucun re-rendu).
 *
 * Usage :
 *   const header = useCollapsingHeader();
 *   <View>
 *     <Animated.ScrollView {...header.scrollProps} fadingEdgeLength={SOFT_EDGE} contentContainerStyle={{ paddingTop: header.height }}>…</Animated.ScrollView>
 *     <CollapsingHeader header={header} title="Historique" subtitle="148 séances · 96 h d'effort" />
 *   </View>
 * L'en-tête est posé PAR-DESSUS la liste (absolu, en haut) : le contenu défile derrière, le bas de l'en-tête s'efface en
 * dégradé vers la transparence (jamais de bord net). `useStill` (« réduire les animations ») : l'en-tête ne bouge pas.
 * Pas encore branché sur l'Accueil ni l'Historique (lot « Menus et listes ») : montré dans la galerie des composants.
 */
const TITLE_SIZE = 26;
const SUB_SIZE = 12;
const PAD_TOP = 38; // sous la barre d'état (comme la planche) ; à remplacer par l'encart haut réel sur un écran
const PAD_BOTTOM = 10;

// haut + titre (taille + 4 d'interligne) + marge de 2 + ligne d'explication dépliée (20) + bas
export const COLLAPSING_HEADER_HEIGHT = PAD_TOP + (TITLE_SIZE + 4) + 2 + 20 + PAD_BOTTOM;

export function useCollapsingHeader({ background = '#0A0A0A' } = {}) {
  const y = useSharedValue(0);
  const still = useStill();
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  return {
    y,
    still,
    background,
    height: COLLAPSING_HEADER_HEIGHT,
    scrollProps: { onScroll, scrollEventThrottle: 16 },
  };
}

export default function CollapsingHeader({ header, title, subtitle, paddingTop = PAD_TOP }) {
  const bg = header.background;
  const titleStyle = useAnimatedStyle(() => {
    const c = header.still ? headerCollapse(0) : headerCollapse(header.y.value);
    return { transform: [{ scale: c.scale }] };
  });
  const subStyle = useAnimatedStyle(() => {
    const c = header.still ? headerCollapse(0) : headerCollapse(header.y.value);
    return { opacity: c.subOpacity, maxHeight: c.subHeight };
  });
  return (
    <View pointerEvents="none" style={styles.wrap}>
      {/* Le fond de l'en-tête s'efface vers le bas : le contenu qui passe dessous ne se coupe jamais net. */}
      <LinearGradient
        colors={[bg, bg, `${bg}00`]}
        locations={[0, 0.82, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={{ paddingTop, paddingBottom: PAD_BOTTOM, paddingHorizontal: 16 }}>
        <Animated.Text style={[styles.title, titleStyle]} numberOfLines={1}>
          {title}
        </Animated.Text>
        {subtitle ? (
          <Animated.View style={[styles.subBox, subStyle]}>
            <Text style={styles.sub} numberOfLines={1}>
              {subtitle}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3 },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: TITLE_SIZE,
    lineHeight: TITLE_SIZE + 4,
    color: '#FFFFFF',
    transformOrigin: 'left center',
  },
  subBox: { overflow: 'hidden', marginTop: 2 },
  sub: { fontFamily: fonts.sansMedium, fontSize: SUB_SIZE, lineHeight: 18, color: 'rgba(255,255,255,0.55)' },
});
