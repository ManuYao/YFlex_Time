import { useState } from 'react';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle } from 'react-native-reanimated';

import { MOTION, wipeRevealOffset } from '../../lib/motionRules';

/**
 * WipeReveal — révèle le vrai contenu le long du MÊME bord que la fonte du squelette (09/12/2026).
 *
 * Retour de l'utilisateur : « l'apparition doit aller dans le même sens que le balai, et la fin du balai doit être
 * synchronisée, pas une impression de clignotement ». Avant, le contenu apparaissait d'un coup en fondu pendant que le
 * squelette fondait de la droite vers la gauche : deux mouvements qui ne se suivaient pas. Ici le contenu est vu à
 * travers une « fenêtre » dont le bord est au milieu du bord doux du squelette (`wipeRevealOffset`) : elle se
 * déplace de la droite vers la gauche avec la MÊME valeur `wipe` (0 → 1), donc au même instant, dans le même sens,
 * et elle finit exactement avec lui.
 *
 * Aucun masque natif : deux vues (la fenêtre qui se décale, le contenu qui se décale en sens inverse pour rester
 * immobile), `transform` seulement, sur le fil d'interface. Quand tout est révélé, la fenêtre cesse de découper
 * (`overflow` visible : ni lueur ni ombre ne reste coupée).
 *
 * Props : wipe (valeur partagée 0 → 1, la même que `SkeletonLayer`), `armed` (facultatif, valeur partagée : tant
 * qu'elle vaut 0 la fenêtre reste ouverte ; sert au changement de rubrique, où l'ancien contenu s'efface avant la
 * fonte), `fade` (facultatif, valeur partagée : opacité du contenu), style (la mise en page du contenu : flex,
 * marges… elle va sur la vue-fenêtre), pointerEvents (facultatif : « none » pour un décor).
 * Sans squelette (immobile, ou déjà prêt) : `wipe` vaut 1 dès le départ, le contenu est posé d'emblée.
 */
export default function WipeReveal({ wipe, armed, fade, style, pointerEvents, children }) {
  const [gw, setGw] = useState(0);
  const [open, setOpen] = useState(false);
  const soft = MOTION.wipe.soft;

  // Une fois tout révélé, on cesse de découper ; au départ d'une nouvelle fonte, on redécoupe.
  useAnimatedReaction(
    () => wipe.value >= 1 || (armed ? armed.value === 0 : false),
    (done, prev) => {
      if (done !== prev) runOnJS(setOpen)(done);
    }
  );

  const windowStyle = useAnimatedStyle(() => {
    const live = armed ? armed.value !== 0 : true;
    const d = live ? wipeRevealOffset(wipe.value, gw, soft) : 0;
    // Tant que la largeur n'est pas mesurée on ne peut pas placer la fenêtre : on cache (sauf si tout est déjà révélé).
    const hidden = gw <= 0 && live && wipe.value < 1;
    return { opacity: hidden ? 0 : fade ? fade.value : 1, transform: [{ translateX: d }] };
  });
  const innerStyle = useAnimatedStyle(() => {
    const live = armed ? armed.value !== 0 : true;
    const d = live ? wipeRevealOffset(wipe.value, gw, soft) : 0;
    return { transform: [{ translateX: -d }] };
  });

  return (
    <Animated.View
      pointerEvents={pointerEvents}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        setGw((prev) => (prev === w ? prev : w));
      }}
      style={[style, { overflow: open ? 'visible' : 'hidden' }, windowStyle]}
    >
      <Animated.View style={[{ flexGrow: 1 }, innerStyle]}>{children}</Animated.View>
    </Animated.View>
  );
}
