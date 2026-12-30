import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import AppIcon from './AppIcon';
import PressTap from './PressTap';
import { SoftFill } from './SoftSurface';
import { fonts } from '../../lib/fonts';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { useBlockHomeBubble } from '../../lib/homeBubble';

/**
 * Petit message qui apparaît puis disparaît tout seul (c'est le parent qui le
 * monte, puis le démonte au bout de quelques secondes). Pensé pour dire
 * « connecte-toi pour ça » sans fenêtre ni bouton à fermer.
 *
 * Se pose en bas de son parent (position absolue) : le parent doit être une
 * vue qui englobe le contenu de la feuille. Fond plein et sans `elevation`
 * (piège n°22) : un simple liseré suffit à le détacher du fond.
 *
 * Props : text, icon (nom AppIcon, 'lock' par défaut), actionLabel + onAction
 * (petit lien à droite, facultatif).
 */
export default function MiniToast({ text, icon = 'lock', actionLabel, onAction }) {
  // Un message passe toujours devant la bulle « accueil » : elle se retire pendant ce temps.
  useBlockHomeBubble(true);
  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOut.duration(220)}
      style={styles.wrap}
      pointerEvents="box-none"
    >
      <View style={styles.pill}>
        <SoftFill level={3} />
        <AppIcon name={icon} size={14} color="rgba(255,255,255,0.75)" />
        <Text style={styles.text} numberOfLines={2}>{text}</Text>
        {!!actionLabel && (
          /* Pas de vibration ici : chaque appelant fait vibrer dans son onAction. */
          <PressTap tapScale={0.94} hitSlop={10} onPress={onAction}>
            <Text style={styles.action}>{actionLabel}</Text>
          </PressTap>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: SPACE.sm,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    maxWidth: '100%',
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
    borderRadius: 999,
    overflow: 'hidden',
    // Verre doux (lot 3) : base sombre presque opaque pour la lisibilité, dégradé par-dessus (SoftFill),
    // reflet d'un pixel, ombre basse ; plus de contour gris.
    backgroundColor: 'rgba(24,24,28,0.94)',
    boxShadow: `${SURFACE_HIGHLIGHT}, 0 10px 22px -10px rgba(0,0,0,0.65)`,
  },
  text: {
    flexShrink: 1,
    fontFamily: fonts.sansSemibold,
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  action: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 12,
    color: '#9575FF',
  },
});
