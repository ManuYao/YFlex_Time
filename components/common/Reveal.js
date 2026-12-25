import { useEffect, useRef } from 'react';
import { useNavigation } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { easeCalm } from '../../lib/animations';
import { arrivalActive, arrivalGroup, whenCalm, whenRevealed } from '../../lib/calmFrames';
import { MOTION, staggerDelay } from '../../lib/motionRules';

// useNavigation lève une erreur hors d'un écran : ici on veut seulement « rien » dans ce cas.
function useSafeNavigation() {
  try {
    return useNavigation();
  } catch {
    return null;
  }
}

/**
 * Reveal — l'arrivée d'un bloc dans une cascade (effet E3 du plan composants/effets, lot 4).
 * Le bloc monte de quelques pixels en apparaissant, avec un léger décalage selon son rang (`index`,
 * 8 au plus : au-delà tout arrive ensemble). Rythme CALME (lib/motionRules.js, ralenti le 09/12/2026 :
 * « l'application est pressée »).
 *
 * Joué UNE SEULE fois, au montage : aucune boucle. Position, taille et transparence seulement, sur le
 * fil d'interface. « Réduire les animations » ou mode allégé coupé : posé d'emblée à sa place.
 * ⚠️ Piège n° 20 : ne pas monter d'enfants conditionnels sous un `entering` du MÊME nœud — ici l'effet est
 * piloté à la main (valeurs partagées), donc les enfants peuvent changer librement.
 *
 * Props : index (rang dans la cascade), style, children.
 */
export default function Reveal({ index = 0, style, children }) {
  const still = useStill();
  // Un écran (ou une rubrique) qui arrive AVEC un squelette est révélé par la fonte du squelette : le bloc est posé
  // d'emblée dessous, il ne rejoue pas sa cascade par-dessus (retour du 09/12 : « les animations se chevauchent
  // toutes »). Lu UNE fois, au montage.
  const underWipe = useRef(arrivalActive()).current;
  // 10/12/2026 (« les éléments apparaissent comme sur Mix et Partage ») : sous un squelette, le bloc ne se révèle plus par
  // une fonte horizontale : il attend que le squelette soit éteint (whenRevealed), puis joue SA cascade comme partout.
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      p.value = 1;
      return undefined;
    }
    const c = MOTION.enter;
    if (underWipe) {
      return whenRevealed(
        () => {
          p.value = withDelay(staggerDelay(index), withTiming(1, { duration: c.duration, easing: easeCalm }));
        },
        { order: 1, claim: staggerDelay(index) + c.duration, group: arrivalGroup(1) }
      );
    }
    // Joué une seule fois, au montage, mais seulement quand le téléphone a fini de construire l'écran (images
    // calmes, lib/calmFrames.js) : sinon l'horloge de l'effet tourne pendant le montage lourd et la cascade est
    // déjà finie quand l'écran réapparaît (retour du 09/12 : « tout est en mode speed »). Dans la file des effets
    // d'arrivée (ordre 1, après la fonte d'un squelette) ; les blocs montés ensemble partent ensemble, chacun avec son décalage.
    return whenCalm(
      () => {
        p.value = withDelay(staggerDelay(index), withTiming(1, { duration: c.duration, easing: easeCalm }));
      },
      { order: 1, claim: staggerDelay(index) + c.duration, group: arrivalGroup(1) }
    );
  }, []);
  // RETOUR EN ARRIÈRE (10/12/2026 : « quand on revient sur une page, elle doit réapparaître comme au début, pas un bloc qui
  // surgit ») : une page de la pile reste montée quand on en ouvre une autre par-dessus ; à son retour au premier plan
  // (après avoir été quittée) le bloc repart de zéro et rejoue SON arrivée, avec le même décalage et la même file calme.
  const navigation = useSafeNavigation();
  useEffect(() => {
    if (still || !navigation?.addListener) return undefined;
    let left = false;
    let stop = null;
    let unsubBlur;
    let unsubFocus;
    try {
      unsubBlur = navigation.addListener('blur', () => {
        left = true;
      });
      unsubFocus = navigation.addListener('focus', () => {
        if (!left) return;
        left = false;
        if (stop) stop();
        p.value = 0;
        const c = MOTION.enter;
        stop = whenCalm(
          () => {
            p.value = withDelay(staggerDelay(index), withTiming(1, { duration: c.duration, easing: easeCalm }));
          },
          // MÊME groupe pour tous les blocs de la page (les écouteurs « focus » partent dans le même instant) : ils rejouent
          // ENSEMBLE, chacun avec son décalage. Sans groupe commun chaque bloc faisait la queue seul, l'un derrière l'autre :
          // le bas de la page n'arrivait que plusieurs secondes plus tard (retour du 09/12 : « le bas attend d'arriver »).
          { order: 1, claim: staggerDelay(index) + c.duration, group: arrivalGroup(1) }
        );
      });
    } catch {
      // pas de navigateur autour (ne devrait pas arriver) : le bloc reste comme avant
    }
    return () => {
      if (stop) stop();
      if (unsubBlur) unsubBlur();
      if (unsubFocus) unsubFocus();
    };
  }, [still, navigation, index]);
  const anim = useAnimatedStyle(() => {
    const c = MOTION.enter;
    return {
      opacity: p.value,
      transform: [
        { translateY: (1 - p.value) * c.rise },
        { scale: c.scaleFrom + (1 - c.scaleFrom) * p.value },
      ],
    };
  });
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
